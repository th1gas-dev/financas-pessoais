import "server-only";
import { z } from "zod";
import { ErroDominio } from "../servicos/erros";

export type EstadoAcao = { erro?: string; sucesso?: string; versao?: number } | undefined;

/** Executa a ação e transforma erros esperados em mensagem para o formulário. */
export async function executar(fn: () => Promise<string | void>): Promise<EstadoAcao> {
  try {
    const sucesso = await fn();
    return { sucesso: sucesso ?? "Salvo", versao: Date.now() };
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    if (e instanceof z.ZodError) return { erro: e.issues[0]?.message ?? "Dados inválidos" };
    // redirect() e notFound() do Next lançam erros especiais que precisam seguir adiante
    throw e;
  }
}

export function campos(formData: FormData) {
  return Object.fromEntries(
    [...formData.entries()].map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]),
  );
}
