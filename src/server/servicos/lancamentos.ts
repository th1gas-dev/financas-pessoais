import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "@/db";
import { cartoes, categorias, comprasParceladas, contas, espacos, faturas, lancamentos } from "@/db/schema";
import { type DataISO, type MesISO, ehDataValida, primeiroDia, ultimoDia } from "@/lib/dominio/datas";
import { dividirParcelas } from "@/lib/dominio/dinheiro";
import { faturaDaCompra, faturasDasParcelas } from "@/lib/dominio/fatura";
import {
  cartaoDoUsuario,
  categoriaDoUsuario,
  contaDoUsuario,
  espacoDoUsuario,
  faturaDoUsuario,
  lancamentoDoUsuario,
} from "./dono";
import { ErroDominio } from "./erros";
import { obterOuCriarFatura } from "./faturas";

const MAX_PARCELAS = 48;

function validarBasico(valorCentavos: number, data: DataISO, descricao: string) {
  if (!Number.isSafeInteger(valorCentavos) || valorCentavos <= 0) throw new ErroDominio("Informe um valor maior que zero");
  if (!ehDataValida(data)) throw new ErroDominio("Data inválida");
  if (!descricao.trim()) throw new ErroDominio("Informe uma descrição");
}

async function validarCategoria(db: Db, usuarioId: string, categoriaId: string | null | undefined, tipo: "receita" | "despesa") {
  if (!categoriaId) return null;
  const categoria = await categoriaDoUsuario(db, usuarioId, categoriaId);
  if (categoria.tipo !== tipo) {
    throw new ErroDominio(`Escolha uma categoria de ${tipo === "receita" ? "receita" : "despesa"}`);
  }
  return categoria.id;
}

/** Receita ou despesa em uma conta (dinheiro sai ou entra na data informada). */
export async function criarLancamentoEmConta(
  db: Db,
  usuarioId: string,
  dados: {
    tipo: "receita" | "despesa";
    contaId: string;
    valorCentavos: number;
    data: DataISO;
    descricao: string;
    categoriaId?: string | null;
    espacoId?: string | null;
  },
) {
  validarBasico(dados.valorCentavos, dados.data, dados.descricao);
  const conta = await contaDoUsuario(db, usuarioId, dados.contaId);
  const categoriaId = await validarCategoria(db, usuarioId, dados.categoriaId, dados.tipo);
  const espacoId = dados.espacoId ?? conta.espacoId;
  await espacoDoUsuario(db, usuarioId, espacoId);
  const [lancamento] = await db
    .insert(lancamentos)
    .values({
      usuarioId,
      espacoId,
      tipo: dados.tipo,
      valorCentavos: dados.valorCentavos,
      descricao: dados.descricao.trim(),
      dataOcorrencia: dados.data,
      dataCaixa: dados.data,
      contaId: conta.id,
      categoriaId,
    })
    .returning();
  return lancamento;
}

/** Transferência entre contas do usuário (inclui aporte e resgate de investimento). */
export async function criarTransferencia(
  db: Db,
  usuarioId: string,
  dados: { contaOrigemId: string; contaDestinoId: string; valorCentavos: number; data: DataISO; descricao: string },
) {
  validarBasico(dados.valorCentavos, dados.data, dados.descricao);
  if (dados.contaOrigemId === dados.contaDestinoId) throw new ErroDominio("Origem e destino precisam ser diferentes");
  const origem = await contaDoUsuario(db, usuarioId, dados.contaOrigemId);
  await contaDoUsuario(db, usuarioId, dados.contaDestinoId);
  const [lancamento] = await db
    .insert(lancamentos)
    .values({
      usuarioId,
      espacoId: origem.espacoId,
      tipo: "transferencia",
      valorCentavos: dados.valorCentavos,
      descricao: dados.descricao.trim(),
      dataOcorrencia: dados.data,
      dataCaixa: dados.data,
      contaId: origem.id,
      contaDestinoId: dados.contaDestinoId,
    })
    .returning();
  return lancamento;
}

/**
 * Compra no cartão, à vista ou parcelada. Cada parcela vira um lançamento na fatura certa.
 * data_ocorrencia = data da compra (competência); data_caixa = vencimento da fatura da parcela.
 */
export async function criarCompraNoCartao(
  db: Db,
  usuarioId: string,
  dados: {
    cartaoId: string;
    valorTotalCentavos: number;
    numeroParcelas: number;
    dataCompra: DataISO;
    descricao: string;
    categoriaId?: string | null;
    espacoId?: string | null;
  },
) {
  validarBasico(dados.valorTotalCentavos, dados.dataCompra, dados.descricao);
  if (!Number.isInteger(dados.numeroParcelas) || dados.numeroParcelas < 1 || dados.numeroParcelas > MAX_PARCELAS) {
    throw new ErroDominio(`Número de parcelas deve ser entre 1 e ${MAX_PARCELAS}`);
  }
  if (dados.valorTotalCentavos < dados.numeroParcelas) throw new ErroDominio("Valor muito baixo para esse parcelamento");

  const cartao = await cartaoDoUsuario(db, usuarioId, dados.cartaoId);
  const categoriaId = await validarCategoria(db, usuarioId, dados.categoriaId, "despesa");
  const espacoId = dados.espacoId ?? cartao.espacoId;
  await espacoDoUsuario(db, usuarioId, espacoId);

  const valores = dividirParcelas(dados.valorTotalCentavos, dados.numeroParcelas);
  const datasFaturas = faturasDasParcelas(dados.dataCompra, dados.numeroParcelas, cartao.diaFechamento, cartao.diaVencimento);
  const descricao = dados.descricao.trim();

  return db.transaction(async (tx) => {
    let compraParceladaId: string | null = null;
    if (dados.numeroParcelas > 1) {
      const [compra] = await tx
        .insert(comprasParceladas)
        .values({
          usuarioId,
          cartaoId: cartao.id,
          espacoId,
          categoriaId,
          descricao,
          valorTotalCentavos: dados.valorTotalCentavos,
          numeroParcelas: dados.numeroParcelas,
          dataCompra: dados.dataCompra,
        })
        .returning({ id: comprasParceladas.id });
      compraParceladaId = compra.id;
    }

    const criados = [];
    for (let i = 0; i < valores.length; i++) {
      const fatura = await obterOuCriarFatura(tx as unknown as Db, usuarioId, cartao, datasFaturas[i].mesReferencia);
      const [lancamento] = await tx
        .insert(lancamentos)
        .values({
          usuarioId,
          espacoId,
          tipo: "despesa",
          valorCentavos: valores[i],
          descricao,
          dataOcorrencia: dados.dataCompra,
          dataCaixa: fatura.dataVencimento,
          faturaId: fatura.id,
          categoriaId,
          compraParceladaId,
          numeroParcela: compraParceladaId ? i + 1 : null,
        })
        .returning();
      criados.push(lancamento);
    }
    return { compraParceladaId, lancamentos: criados };
  });
}

/** Pagamento (total ou parcial) de fatura: transferência da conta para a fatura. */
export async function pagarFatura(
  db: Db,
  usuarioId: string,
  dados: { faturaId: string; contaId: string; valorCentavos: number; data: DataISO },
) {
  validarBasico(dados.valorCentavos, dados.data, "Pagamento de fatura");
  const fatura = await faturaDoUsuario(db, usuarioId, dados.faturaId);
  const conta = await contaDoUsuario(db, usuarioId, dados.contaId);
  const cartao = await cartaoDoUsuario(db, usuarioId, fatura.cartaoId);
  const [lancamento] = await db
    .insert(lancamentos)
    .values({
      usuarioId,
      espacoId: cartao.espacoId,
      tipo: "transferencia",
      valorCentavos: dados.valorCentavos,
      descricao: `Pagamento fatura ${cartao.nome} ${fatura.mesReferencia}`,
      dataOcorrencia: dados.data,
      dataCaixa: dados.data,
      contaId: conta.id,
      faturaDestinoId: fatura.id,
    })
    .returning();
  return lancamento;
}

/**
 * Estorno de uma despesa: crédito com a mesma categoria. Reduz o gasto, não conta como receita.
 * No cartão, o crédito entra na fatura correspondente à data do estorno.
 */
export async function estornar(
  db: Db,
  usuarioId: string,
  dados: { lancamentoId: string; valorCentavos?: number; data: DataISO },
) {
  const original = await lancamentoDoUsuario(db, usuarioId, dados.lancamentoId);
  if (original.tipo !== "despesa") throw new ErroDominio("Só despesas podem ser estornadas");
  const [{ jaEstornado }] = await db
    .select({ jaEstornado: sql<string>`coalesce(sum(${lancamentos.valorCentavos}), 0)` })
    .from(lancamentos)
    .where(eq(lancamentos.estornoDeId, original.id));
  const disponivel = original.valorCentavos - Number(jaEstornado);
  const valor = dados.valorCentavos ?? disponivel;
  if (disponivel <= 0) throw new ErroDominio("Esse lançamento já foi totalmente estornado");
  if (valor <= 0 || valor > disponivel) throw new ErroDominio("Valor do estorno maior que o disponível");
  if (!ehDataValida(dados.data)) throw new ErroDominio("Data inválida");

  let destino: { contaId: string | null; faturaId: string | null; dataCaixa: DataISO };
  if (original.faturaId) {
    const faturaOriginal = await faturaDoUsuario(db, usuarioId, original.faturaId);
    const cartao = await cartaoDoUsuario(db, usuarioId, faturaOriginal.cartaoId);
    const { mesReferencia } = faturaDaCompra(dados.data, cartao.diaFechamento, cartao.diaVencimento);
    const fatura = await obterOuCriarFatura(db, usuarioId, cartao, mesReferencia);
    destino = { contaId: null, faturaId: fatura.id, dataCaixa: fatura.dataVencimento };
  } else {
    destino = { contaId: original.contaId, faturaId: null, dataCaixa: dados.data };
  }

  const [estorno] = await db
    .insert(lancamentos)
    .values({
      usuarioId,
      espacoId: original.espacoId,
      tipo: "receita",
      valorCentavos: valor,
      descricao: `Estorno: ${original.descricao}`,
      dataOcorrencia: dados.data,
      dataCaixa: destino.dataCaixa,
      contaId: destino.contaId,
      faturaId: destino.faturaId,
      categoriaId: original.categoriaId,
      estornoDeId: original.id,
    })
    .returning();
  return estorno;
}

/**
 * Exclui um lançamento. Parcela exclui a compra inteira (todas as parcelas).
 * Estornos ligados ao lançamento também saem, para não virarem "receita" solta.
 */
export async function excluirLancamento(db: Db, usuarioId: string, id: string) {
  const lancamento = await lancamentoDoUsuario(db, usuarioId, id);
  await db.transaction(async (tx) => {
    if (lancamento.compraParceladaId) {
      const parcelas = await tx
        .select({ id: lancamentos.id })
        .from(lancamentos)
        .where(eq(lancamentos.compraParceladaId, lancamento.compraParceladaId));
      const ids = parcelas.map((p) => p.id);
      if (ids.length) await tx.delete(lancamentos).where(inArray(lancamentos.estornoDeId, ids));
      await tx
        .delete(comprasParceladas)
        .where(and(eq(comprasParceladas.id, lancamento.compraParceladaId), eq(comprasParceladas.usuarioId, usuarioId)));
    } else {
      await tx.delete(lancamentos).where(eq(lancamentos.estornoDeId, lancamento.id));
      await tx.delete(lancamentos).where(and(eq(lancamentos.id, lancamento.id), eq(lancamentos.usuarioId, usuarioId)));
    }
  });
  return { excluiuCompraInteira: !!lancamento.compraParceladaId };
}

export type Visao = "caixa" | "competencia";

/** Lançamentos do mês, pela data de caixa (padrão) ou de competência. */
export async function listarLancamentosDoMes(
  db: Db,
  usuarioId: string,
  filtros: { mes: MesISO; visao?: Visao; espacoId?: string | null; tipo?: "receita" | "despesa" | "transferencia" | null },
) {
  const coluna = filtros.visao === "competencia" ? lancamentos.dataOcorrencia : lancamentos.dataCaixa;
  const contaDestino = alias(contas, "conta_destino");
  return db
    .select({
      id: lancamentos.id,
      tipo: lancamentos.tipo,
      descricao: lancamentos.descricao,
      valorCentavos: lancamentos.valorCentavos,
      dataOcorrencia: lancamentos.dataOcorrencia,
      dataCaixa: lancamentos.dataCaixa,
      status: lancamentos.status,
      numeroParcela: lancamentos.numeroParcela,
      compraParceladaId: lancamentos.compraParceladaId,
      estornoDeId: lancamentos.estornoDeId,
      faturaId: lancamentos.faturaId,
      categoriaNome: categorias.nome,
      categoriaCor: categorias.cor,
      espacoNome: espacos.nome,
      contaNome: contas.nome,
      contaDestinoNome: contaDestino.nome,
      cartaoNome: cartoes.nome,
      totalParcelas: comprasParceladas.numeroParcelas,
    })
    .from(lancamentos)
    .leftJoin(categorias, eq(categorias.id, lancamentos.categoriaId))
    .leftJoin(espacos, eq(espacos.id, lancamentos.espacoId))
    .leftJoin(contas, eq(contas.id, lancamentos.contaId))
    .leftJoin(contaDestino, eq(contaDestino.id, lancamentos.contaDestinoId))
    .leftJoin(faturas, or(eq(faturas.id, lancamentos.faturaId), eq(faturas.id, lancamentos.faturaDestinoId)))
    .leftJoin(cartoes, eq(cartoes.id, faturas.cartaoId))
    .leftJoin(comprasParceladas, eq(comprasParceladas.id, lancamentos.compraParceladaId))
    .where(
      and(
        eq(lancamentos.usuarioId, usuarioId),
        gte(coluna, primeiroDia(filtros.mes)),
        lte(coluna, ultimoDia(filtros.mes)),
        filtros.espacoId === "sem" ? isNull(lancamentos.espacoId) : filtros.espacoId ? eq(lancamentos.espacoId, filtros.espacoId) : undefined,
        filtros.tipo ? eq(lancamentos.tipo, filtros.tipo) : undefined,
      ),
    )
    .orderBy(desc(coluna), desc(lancamentos.criadoEm), asc(lancamentos.numeroParcela));
}
