import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { cartoes, categorias, contas, espacos, faturas, lancamentos } from "@/db/schema";
import { ErroDominio } from "./erros";

// Toda leitura e escrita passa por aqui para garantir que o registro é do usuário logado.
// Sem isso, um id adivinhado daria acesso a dados de outra pessoa quando o sistema tiver mais usuários.

export async function contaDoUsuario(db: Db, usuarioId: string, id: string) {
  const [linha] = await db.select().from(contas).where(and(eq(contas.id, id), eq(contas.usuarioId, usuarioId)));
  if (!linha) throw new ErroDominio("Conta não encontrada");
  return linha;
}

export async function cartaoDoUsuario(db: Db, usuarioId: string, id: string) {
  const [linha] = await db.select().from(cartoes).where(and(eq(cartoes.id, id), eq(cartoes.usuarioId, usuarioId)));
  if (!linha) throw new ErroDominio("Cartão não encontrado");
  return linha;
}

export async function faturaDoUsuario(db: Db, usuarioId: string, id: string) {
  const [linha] = await db.select().from(faturas).where(and(eq(faturas.id, id), eq(faturas.usuarioId, usuarioId)));
  if (!linha) throw new ErroDominio("Fatura não encontrada");
  return linha;
}

export async function espacoDoUsuario(db: Db, usuarioId: string, id: string) {
  const [linha] = await db.select().from(espacos).where(and(eq(espacos.id, id), eq(espacos.usuarioId, usuarioId)));
  if (!linha) throw new ErroDominio("Espaço não encontrado");
  return linha;
}

export async function categoriaDoUsuario(db: Db, usuarioId: string, id: string) {
  const [linha] = await db
    .select()
    .from(categorias)
    .where(and(eq(categorias.id, id), eq(categorias.usuarioId, usuarioId)));
  if (!linha) throw new ErroDominio("Categoria não encontrada");
  return linha;
}

export async function lancamentoDoUsuario(db: Db, usuarioId: string, id: string) {
  const [linha] = await db
    .select()
    .from(lancamentos)
    .where(and(eq(lancamentos.id, id), eq(lancamentos.usuarioId, usuarioId)));
  if (!linha) throw new ErroDominio("Lançamento não encontrado");
  return linha;
}
