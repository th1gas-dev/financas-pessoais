import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { categorias, faturas, lancamentos } from "@/db/schema";
import type { MesISO } from "@/lib/dominio/datas";
import { hoje as hojeSP } from "@/lib/dominio/datas";
import { datasDaFatura, statusDaFatura } from "@/lib/dominio/fatura";
import { cartaoDoUsuario, faturaDoUsuario } from "./dono";

type Executor = Pick<Db, "select" | "insert">;

/** Busca a fatura do cartão no mês; cria se ainda não existir (seguro contra criação em paralelo). */
export async function obterOuCriarFatura(
  db: Executor,
  usuarioId: string,
  cartao: { id: string; diaFechamento: number; diaVencimento: number },
  mesReferencia: MesISO,
) {
  const datas = datasDaFatura(mesReferencia, cartao.diaFechamento, cartao.diaVencimento);
  await db
    .insert(faturas)
    .values({
      usuarioId,
      cartaoId: cartao.id,
      mesReferencia,
      dataFechamento: datas.dataFechamento,
      dataVencimento: datas.dataVencimento,
    })
    .onConflictDoNothing({ target: [faturas.cartaoId, faturas.mesReferencia] });
  const [fatura] = await db
    .select()
    .from(faturas)
    .where(and(eq(faturas.cartaoId, cartao.id), eq(faturas.mesReferencia, mesReferencia)));
  return fatura;
}

// Referência por extenso: em subconsultas o Drizzle omitiria o nome da tabela.
const FATURA_ID = sql.raw(`"faturas"."id"`);

const totais = {
  totalCentavos: sql<string>`coalesce((
    select sum(case when l.tipo = 'despesa' then l.valor_centavos else -l.valor_centavos end)
    from lancamentos l where l.fatura_id = ${FATURA_ID} and l.status = 'confirmado'
  ), 0)`,
  pagoCentavos: sql<string>`coalesce((
    select sum(l.valor_centavos) from lancamentos l
    where l.fatura_destino_id = ${FATURA_ID} and l.status = 'confirmado'
  ), 0)`,
};

function comStatus<T extends { totalCentavos: string; pagoCentavos: string; dataFechamento: string }>(
  f: T,
  hoje: string,
) {
  const totalCentavos = Number(f.totalCentavos);
  const pagoCentavos = Number(f.pagoCentavos);
  return {
    ...f,
    totalCentavos,
    pagoCentavos,
    restanteCentavos: Math.max(totalCentavos - pagoCentavos, 0),
    status: statusDaFatura({ hoje, dataFechamento: f.dataFechamento, totalCentavos, pagoCentavos }),
  };
}

export async function listarFaturasDoCartao(db: Db, usuarioId: string, cartaoId: string, hoje = hojeSP()) {
  await cartaoDoUsuario(db, usuarioId, cartaoId);
  const linhas = await db
    .select({
      id: faturas.id,
      mesReferencia: faturas.mesReferencia,
      dataFechamento: faturas.dataFechamento,
      dataVencimento: faturas.dataVencimento,
      ...totais,
    })
    .from(faturas)
    .where(and(eq(faturas.cartaoId, cartaoId), eq(faturas.usuarioId, usuarioId)))
    .orderBy(desc(faturas.mesReferencia));
  return linhas.map((f) => comStatus(f, hoje));
}

/** Faturas com vencimento a partir de hoje (ou em atraso) que ainda têm saldo a pagar. */
export async function listarFaturasAPagar(db: Db, usuarioId: string, hoje = hojeSP()) {
  const linhas = await db
    .select({
      id: faturas.id,
      cartaoId: faturas.cartaoId,
      mesReferencia: faturas.mesReferencia,
      dataFechamento: faturas.dataFechamento,
      dataVencimento: faturas.dataVencimento,
      ...totais,
    })
    .from(faturas)
    .where(eq(faturas.usuarioId, usuarioId))
    .orderBy(asc(faturas.dataVencimento));
  return linhas
    .map((f) => comStatus(f, hoje))
    .filter((f) => f.restanteCentavos > 0)
    .slice(0, 6);
}

export async function detalharFatura(db: Db, usuarioId: string, faturaId: string, hoje = hojeSP()) {
  const fatura = await faturaDoUsuario(db, usuarioId, faturaId);
  const [comTotais] = await db
    .select({ dataFechamento: faturas.dataFechamento, ...totais })
    .from(faturas)
    .where(eq(faturas.id, faturaId));
  const itens = await db
    .select({
      id: lancamentos.id,
      tipo: lancamentos.tipo,
      descricao: lancamentos.descricao,
      valorCentavos: lancamentos.valorCentavos,
      dataOcorrencia: lancamentos.dataOcorrencia,
      numeroParcela: lancamentos.numeroParcela,
      compraParceladaId: lancamentos.compraParceladaId,
      estornoDeId: lancamentos.estornoDeId,
      faturaDestinoId: lancamentos.faturaDestinoId,
      categoriaNome: categorias.nome,
      totalParcelas: sql<number | null>`(select numero_parcelas from compras_parceladas cp where cp.id = "lancamentos"."compra_parcelada_id")`,
    })
    .from(lancamentos)
    .leftJoin(categorias, eq(categorias.id, lancamentos.categoriaId))
    .where(
      and(
        eq(lancamentos.usuarioId, usuarioId),
        or(eq(lancamentos.faturaId, faturaId), eq(lancamentos.faturaDestinoId, faturaId)),
      ),
    )
    .orderBy(asc(lancamentos.dataOcorrencia), asc(lancamentos.criadoEm));
  return { ...comStatus({ ...fatura, ...comTotais }, hoje), itens };
}
