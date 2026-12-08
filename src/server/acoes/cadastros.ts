"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obterDb } from "@/db";
import { exigirUsuario } from "../dal";
import {
  arquivarCartao,
  arquivarCategoria,
  arquivarConta,
  criarCartao,
  criarCategoria,
  criarConta,
} from "../servicos/cadastros";
import { id, idOpcional, inteiro, texto, valor, valorPodeZero } from "./esquemas";
import { campos, type EstadoAcao, executar } from "./util";

const esquemaConta = z.object({
  nome: texto("o nome"),
  tipo: z.enum(["corrente", "poupanca", "carteira", "investimento"], "Tipo inválido"),
  espacoId: id,
  saldoInicial: valorPodeZero,
});

export async function criarContaAcao(_: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  return executar(async () => {
    const d = esquemaConta.parse(campos(formData));
    await criarConta(obterDb(), usuario.id, { nome: d.nome, tipo: d.tipo, espacoId: d.espacoId, saldoInicialCentavos: d.saldoInicial });
    revalidatePath("/", "layout");
    return "Conta criada";
  });
}

const esquemaCartao = z.object({
  nome: texto("o nome"),
  espacoId: id,
  limite: valor,
  diaFechamento: inteiro("Dia de fechamento", 1, 31),
  diaVencimento: inteiro("Dia de vencimento", 1, 31),
  contaPagamentoId: idOpcional,
});

export async function criarCartaoAcao(_: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  return executar(async () => {
    const d = esquemaCartao.parse(campos(formData));
    await criarCartao(obterDb(), usuario.id, {
      nome: d.nome,
      espacoId: d.espacoId,
      limiteCentavos: d.limite,
      diaFechamento: d.diaFechamento,
      diaVencimento: d.diaVencimento,
      contaPagamentoId: d.contaPagamentoId,
    });
    revalidatePath("/", "layout");
    return "Cartão criado";
  });
}

const esquemaCategoria = z.object({
  nome: texto("o nome", 60),
  tipo: z.enum(["receita", "despesa"], "Tipo inválido"),
  categoriaPaiId: idOpcional,
  cor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida").optional(),
});

export async function criarCategoriaAcao(_: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  return executar(async () => {
    const d = esquemaCategoria.parse(campos(formData));
    await criarCategoria(obterDb(), usuario.id, d);
    revalidatePath("/", "layout");
    return "Categoria criada";
  });
}

const esquemaArquivar = z.object({
  entidade: z.enum(["conta", "cartao", "categoria"]),
  id,
  arquivar: z.enum(["sim", "nao"]),
});

export async function arquivarAcao(formData: FormData) {
  const usuario = await exigirUsuario();
  const d = esquemaArquivar.parse(campos(formData));
  const db = obterDb();
  const valorArquivar = d.arquivar === "sim";
  if (d.entidade === "conta") await arquivarConta(db, usuario.id, d.id, valorArquivar);
  if (d.entidade === "cartao") await arquivarCartao(db, usuario.id, d.id, valorArquivar);
  if (d.entidade === "categoria") await arquivarCategoria(db, usuario.id, d.id, valorArquivar);
  revalidatePath("/", "layout");
}
