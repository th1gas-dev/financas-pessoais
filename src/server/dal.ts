import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { obterDb } from "@/db";
import { COOKIE_SESSAO, lerSessao } from "@/lib/sessao";
import { obterUsuario } from "./servicos/usuarios";

/**
 * Camada de acesso a dados: toda página e ação passa por aqui para saber quem é o usuário.
 * O proxy só faz um redirecionamento otimista; a verificação de verdade é esta.
 */
export const usuarioAtual = cache(async () => {
  const sessao = await lerSessao((await cookies()).get(COOKIE_SESSAO)?.value);
  if (!sessao) return null;
  return obterUsuario(obterDb(), sessao.usuarioId);
});

export async function exigirUsuario() {
  const usuario = await usuarioAtual();
  if (!usuario) redirect("/login");
  return usuario;
}
