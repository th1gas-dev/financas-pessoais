import { Fragment } from "react";
import { FormAcao } from "@/components/form-acao";
import { obterDb } from "@/db";
import type { Categoria } from "@/db/schema";
import { arquivarAcao, criarCategoriaAcao } from "@/server/acoes/cadastros";
import { exigirUsuario } from "@/server/dal";
import { listarCategorias } from "@/server/servicos/cadastros";

function Linha({ c, sub }: { c: Categoria; sub?: boolean }) {
  return (
    <li className={`flex items-center justify-between py-2 ${sub ? "pl-6" : ""} ${c.arquivada ? "opacity-50" : ""}`}>
      <span className="flex items-center gap-2 text-sm">
        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: c.cor ?? "#94a3b8" }} />
        {c.nome}
      </span>
      <form action={arquivarAcao}>
        <input type="hidden" name="entidade" value="categoria" />
        <input type="hidden" name="id" value={c.id} />
        <input type="hidden" name="arquivar" value={c.arquivada ? "nao" : "sim"} />
        <button className="text-xs text-slate-500 hover:underline">{c.arquivada ? "Reativar" : "Arquivar"}</button>
      </form>
    </li>
  );
}

function ListaCategorias({ titulo, categorias }: { titulo: string; categorias: Categoria[] }) {
  const raiz = categorias.filter((c) => !c.categoriaPaiId);
  const filhas = (id: string) => categorias.filter((c) => c.categoriaPaiId === id);
  return (
    <section className="cartao-ui">
      <h2 className="titulo-secao">{titulo}</h2>
      <ul className="divide-y divide-slate-100">
        {raiz.map((c) => (
          <Fragment key={c.id}>
            <Linha c={c} />
            {filhas(c.id).map((f) => (
              <Linha key={f.id} c={f} sub />
            ))}
          </Fragment>
        ))}
      </ul>
    </section>
  );
}

export default async function PaginaCategorias() {
  const usuario = await exigirUsuario();
  const categorias = await listarCategorias(obterDb(), usuario.id, { incluirArquivadas: true });
  const principais = categorias.filter((c) => !c.categoriaPaiId && !c.arquivada);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_22rem]">
      <ListaCategorias titulo="Despesas" categorias={categorias.filter((c) => c.tipo === "despesa")} />
      <ListaCategorias titulo="Receitas" categorias={categorias.filter((c) => c.tipo === "receita")} />
      <aside className="cartao-ui h-fit">
        <h2 className="mb-3 font-semibold">Nova categoria</h2>
        <FormAcao acao={criarCategoriaAcao} textoBotao="Criar categoria">
          <div>
            <label className="rotulo" htmlFor="nome">Nome</label>
            <input className="campo" id="nome" name="nome" required maxLength={60} />
          </div>
          <div className="grid grid-cols-[1fr_4rem] gap-3">
            <div>
              <label className="rotulo" htmlFor="tipo">Tipo</label>
              <select className="campo" id="tipo" name="tipo">
                <option value="despesa">Despesa</option>
                <option value="receita">Receita</option>
              </select>
            </div>
            <div>
              <label className="rotulo" htmlFor="cor">Cor</label>
              <input className="h-[38px] w-full rounded-lg border border-slate-300" id="cor" name="cor" type="color" defaultValue="#64748b" />
            </div>
          </div>
          <div>
            <label className="rotulo" htmlFor="categoriaPaiId">Subcategoria de (opcional)</label>
            <select className="campo" id="categoriaPaiId" name="categoriaPaiId" defaultValue="">
              <option value="">Nenhuma (categoria principal)</option>
              {principais.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.tipo === "despesa" ? "Despesa" : "Receita"} · {c.nome}
                </option>
              ))}
            </select>
          </div>
        </FormAcao>
      </aside>
    </div>
  );
}
