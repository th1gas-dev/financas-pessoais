"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { obterDb } from "@/db";
import { encerrarSessao, iniciarSessao } from "@/lib/sessao";
import { autenticar, criarUsuario } from "../servicos/usuarios";
import { campos, type EstadoAcao, executar } from "./util";

const esquemaCadastro = z.object({
  nome: z.string().min(2, "Informe seu nome"),
  email: z.email("E-mail inválido"),
  senha: z.string().min(10, "A senha precisa ter pelo menos 10 caracteres"),
});

export async function cadastrar(_: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const estado = await executar(async () => {
    const dados = esquemaCadastro.parse(campos(formData));
    const usuario = await criarUsuario(obterDb(), dados);
    await iniciarSessao(usuario.id);
  });
  if (estado?.erro) return estado;
  redirect("/");
}

const esquemaLogin = z.object({ email: z.string().min(1, "Informe o e-mail"), senha: z.string().min(1, "Informe a senha") });

export async function entrar(_: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const estado = await executar(async () => {
    const { email, senha } = esquemaLogin.parse(campos(formData));
    const usuario = await autenticar(obterDb(), email, senha);
    await iniciarSessao(usuario.id);
  });
  if (estado?.erro) return estado;
  redirect("/");
}

export async function sair() {
  await encerrarSessao();
  redirect("/login");
}
