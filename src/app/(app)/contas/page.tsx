import { FormAcao } from "@/components/form-acao";
import { NOMES_TIPO_CONTA, Valor, Vazio } from "@/components/ui";
import { obterDb } from "@/db";
import { arquivarAcao, criarContaAcao } from "@/server/acoes/cadastros";
import { exigirUsuario } from "@/server/dal";
import { listarContasComSaldo, listarEspacos } from "@/server/servicos/cadastros";

export default async function PaginaContas() {
  const usuario = await exigirUsuario();
  const db = obterDb();
  const [contas, espacos] = await Promise.all([
    listarContasComSaldo(db, usuario.id, { incluirArquivadas: true }),
    listarEspacos(db, usuario.id),
  ]);
  const nomeEspaco = new Map(espacos.map((e) => [e.id, e.nome]));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="cartao-ui">
        <h1 className="titulo-secao">Contas</h1>
        {contas.length === 0 ? (
          <Vazio>Nenhuma conta ainda. Cadastre ao lado sua conta corrente, poupança e carteira.</Vazio>
        ) : (
          <ul className="divide-y divide-slate-100">
            {contas.map((c) => (
              <li key={c.id} className={`flex items-center justify-between gap-3 py-3 ${c.arquivada ? "opacity-50" : ""}`}>
                <div>
                  <p className="font-medium">{c.nome}</p>
                  <p className="text-xs text-slate-500">
                    {NOMES_TIPO_CONTA[c.tipo]} · {nomeEspaco.get(c.espacoId)}
                    {c.arquivada && " · arquivada"}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className={`font-medium ${c.saldoCentavos < 0 ? "text-red-600" : ""}`}><Valor centavos={c.saldoCentavos} /></span>
                  <form action={arquivarAcao}>
                    <input type="hidden" name="entidade" value="conta" />
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="arquivar" value={c.arquivada ? "nao" : "sim"} />
                    <button className="text-xs text-slate-500 hover:underline">{c.arquivada ? "Reativar" : "Arquivar"}</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <aside className="cartao-ui h-fit">
        <h2 className="mb-3 font-semibold">Nova conta</h2>
        <FormAcao acao={criarContaAcao} textoBotao="Criar conta">
          <div>
            <label className="rotulo" htmlFor="nome">Nome</label>
            <input className="campo" id="nome" name="nome" placeholder="Ex.: Nubank" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="rotulo" htmlFor="tipo">Tipo</label>
              <select className="campo" id="tipo" name="tipo">
                {Object.entries(NOMES_TIPO_CONTA).map(([v, r]) => (
                  <option key={v} value={v}>{r}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="rotulo" htmlFor="espacoId">Espaço</label>
              <select className="campo" id="espacoId" name="espacoId">
                {espacos.map((e) => (
                  <option key={e.id} value={e.id}>{e.nome}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="rotulo" htmlFor="saldoInicial">Saldo atual</label>
            <input className="campo" id="saldoInicial" name="saldoInicial" inputMode="decimal" placeholder="0,00" />
            <p className="mt-1 text-xs text-slate-500">O saldo de hoje no banco. Os lançamentos são somados a partir dele.</p>
          </div>
        </FormAcao>
      </aside>
    </div>
  );
}
