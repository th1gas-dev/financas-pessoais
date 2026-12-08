import {
  type DataISO,
  type MesISO,
  mesDaData,
  montarData,
  partesData,
  partesMes,
  somarMeses,
} from "./datas";

/**
 * Uma fatura é identificada pelo mês do VENCIMENTO (mesReferencia).
 * Ex.: cartão que fecha dia 3 e vence dia 10 — fatura de "2026-12" fecha em 03/12 e vence em 10/12.
 * Cartão que fecha dia 28 e vence dia 5 — fatura de "2027-01" fecha em 28/12 e vence em 05/01.
 */
export interface DatasFatura {
  mesReferencia: MesISO;
  dataFechamento: DataISO;
  dataVencimento: DataISO;
}

function validarDia(dia: number, nome: string) {
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
    throw new Error(`${nome} deve ser um dia entre 1 e 31`);
  }
}

/** Datas de fechamento e vencimento da fatura que vence no mês informado. */
export function datasDaFatura(mesReferencia: MesISO, diaFechamento: number, diaVencimento: number): DatasFatura {
  validarDia(diaFechamento, "Dia de fechamento");
  validarDia(diaVencimento, "Dia de vencimento");
  const venc = partesMes(mesReferencia);
  // Se o vencimento vem depois do fechamento no calendário, os dois caem no mesmo mês;
  // senão, o fechamento é no mês anterior ao vencimento.
  const mesFechamento = diaVencimento > diaFechamento ? mesReferencia : somarMeses(mesReferencia, -1);
  const fech = partesMes(mesFechamento);
  return {
    mesReferencia,
    dataFechamento: montarData(fech.ano, fech.mes, diaFechamento),
    dataVencimento: montarData(venc.ano, venc.mes, diaVencimento),
  };
}

/**
 * Em qual fatura cai uma compra feita em `dataCompra`.
 * Regra padrão: compra ANTES do dia de fechamento entra na fatura que fecha naquele mês;
 * no dia do fechamento ou depois, entra na fatura seguinte.
 * (Cada banco tem sua regra de "melhor dia de compra"; o lançamento pode ser movido manualmente.)
 */
export function faturaDaCompra(dataCompra: DataISO, diaFechamento: number, diaVencimento: number): DatasFatura {
  const { ano, mes } = partesData(dataCompra);
  const fechamentoDoMes = montarData(ano, mes, diaFechamento);
  const mesFechamento = dataCompra < fechamentoDoMes ? mesDaData(dataCompra) : somarMeses(mesDaData(dataCompra), 1);
  const mesReferencia = diaVencimento > diaFechamento ? mesFechamento : somarMeses(mesFechamento, 1);
  return datasDaFatura(mesReferencia, diaFechamento, diaVencimento);
}

/** Faturas de cada parcela de uma compra: a 1ª na fatura da compra, as demais nos meses seguintes. */
export function faturasDasParcelas(
  dataCompra: DataISO,
  numeroParcelas: number,
  diaFechamento: number,
  diaVencimento: number,
): DatasFatura[] {
  const primeira = faturaDaCompra(dataCompra, diaFechamento, diaVencimento);
  return Array.from({ length: numeroParcelas }, (_, i) =>
    datasDaFatura(somarMeses(primeira.mesReferencia, i), diaFechamento, diaVencimento),
  );
}

export type StatusFatura = "aberta" | "fechada" | "paga" | "parcial";

/**
 * Status calculado (não armazenado):
 * - aberta: ainda não chegou o fechamento
 * - paga: pagamentos cobrem o total
 * - parcial: houve pagamento, mas não cobre o total
 * - fechada: fechou e não houve pagamento
 */
export function statusDaFatura(params: {
  hoje: DataISO;
  dataFechamento: DataISO;
  totalCentavos: number;
  pagoCentavos: number;
}): StatusFatura {
  const { hoje, dataFechamento, totalCentavos, pagoCentavos } = params;
  if (hoje < dataFechamento) return "aberta";
  if (pagoCentavos >= totalCentavos) return "paga";
  if (pagoCentavos > 0) return "parcial";
  return "fechada";
}
