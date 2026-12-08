import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { cartoes, categorias, contas, espacos } from "@/db/schema";
import { cartaoDoUsuario, categoriaDoUsuario, contaDoUsuario, espacoDoUsuario } from "./dono";
import { ErroDominio } from "./erros";

const num = (v: unknown) => Number(v ?? 0);

// Em subconsultas correlacionadas o Drizzle omite o nome da tabela quando a consulta tem uma só,
// e "id" passaria a apontar para a tabela de dentro. Por isso a referência é escrita por extenso.
const CONTA_ID = sql.raw(`"contas"."id"`);
const CARTAO_ID = sql.raw(`"cartoes"."id"`);

// ---------- Espaços ----------

export function listarEspacos(db: Db, usuarioId: string) {
  return db.select().from(espacos).where(eq(espacos.usuarioId, usuarioId)).orderBy(asc(espacos.tipo));
}

// ---------- Contas ----------

export type TipoConta = "corrente" | "poupanca" | "carteira" | "investimento";

export async function criarConta(
  db: Db,
  usuarioId: string,
  dados: { nome: string; tipo: TipoConta; espacoId: string; saldoInicialCentavos: number },
) {
  await espacoDoUsuario(db, usuarioId, dados.espacoId);
  const [conta] = await db
    .insert(contas)
    .values({ ...dados, nome: dados.nome.trim(), usuarioId })
    .returning();
  return conta;
}

/**
 * Saldo = saldo inicial + receitas − despesas − transferências que saem + transferências que entram.
 * Só lançamentos confirmados. Calculado, não armazenado.
 */
export async function listarContasComSaldo(db: Db, usuarioId: string, opcoes: { incluirArquivadas?: boolean } = {}) {
  const linhas = await db
    .select({
      id: contas.id,
      nome: contas.nome,
      tipo: contas.tipo,
      espacoId: contas.espacoId,
      arquivada: contas.arquivada,
      saldoInicialCentavos: contas.saldoInicialCentavos,
      movimento: sql<string>`coalesce((
        select sum(case
          when l.conta_id = ${CONTA_ID} and l.tipo = 'receita' then l.valor_centavos
          when l.conta_id = ${CONTA_ID} then -l.valor_centavos
          when l.conta_destino_id = ${CONTA_ID} then l.valor_centavos
        end)
        from lancamentos l
        where l.usuario_id = ${usuarioId}
          and l.status = 'confirmado'
          and (l.conta_id = ${CONTA_ID} or l.conta_destino_id = ${CONTA_ID})
      ), 0)`,
    })
    .from(contas)
    .where(
      and(eq(contas.usuarioId, usuarioId), opcoes.incluirArquivadas ? undefined : eq(contas.arquivada, false)),
    )
    .orderBy(asc(contas.nome));

  return linhas.map(({ movimento, ...c }) => ({ ...c, saldoCentavos: c.saldoInicialCentavos + num(movimento) }));
}

export async function arquivarConta(db: Db, usuarioId: string, id: string, arquivada: boolean) {
  await contaDoUsuario(db, usuarioId, id);
  await db.update(contas).set({ arquivada }).where(and(eq(contas.id, id), eq(contas.usuarioId, usuarioId)));
}

// ---------- Categorias ----------

export async function criarCategoria(
  db: Db,
  usuarioId: string,
  dados: { nome: string; tipo: "receita" | "despesa"; categoriaPaiId?: string | null; cor?: string | null },
) {
  if (dados.categoriaPaiId) {
    const pai = await categoriaDoUsuario(db, usuarioId, dados.categoriaPaiId);
    if (pai.tipo !== dados.tipo) throw new ErroDominio("A subcategoria precisa ser do mesmo tipo da categoria");
    if (pai.categoriaPaiId) throw new ErroDominio("Só é possível um nível de subcategoria");
  }
  const [categoria] = await db
    .insert(categorias)
    .values({ ...dados, nome: dados.nome.trim(), usuarioId })
    .returning();
  return categoria;
}

export function listarCategorias(db: Db, usuarioId: string, opcoes: { incluirArquivadas?: boolean } = {}) {
  return db
    .select()
    .from(categorias)
    .where(
      and(
        eq(categorias.usuarioId, usuarioId),
        opcoes.incluirArquivadas ? undefined : eq(categorias.arquivada, false),
      ),
    )
    .orderBy(asc(categorias.tipo), asc(categorias.nome));
}

export async function arquivarCategoria(db: Db, usuarioId: string, id: string, arquivada: boolean) {
  await categoriaDoUsuario(db, usuarioId, id);
  await db
    .update(categorias)
    .set({ arquivada })
    .where(and(eq(categorias.id, id), eq(categorias.usuarioId, usuarioId)));
}

// ---------- Cartões ----------

export async function criarCartao(
  db: Db,
  usuarioId: string,
  dados: {
    nome: string;
    espacoId: string;
    limiteCentavos: number;
    diaFechamento: number;
    diaVencimento: number;
    contaPagamentoId?: string | null;
  },
) {
  await espacoDoUsuario(db, usuarioId, dados.espacoId);
  if (dados.contaPagamentoId) await contaDoUsuario(db, usuarioId, dados.contaPagamentoId);
  for (const [dia, nome] of [
    [dados.diaFechamento, "Dia de fechamento"],
    [dados.diaVencimento, "Dia de vencimento"],
  ] as const) {
    if (!Number.isInteger(dia) || dia < 1 || dia > 31) throw new ErroDominio(`${nome} deve ser entre 1 e 31`);
  }
  if (dados.diaFechamento === dados.diaVencimento) {
    throw new ErroDominio("Fechamento e vencimento não podem ser no mesmo dia");
  }
  const [cartao] = await db
    .insert(cartoes)
    .values({ ...dados, nome: dados.nome.trim(), usuarioId })
    .returning();
  return cartao;
}

/**
 * Limite disponível = limite − (gastos − estornos − pagamentos) de todas as faturas ainda não quitadas.
 * Parcelas futuras comprometem o limite, como no banco.
 */
export async function listarCartoesComLimite(db: Db, usuarioId: string, opcoes: { incluirArquivados?: boolean } = {}) {
  const linhas = await db
    .select({
      id: cartoes.id,
      nome: cartoes.nome,
      espacoId: cartoes.espacoId,
      limiteCentavos: cartoes.limiteCentavos,
      diaFechamento: cartoes.diaFechamento,
      diaVencimento: cartoes.diaVencimento,
      contaPagamentoId: cartoes.contaPagamentoId,
      arquivado: cartoes.arquivado,
      emAberto: sql<string>`coalesce((
        select sum(greatest(saldo, 0)) from (
          select
            coalesce(sum(case when l.fatura_id = f.id and l.tipo = 'despesa' then l.valor_centavos
                              when l.fatura_id = f.id and l.tipo = 'receita' then -l.valor_centavos end), 0)
            - coalesce(sum(case when l.fatura_destino_id = f.id then l.valor_centavos end), 0) as saldo
          from faturas f
          left join lancamentos l on (l.fatura_id = f.id or l.fatura_destino_id = f.id) and l.status = 'confirmado'
          where f.cartao_id = ${CARTAO_ID}
          group by f.id
        ) s
      ), 0)`,
    })
    .from(cartoes)
    .where(
      and(eq(cartoes.usuarioId, usuarioId), opcoes.incluirArquivados ? undefined : eq(cartoes.arquivado, false)),
    )
    .orderBy(asc(cartoes.nome));

  return linhas.map(({ emAberto, ...c }) => ({
    ...c,
    emAbertoCentavos: num(emAberto),
    limiteDisponivelCentavos: c.limiteCentavos - num(emAberto),
  }));
}

export async function arquivarCartao(db: Db, usuarioId: string, id: string, arquivado: boolean) {
  await cartaoDoUsuario(db, usuarioId, id);
  await db.update(cartoes).set({ arquivado }).where(and(eq(cartoes.id, id), eq(cartoes.usuarioId, usuarioId)));
}
