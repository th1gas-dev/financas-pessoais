import Link from "next/link";
import { FormAcao } from "@/components/form-acao";
import { Valor, Vazio } from "@/components/ui";
import { obterDb } from "@/db";
import { arquivarAcao, criarCartaoAcao } from "@/server/acoes/cadastros";
import { exigirUsuario } from "@/server/dal";
import { listarCartoesComLimite, listarContasComSaldo, listarEspacos } from "@/server/servicos/cadastros";

export default async function PaginaCartoes() {
  const usuario = await exigirUsuario();
  const db = obterDb();
  const [cartoes, espacos, contas] = await Promise.all([
    listarCartoesComLimite(db, usuario.id, { incluirArquivados: true }),
    listarEspacos(db, usuario.id),
    listarContasComSaldo(db, usuario.id),
  ]);
  const nomeEspaco = new Map(espacos.map((e) => [e.id, e.nome]));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="space-y-4">
        <h1 className="titulo-secao">Cartões</h1>
        {cartoes.length === 0 && <Vazio>Nenhum cartão ainda. Cadastre ao lado.</Vazio>}
        {cartoes.map((c) => {
          const usado = c.limiteCentavos > 0 ? Math.min(c.emAbertoCentavos / c.limiteCentavos, 1) : 0;
          return (
            <div key={c.id} className={`cartao-ui ${c.arquivado ? "opacity-50" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Link href={`/cartoes/${c.id}`} className="text-lg font-semibold hover:underline">{c.nome}</Link>
                  <p className="text-xs text-slate-500">
                    Fecha dia {c.diaFechamento} · vence dia {c.diaVencimento} · {nomeEspaco.get(c.espacoId)}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <Link href={`/cartoes/${c.id}`} className="btn-secundario">Ver faturas</Link>
                  <form action={arquivarAcao}>
                    <input type="hidden" name="entidade" value="cartao" />
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="arquivar" value={c.arquivado ? "nao" : "sim"} />
                    <button className="text-xs text-slate-500 hover:underline">{c.arquivado ? "Reativar" : "Arquivar"}</button>
                  </form>
                </div>
              </div>
              <div className="mt-4 h-2 rounded-full bg-slate-100">
                <div className={`h-2 rounded-full ${usado > 0.8 ? "bg-red-500" : "bg-emerald-500"}`} style={{ width: `${usado * 100}%` }} />
              </div>
              <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm">
                <span>Em aberto: <Valor centavos={c.emAbertoCentavos} /></span>
                <span>Disponível: <Valor centavos={c.limiteDisponivelCentavos} /> de <Valor centavos={c.limiteCentavos} /></span>
              </div>
            </div>
          );
        })}
      </section>

      <aside className="cartao-ui h-fit">
        <h2 className="mb-3 font-semibold">Novo cartão</h2>
        <FormAcao acao={criarCartaoAcao} textoBotao="Criar cartão">
          <div>
            <label className="rotulo" htmlFor="nome">Nome</label>
            <input className="campo" id="nome" name="nome" placeholder="Ex.: Nubank" required />
          </div>
          <div>
            <label className="rotulo" htmlFor="limite">Limite</label>
            <input className="campo" id="limite" name="limite" inputMode="decimal" placeholder="0,00" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="rotulo" htmlFor="diaFechamento">Dia de fechamento</label>
              <input className="campo" id="diaFechamento" name="diaFechamento" type="number" min={1} max={31} required />
            </div>
            <div>
              <label className="rotulo" htmlFor="diaVencimento">Dia de vencimento</label>
              <input className="campo" id="diaVencimento" name="diaVencimento" type="number" min={1} max={31} required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="rotulo" htmlFor="espacoId">Espaço</label>
              <select className="campo" id="espacoId" name="espacoId">
                {espacos.map((e) => (
                  <option key={e.id} value={e.id}>{e.nome}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="rotulo" htmlFor="contaPagamentoId">Paga com</label>
              <select className="campo" id="contaPagamentoId" name="contaPagamentoId" defaultValue="">
                <option value="">—</option>
                {contas.map((c) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            O dia de fechamento aparece no app do banco como &quot;melhor dia de compra&quot; ou data de corte.
          </p>
        </FormAcao>
      </aside>
    </div>
  );
}
