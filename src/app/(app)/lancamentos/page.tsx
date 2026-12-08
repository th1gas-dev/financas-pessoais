import { BotaoAcao, FormAcao } from "@/components/form-acao";
import { Abas, SeletorMes, urlCom, Valor, Vazio } from "@/components/ui";
import { obterDb } from "@/db";
import { formatarData, hoje } from "@/lib/dominio/datas";
import {
  criarCompraCartaoAcao,
  criarLancamentoContaAcao,
  criarTransferenciaAcao,
  estornarAcao,
  excluirLancamentoAcao,
} from "@/server/acoes/lancamentos";
import { exigirUsuario } from "@/server/dal";
import { listarCartoesComLimite, listarCategorias, listarContasComSaldo, listarEspacos } from "@/server/servicos/cadastros";
import { listarLancamentosDoMes } from "@/server/servicos/lancamentos";
import { lerFiltros, type ParametrosBusca } from "../filtros";

const FORMULARIOS = [
  { valor: "despesa", rotulo: "Despesa" },
  { valor: "receita", rotulo: "Receita" },
  { valor: "cartao", rotulo: "Compra no cartão" },
  { valor: "transferencia", rotulo: "Transferência" },
];

type OpcaoCategoria = { id: string; nome: string; tipo: "receita" | "despesa" };

function SelectCategoria({ tipo, categorias }: { tipo: "receita" | "despesa"; categorias: OpcaoCategoria[] }) {
  return (
    <div>
      <label className="rotulo" htmlFor={`categoria-${tipo}`}>Categoria</label>
      <select className="campo" id={`categoria-${tipo}`} name="categoriaId" defaultValue="">
        <option value="">Sem categoria</option>
        {categorias
          .filter((c) => c.tipo === tipo)
          .map((c) => (
            <option key={c.id} value={c.id}>{c.nome}</option>
          ))}
      </select>
    </div>
  );
}

function SelectEspaco({ espacos }: { espacos: { id: string; nome: string }[] }) {
  return (
    <div>
      <label className="rotulo" htmlFor="espacoId">Espaço</label>
      <select className="campo" id="espacoId" name="espacoId" defaultValue="">
        <option value="">Mesmo da conta/cartão</option>
        {espacos.map((e) => (
          <option key={e.id} value={e.id}>{e.nome}</option>
        ))}
      </select>
    </div>
  );
}

function CamposComuns({ dataHoje, rotuloValor = "Valor" }: { dataHoje: string; rotuloValor?: string }) {
  return (
    <>
      <div>
        <label className="rotulo" htmlFor="descricao">Descrição</label>
        <input className="campo" id="descricao" name="descricao" required maxLength={120} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="rotulo" htmlFor="valor">{rotuloValor}</label>
          <input className="campo" id="valor" name="valor" inputMode="decimal" placeholder="0,00" required />
        </div>
        <div>
          <label className="rotulo" htmlFor="data">Data</label>
          <input className="campo" id="data" name="data" type="date" defaultValue={dataHoje} required />
        </div>
      </div>
    </>
  );
}

export default async function PaginaLancamentos({ searchParams }: { searchParams: ParametrosBusca }) {
  const usuario = await exigirUsuario();
  const { mes, visao, espaco, um } = await lerFiltros(searchParams);
  const novo = FORMULARIOS.some((f) => f.valor === um("novo")) ? um("novo")! : "despesa";
  const db = obterDb();
  const [espacos, contas, cartoes, categorias] = await Promise.all([
    listarEspacos(db, usuario.id),
    listarContasComSaldo(db, usuario.id),
    listarCartoesComLimite(db, usuario.id),
    listarCategorias(db, usuario.id),
  ]);
  const espacoId = espaco === "sem" ? "sem" : espacos.some((e) => e.id === espaco) ? espaco! : null;
  const lancamentos = await listarLancamentosDoMes(db, usuario.id, { mes, visao, espacoId });
  const params = { mes, visao: visao === "caixa" ? undefined : visao, espaco: espacoId ?? undefined, novo };
  const dataHoje = hoje();

  // Agrupa por dia (pela data usada na visão)
  const grupos = new Map<string, typeof lancamentos>();
  for (const l of lancamentos) {
    const dia = visao === "competencia" ? l.dataOcorrencia : l.dataCaixa;
    grupos.set(dia, [...(grupos.get(dia) ?? []), l]);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SeletorMes base="/lancamentos" mes={mes} params={params} />
          <Abas
            ativa={visao}
            opcoes={[
              { valor: "caixa", rotulo: "Caixa", href: urlCom("/lancamentos", params, { visao: undefined }) },
              { valor: "competencia", rotulo: "Competência", href: urlCom("/lancamentos", params, { visao: "competencia" }) },
            ]}
          />
        </div>
        <Abas
          ativa={espacoId ?? "todos"}
          opcoes={[
            { valor: "todos", rotulo: "Todos os espaços", href: urlCom("/lancamentos", params, { espaco: undefined }) },
            ...espacos.map((e) => ({ valor: e.id, rotulo: e.nome, href: urlCom("/lancamentos", params, { espaco: e.id }) })),
            { valor: "sem", rotulo: "A classificar", href: urlCom("/lancamentos", params, { espaco: "sem" }) },
          ]}
        />

        {lancamentos.length === 0 ? (
          <Vazio>Nenhum lançamento neste mês.</Vazio>
        ) : (
          <div className="space-y-4">
            {[...grupos.entries()].map(([dia, itens]) => (
              <div key={dia} className="cartao-ui p-0 sm:p-0">
                <p className="border-b border-slate-100 px-4 py-2 text-xs font-medium text-slate-500">{formatarData(dia)}</p>
                <ul className="divide-y divide-slate-100">
                  {itens.map((l) => {
                    const ehEstorno = !!l.estornoDeId;
                    const onde =
                      l.tipo === "transferencia"
                        ? `${l.contaNome} → ${l.contaDestinoNome ?? `fatura ${l.cartaoNome}`}`
                        : l.cartaoNome
                          ? `Cartão ${l.cartaoNome}`
                          : l.contaNome;
                    return (
                      <li key={l.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
                        <div className="min-w-0">
                          <p className="font-medium">
                            {l.descricao}
                            {l.numeroParcela && (
                              <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                                {l.numeroParcela}/{l.totalParcelas}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">
                            {[onde, l.categoriaNome, l.espacoNome ?? "A classificar"].filter(Boolean).join(" · ")}
                            {visao === "caixa" && l.dataOcorrencia !== l.dataCaixa && ` · compra em ${formatarData(l.dataOcorrencia)}`}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span className="font-medium">
                            <Valor
                              centavos={l.valorCentavos}
                              tipo={ehEstorno ? "receita" : l.tipo === "transferencia" ? "transferencia" : l.tipo}
                            />
                          </span>
                          <div className="flex gap-3">
                            {l.tipo === "despesa" && (
                              <BotaoAcao acao={estornarAcao} campos={{ id: l.id }} texto="Estornar" confirmar="Lançar estorno total deste valor com a data de hoje?" />
                            )}
                            <BotaoAcao
                              acao={excluirLancamentoAcao}
                              campos={{ id: l.id }}
                              texto="Excluir"
                              perigo
                              confirmar={l.compraParceladaId ? "Isso exclui a compra inteira, com todas as parcelas. Continuar?" : "Excluir este lançamento?"}
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <aside className="cartao-ui h-fit space-y-4 lg:sticky lg:top-4">
        <h2 className="font-semibold">Novo lançamento</h2>
        <Abas ativa={novo} opcoes={FORMULARIOS.map((f) => ({ ...f, href: urlCom("/lancamentos", params, { novo: f.valor }) }))} />

        {(novo === "despesa" || novo === "receita") &&
          (contas.length === 0 ? (
            <Vazio>Cadastre uma conta primeiro.</Vazio>
          ) : (
            <FormAcao key={novo} acao={criarLancamentoContaAcao} textoBotao={novo === "receita" ? "Lançar receita" : "Lançar despesa"}>
              <input type="hidden" name="tipo" value={novo} />
              <CamposComuns dataHoje={dataHoje} />
              <div>
                <label className="rotulo" htmlFor="contaId">Conta</label>
                <select className="campo" id="contaId" name="contaId" required>
                  {contas.map((c) => (
                    <option key={c.id} value={c.id}>{c.nome}</option>
                  ))}
                </select>
              </div>
              <SelectCategoria tipo={novo} categorias={categorias} />
              <SelectEspaco espacos={espacos} />
            </FormAcao>
          ))}

        {novo === "cartao" &&
          (cartoes.length === 0 ? (
            <Vazio>Cadastre um cartão primeiro.</Vazio>
          ) : (
            <FormAcao key={novo} acao={criarCompraCartaoAcao} textoBotao="Lançar compra">
              <CamposComuns dataHoje={dataHoje} rotuloValor="Valor total" />
              <div className="grid grid-cols-[1fr_6rem] gap-3">
                <div>
                  <label className="rotulo" htmlFor="cartaoId">Cartão</label>
                  <select className="campo" id="cartaoId" name="cartaoId" required>
                    {cartoes.map((c) => (
                      <option key={c.id} value={c.id}>{c.nome}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="rotulo" htmlFor="parcelas">Parcelas</label>
                  <input className="campo" id="parcelas" name="parcelas" type="number" min={1} max={48} defaultValue={1} required />
                </div>
              </div>
              <SelectCategoria tipo="despesa" categorias={categorias} />
              <SelectEspaco espacos={espacos} />
              <p className="text-xs text-slate-500">A fatura de cada parcela é calculada pelo dia de fechamento do cartão.</p>
            </FormAcao>
          ))}

        {novo === "transferencia" &&
          (contas.length < 2 ? (
            <Vazio>Transferências precisam de pelo menos duas contas. Para pagar fatura, use a página do cartão.</Vazio>
          ) : (
            <FormAcao key={novo} acao={criarTransferenciaAcao} textoBotao="Lançar transferência">
              <CamposComuns dataHoje={dataHoje} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="rotulo" htmlFor="contaOrigemId">De</label>
                  <select className="campo" id="contaOrigemId" name="contaOrigemId" required>
                    {contas.map((c) => (
                      <option key={c.id} value={c.id}>{c.nome}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="rotulo" htmlFor="contaDestinoId">Para</label>
                  <select className="campo" id="contaDestinoId" name="contaDestinoId" defaultValue={contas[1]?.id} required>
                    {contas.map((c) => (
                      <option key={c.id} value={c.id}>{c.nome}</option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-xs text-slate-500">Aportes na poupança ou em investimentos são transferências: não contam como gasto.</p>
            </FormAcao>
          ))}
      </aside>
    </div>
  );
}
