import Link from "next/link";
import { FormAcao } from "@/components/form-acao";
import { entrar } from "@/server/acoes/auth";

export default function PaginaLogin() {
  return (
    <>
      <h1 className="mb-4 text-lg font-semibold">Entrar</h1>
      <FormAcao acao={entrar} textoBotao="Entrar" limparAoSalvar={false}>
        <div>
          <label className="rotulo" htmlFor="email">E-mail</label>
          <input className="campo" id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <label className="rotulo" htmlFor="senha">Senha</label>
          <input className="campo" id="senha" name="senha" type="password" autoComplete="current-password" required />
        </div>
      </FormAcao>
      <p className="mt-4 text-sm text-slate-600">
        Primeiro acesso? <Link className="text-emerald-700 underline" href="/cadastro">Criar conta</Link>
      </p>
    </>
  );
}
