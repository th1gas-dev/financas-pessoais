import { sql } from "drizzle-orm";
import type { Db } from "@/db";
import { type MesISO, primeiroDia, ultimoDia } from "@/lib/dominio/datas";
import { listarContasComSaldo } from "./cadastros";
import { listarFaturasAPagar } from "./faturas";
import type { Visao } from "./lancamentos";

/**
 * Resumo do mês.
 * - Visão caixa (padrão): pelo dia em que o dinheiro sai/entra — compras no cartão contam no vencimento da fatura.
 * - Visão competência: pelo dia da compra — uma compra parcelada conta inteira no mês em que foi feita.
 * Transferências (inclusive pagamento de fatura e aportes) não são receita nem despesa.
 * Estornos reduzem a despesa da categoria e não contam como receita.
 */
export async function resumoDoMes(
  db: Db,
  usuarioId: string,
  filtros: { mes: MesISO; visao?: Visao; espacoId?: string | null; hoje?: string },
) {
  const coluna = sql.raw(filtros.visao === "competencia" ? "l.data_ocorrencia" : "l.data_caixa");
  const inicio = primeiroDia(filtros.mes);
  const fim = ultimoDia(filtros.mes);
  const filtroEspaco = filtros.espacoId ? sql`and l.espaco_id = ${filtros.espacoId}` : sql``;

  const [totais] = (await db.execute(sql`
    select
      coalesce(sum(case when l.tipo = 'receita' and l.estorno_de_id is null then l.valor_centavos end), 0) as receitas,
      coalesce(sum(case when l.tipo = 'despesa' then l.valor_centavos
                        when l.tipo = 'receita' and l.estorno_de_id is not null then -l.valor_centavos end), 0) as despesas,
      count(*) filter (where l.espaco_id is null) as a_classificar
    from lancamentos l
    where l.usuario_id = ${usuarioId} and l.status = 'confirmado'
      and ${coluna} between ${inicio} and ${fim}
      ${filtroEspaco}
  `)) as unknown as { receitas: string; despesas: string; a_classificar: string }[];

  const porCategoria = (await db.execute(sql`
    select c.id, coalesce(c.nome, 'Sem categoria') as nome, c.cor,
      sum(case when l.tipo = 'despesa' then l.valor_centavos else -l.valor_centavos end) as total
    from lancamentos l
    left join categorias c on c.id = l.categoria_id
    where l.usuario_id = ${usuarioId} and l.status = 'confirmado'
      and (l.tipo = 'despesa' or (l.tipo = 'receita' and l.estorno_de_id is not null))
      and ${coluna} between ${inicio} and ${fim}
      ${filtroEspaco}
    group by c.id, c.nome, c.cor
    having sum(case when l.tipo = 'despesa' then l.valor_centavos else -l.valor_centavos end) > 0
    order by total desc
  `)) as unknown as { id: string | null; nome: string; cor: string | null; total: string }[];

  const receitas = Number(totais.receitas);
  const despesas = Number(totais.despesas);
  const [contasComSaldo, faturasAPagar] = await Promise.all([
    listarContasComSaldo(db, usuarioId),
    listarFaturasAPagar(db, usuarioId, filtros.hoje),
  ]);

  return {
    receitasCentavos: receitas,
    despesasCentavos: despesas,
    resultadoCentavos: receitas - despesas,
    aClassificar: Number(totais.a_classificar),
    porCategoria: porCategoria.map((c) => ({ ...c, totalCentavos: Number(c.total) })),
    contas: filtros.espacoId ? contasComSaldo.filter((c) => c.espacoId === filtros.espacoId) : contasComSaldo,
    faturasAPagar,
  };
}
