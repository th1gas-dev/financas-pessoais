import Link from "next/link";
import { notFound } from "next/navigation";
import { FormAcao } from "@/components/form-acao";
import { NOMES_STATUS_FATURA, Valor, Vazio } from "@/components/ui";
import { obterDb } from "@/db";
import { formatarData, hoje, nomeDoMes } from "@/lib/dominio/datas";
import { formatarBRL } from "@/lib/dominio/dinheiro";
import { faturaDaCompra } from "@/lib/dominio/fatura";
import { pagarFaturaAcao } from "@/server/acoes/lancamentos";
import { exigirUsuario } from "@/server/dal";
import { listarContasComSaldo } from "@/server/servicos/cadastros";
import { cartaoDoUsuario } from "@/server/servicos/dono";
import { ErroDominio } from "@/server/servicos/erros";
import { detalharFatura, listarFaturasDoCartao } from "@/server/servicos/faturas";

export default async function PaginaCartao({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const usuario = await exigirUsuario();
  const { id } = await params;
  const { fatura: faturaParam } = await searchParams;
  const db = obterDb();

  const cartao = await cartaoDoUsuario(db, usuario.id, id).catch((e) => {
    if (e instanceof ErroDominio || (e as { code?: string })?.code === "22P02") notFound();
    throw e;
  });
  const [faturas, contas] = await Promise.all([
    listarFaturasDoCartao(db, usuario.id, cartao.id),
    listarContasComSaldo(db, usuario.id),
  ]);

  // Fatura selecionada: a da URL, ou a atual (onde cai uma compra feita hoje), ou a mais recente.
  const atual = faturaDaCompra(hoje(), cartao.diaFechamento, cartao.diaVencimento).mesReferencia;
  const selecionadaId =
    faturas.find((f) => f.id === faturaParam)?.id ??
    faturas.find((f) => f.status !== "paga" && f.mesReferencia <= atual)?.id ??
    faturas.find((f) => f.mesReferencia === atual)?.id ??
    faturas[0]?.id;
  const detalhe = selecionadaId ? await detalharFatura(db, usuario.id, selecionadaId) : null;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/cartoes" className="text-sm text-slate-500 hover:underline">← Cartões</Link>
        <h1 className="mt-1 text-2xl font-semibold">{cartao.nome}</h1>
        <p className="text-sm text-slate-500">Fecha dia {cartao.diaFechamento} · vence dia {cartao.diaVencimento}</p>
      </div>

      {faturas.length === 0 ? (
        <Vazio>Nenhuma fatura ainda. As faturas aparecem quando você lança a primeira compra neste cartão.</Vazio>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <nav className="cartao-ui h-fit p-2 sm:p-2">
            <ul className="space-y-1">
              {faturas.map((f) => (
                <li key={f.id}>
                  <Link
                    href={`/cartoes/${cartao.id}?fatura=${f.id}`}
                    className={`block rounded-lg px-3 py-2 text-sm ${f.id === selecionadaId ? "bg-slate-900 text-white" : "hover:bg-slate-100"}`}
                  >
                    <span className="block">{nomeDoMes(f.mesReferencia)}</span>
                    <span className="text-xs opacity-75">
                      {formatarBRL(f.totalCentavos)} · {NOMES_STATUS_FATURA[f.status].rotulo}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {detalhe && (
            <div className="space-y-4">
              <div className="cartao-ui">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-slate-500">Fatura de {nomeDoMes(detalhe.mesReferencia).toLowerCase()}</p>
                    <p className="text-3xl font-semibold"><Valor centavos={detalhe.totalCentavos} /></p>
                    <p className="text-sm text-slate-500">
                      Fecha {formatarData(detalhe.dataFechamento)} · vence {formatarData(detalhe.dataVencimento)}
                    </p>
                  </div>
                  <span className={`rounded px-2 py-1 text-sm ${NOMES_STATUS_FATURA[detalhe.status].classe}`}>
                    {NOMES_STATUS_FATURA[detalhe.status].rotulo}
                  </span>
                </div>
                {detalhe.pagoCentavos > 0 && (
                  <p className="mt-3 text-sm">
                    Pago: <Valor centavos={detalhe.pagoCentavos} /> · Restante: <Valor centavos={detalhe.restanteCentavos} />
                  </p>
                )}
                {detalhe.status === "parcial" && (
                  <p className="mt-2 rounded bg-orange-50 p-2 text-sm text-orange-900">
                    Pagamento parcial: o saldo restante entra no rotativo, com juros altos. Lance juros e encargos da próxima fatura na categoria &quot;Juros e encargos&quot;.
                  </p>
                )}
              </div>

              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
                <section className="cartao-ui">
                  <h2 className="titulo-secao">Lançamentos</h2>
                  {detalhe.itens.length === 0 ? (
                    <Vazio>Nenhum lançamento nesta fatura.</Vazio>
                  ) : (
                    <ul className="divide-y divide-slate-100 text-sm">
                      {detalhe.itens.map((l) => (
                        <li key={l.id} className="flex justify-between gap-3 py-2">
                          <span>
                            <span className="text-slate-500">{formatarData(l.dataOcorrencia)}</span> {l.descricao}
                            {l.numeroParcela && (
                              <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs">{l.numeroParcela}/{l.totalParcelas}</span>
                            )}
                            {l.categoriaNome && <span className="block text-xs text-slate-400">{l.categoriaNome}</span>}
                          </span>
                          <Valor
                            centavos={l.valorCentavos}
                            tipo={l.faturaDestinoId ? "transferencia" : l.tipo === "receita" ? "receita" : "despesa"}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {detalhe.restanteCentavos > 0 && contas.length > 0 && (
                  <aside className="cartao-ui h-fit">
                    <h2 className="mb-3 font-semibold">Pagar fatura</h2>
                    <FormAcao key={detalhe.id} acao={pagarFaturaAcao} textoBotao="Registrar pagamento" limparAoSalvar={false}>
                      <input type="hidden" name="faturaId" value={detalhe.id} />
                      <div>
                        <label className="rotulo" htmlFor="valor">Valor</label>
                        <input
                          className="campo"
                          id="valor"
                          name="valor"
                          inputMode="decimal"
                          defaultValue={(detalhe.restanteCentavos / 100).toFixed(2).replace(".", ",")}
                          required
                        />
                      </div>
                      <div>
                        <label className="rotulo" htmlFor="contaId">Conta</label>
                        <select className="campo" id="contaId" name="contaId" defaultValue={cartao.contaPagamentoId ?? undefined}>
                          {contas.map((c) => (
                            <option key={c.id} value={c.id}>{c.nome}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="rotulo" htmlFor="data">Data</label>
                        <input className="campo" id="data" name="data" type="date" defaultValue={hoje()} required />
                      </div>
                      <p className="text-xs text-slate-500">Pagar fatura é uma transferência: o gasto já foi contado nas compras.</p>
                    </FormAcao>
                  </aside>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
