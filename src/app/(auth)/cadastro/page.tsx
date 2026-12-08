import Link from "next/link";
import { FormAcao } from "@/components/form-acao";
import { cadastrar } from "@/server/acoes/auth";

export default function PaginaCadastro() {
  return (
    <>
      <h1 className="mb-4 text-lg font-semibold">Criar conta</h1>
      <FormAcao acao={cadastrar} textoBotao="Criar conta" limparAoSalvar={false}>
        <div>
          <label className="rotulo" htmlFor="nome">Nome</label>
          <input className="campo" id="nome" name="nome" autoComplete="name" required />
        </div>
        <div>
          <label className="rotulo" htmlFor="email">E-mail</label>
          <input className="campo" id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <label className="rotulo" htmlFor="senha">Senha (mínimo 10 caracteres)</label>
          <input className="campo" id="senha" name="senha" type="password" autoComplete="new-password" minLength={10} required />
        </div>
      </FormAcao>
      <p className="mt-4 text-sm text-slate-600">
        Já tem conta? <Link className="text-emerald-700 underline" href="/login">Entrar</Link>
      </p>
    </>
  );
}
