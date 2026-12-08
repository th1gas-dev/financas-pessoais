import Link from "next/link";
import { Abas, NOMES_STATUS_FATURA, NOMES_TIPO_CONTA, SeletorMes, urlCom, Valor, Vazio } from "@/components/ui";
import { obterDb } from "@/db";
import { formatarData } from "@/lib/dominio/datas";
import { exigirUsuario } from "@/server/dal";
import { listarCartoesComLimite, listarEspacos } from "@/server/servicos/cadastros";
import { resumoDoMes } from "@/server/servicos/resumo";
import { lerFiltros, type ParametrosBusca } from "./filtros";

export default async function PaginaResumo({ searchParams }: { searchParams: ParametrosBusca }) {
  const usuario = await exigirUsuario();
  const { mes, visao, espaco } = await lerFiltros(searchParams);
  const db = obterDb();
  const espacos = await listarEspacos(db, usuario.id);
  const espacoId = espacos.some((e) => e.id === espaco) ? espaco! : null;
  const [resumo, cartoes] = await Promise.all([
    resumoDoMes(db, usuario.id, { mes, visao, espacoId }),
    listarCartoesComLimite(db, usuario.id),
  ]);
  const nomeCartao = new Map(cartoes.map((c) => [c.id, c.nome]));
  const params = { mes, visao: visao === "caixa" ? undefined : visao, espaco: espacoId ?? undefined };
  const maiorCategoria = resumo.porCategoria[0]?.totalCentavos ?? 1;
  const semCadastros = resumo.contas.length === 0 && cartoes.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SeletorMes base="/" mes={mes} params={params} />
        <div className="flex flex-wrap gap-3">
          <Abas
            ativa={espacoId ?? "todos"}
            opcoes={[
              { valor: "todos", rotulo: "Tudo", href: urlCom("/", params, { espaco: undefined }) },
              ...espacos.map((e) => ({ valor: e.id, rotulo: e.nome, href: urlCom("/", params, { espaco: e.id }) })),
            ]}
          />
          <Abas
            ativa={visao}
            opcoes={[
              { valor: "caixa", rotulo: "Caixa", href: urlCom("/", params, { visao: undefined }) },
              { valor: "competencia", rotulo: "Competência", href: urlCom("/", params, { visao: "competencia" }) },
            ]}
          />
        </div>
      </div>

      {semCadastros && (
        <div className="cartao-ui border-emerald-200 bg-emerald-50">
          <p className="font-medium">Comece cadastrando suas contas e cartões.</p>
          <p className="mt-1 text-sm text-slate-600">
            <Link className="underline" href="/contas">Adicionar conta</Link> ·{" "}
            <Link className="underline" href="/cartoes">Adicionar cartão</Link>
          </p>
        </div>
      )}

      <p className="text-xs text-slate-500">
        {visao === "caixa"
          ? "Visão caixa: compras no cartão contam no mês de vencimento da fatura."
          : "Visão competência: compras contam no mês em que foram feitas, inclusive as parceladas."}
      </p>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="cartao-ui">
          <p className="text-sm text-slate-500">Receitas</p>
          <p className="mt-1 text-2xl font-semibold"><Valor centavos={resumo.receitasCentavos} tipo="receita" /></p>
        </div>
        <div className="cartao-ui">
          <p className="text-sm text-slate-500">Despesas</p>
          <p className="mt-1 text-2xl font-semibold"><Valor centavos={resumo.despesasCentavos} tipo="despesa" /></p>
        </div>
        <div className="cartao-ui">
          <p className="text-sm text-slate-500">Resultado do mês</p>
          <p className={`mt-1 text-2xl font-semibold ${resumo.resultadoCentavos < 0 ? "text-red-600" : "text-emerald-700"}`}>
            <Valor centavos={resumo.resultadoCentavos} />
          </p>
        </div>
      </div>

      {resumo.aClassificar > 0 && (
        <Link href={urlCom("/lancamentos", { mes }, { espaco: "sem" })} className="block rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {resumo.aClassificar} lançamento(s) sem espaço (Pessoal ou MEI) neste mês. Classificar →
        </Link>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="cartao-ui lg:col-span-2">
          <h2 className="titulo-secao">Gastos por categoria</h2>
          {resumo.porCategoria.length === 0 ? (
            <Vazio>Nenhuma despesa neste mês.</Vazio>
          ) : (
            <ul className="space-y-3">
              {resumo.porCategoria.map((c) => (
                <li key={c.id ?? "sem"}>
                  <div className="flex justify-between text-sm">
                    <span>{c.nome}</span>
                    <Valor centavos={c.totalCentavos} />
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div
                      className="h-2 rounded-full"
                      style={{
                        width: `${Math.max((c.totalCentavos / maiorCategoria) * 100, 2)}%`,
                        backgroundColor: c.cor ?? "#64748b",
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-4">
          <section className="cartao-ui">
            <h2 className="titulo-secao">Saldo das contas</h2>
            {resumo.contas.length === 0 ? (
              <Vazio>Nenhuma conta cadastrada.</Vazio>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {resumo.contas.map((c) => (
                  <li key={c.id} className="flex justify-between py-2">
                    <span>
                      {c.nome} <span className="text-xs text-slate-400">{NOMES_TIPO_CONTA[c.tipo]}</span>
                    </span>
                    <span className={c.saldoCentavos < 0 ? "text-red-600" : ""}><Valor centavos={c.saldoCentavos} /></span>
                  </li>
                ))}
                <li className="flex justify-between py-2 font-semibold">
                  <span>Total</span>
                  <Valor centavos={resumo.contas.reduce((s, c) => s + c.saldoCentavos, 0)} />
                </li>
              </ul>
            )}
          </section>

          <section className="cartao-ui">
            <h2 className="titulo-secao">Faturas a pagar</h2>
            {resumo.faturasAPagar.length === 0 ? (
              <Vazio>Nenhuma fatura em aberto.</Vazio>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {resumo.faturasAPagar.map((f) => (
                  <li key={f.id} className="py-2">
                    <Link href={`/cartoes/${f.cartaoId}?fatura=${f.id}`} className="flex justify-between hover:underline">
                      <span>{nomeCartao.get(f.cartaoId)} · vence {formatarData(f.dataVencimento)}</span>
                      <Valor centavos={f.restanteCentavos} />
                    </Link>
                    <span className={`mt-1 inline-block rounded px-1.5 py-0.5 text-xs ${NOMES_STATUS_FATURA[f.status].classe}`}>
                      {NOMES_STATUS_FATURA[f.status].rotulo}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
