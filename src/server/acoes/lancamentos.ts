"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obterDb } from "@/db";
import { hoje } from "@/lib/dominio/datas";
import { exigirUsuario } from "../dal";
import {
  criarCompraNoCartao,
  criarLancamentoEmConta,
  criarTransferencia,
  estornar,
  excluirLancamento,
  pagarFatura,
} from "../servicos/lancamentos";
import { data, id, idOpcional, inteiro, texto, valor } from "./esquemas";
import { campos, type EstadoAcao, executar } from "./util";

const esquemaConta = z.object({
  tipo: z.enum(["receita", "despesa"]),
  contaId: id,
  valor,
  data,
  descricao: texto("a descrição"),
  categoriaId: idOpcional,
  espacoId: idOpcional,
});

export async function criarLancamentoContaAcao(_: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  return executar(async () => {
    const d = esquemaConta.parse(campos(formData));
    await criarLancamentoEmConta(obterDb(), usuario.id, { ...d, valorCentavos: d.valor });
    revalidatePath("/", "layout");
    return d.tipo === "receita" ? "Receita lançada" : "Despesa lançada";
  });
}

const esquemaTransferencia = z.object({
  contaOrigemId: id,
  contaDestinoId: id,
  valor,
  data,
  descricao: texto("a descrição"),
});

export async function criarTransferenciaAcao(_: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  return executar(async () => {
    const d = esquemaTransferencia.parse(campos(formData));
    await criarTransferencia(obterDb(), usuario.id, { ...d, valorCentavos: d.valor });
    revalidatePath("/", "layout");
    return "Transferência lançada";
  });
}

const esquemaCartao = z.object({
  cartaoId: id,
  valor,
  parcelas: inteiro("Número de parcelas", 1, 48),
  data,
  descricao: texto("a descrição"),
  categoriaId: idOpcional,
  espacoId: idOpcional,
});

export async function criarCompraCartaoAcao(_: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  return executar(async () => {
    const d = esquemaCartao.parse(campos(formData));
    await criarCompraNoCartao(obterDb(), usuario.id, {
      cartaoId: d.cartaoId,
      valorTotalCentavos: d.valor,
      numeroParcelas: d.parcelas,
      dataCompra: d.data,
      descricao: d.descricao,
      categoriaId: d.categoriaId,
      espacoId: d.espacoId,
    });
    revalidatePath("/", "layout");
    return d.parcelas > 1 ? `Compra lançada em ${d.parcelas} parcelas` : "Compra lançada";
  });
}

const esquemaPagamento = z.object({ faturaId: id, contaId: id, valor, data });

export async function pagarFaturaAcao(_: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  return executar(async () => {
    const d = esquemaPagamento.parse(campos(formData));
    await pagarFatura(obterDb(), usuario.id, { faturaId: d.faturaId, contaId: d.contaId, valorCentavos: d.valor, data: d.data });
    revalidatePath("/", "layout");
    return "Pagamento registrado";
  });
}

export async function excluirLancamentoAcao(_: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  return executar(async () => {
    const lancamentoId = id.parse(formData.get("id"));
    const { excluiuCompraInteira } = await excluirLancamento(obterDb(), usuario.id, lancamentoId);
    revalidatePath("/", "layout");
    return excluiuCompraInteira ? "Compra e parcelas excluídas" : "Lançamento excluído";
  });
}

export async function estornarAcao(_: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  return executar(async () => {
    const lancamentoId = id.parse(formData.get("id"));
    await estornar(obterDb(), usuario.id, { lancamentoId, data: hoje() });
    revalidatePath("/", "layout");
    return "Estorno lançado";
  });
}
