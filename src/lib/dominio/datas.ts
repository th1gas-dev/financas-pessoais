/**
 * Datas são tratadas como strings "AAAA-MM-DD" (sem fuso horário) para evitar
 * que uma compra feita às 23h vire o dia seguinte por causa de UTC.
 * Meses são strings "AAAA-MM".
 */

export type DataISO = string; // AAAA-MM-DD
export type MesISO = string; // AAAA-MM

const RE_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_MES = /^(\d{4})-(\d{2})$/;

export function ehDataValida(valor: string): boolean {
  const m = RE_DATA.exec(valor);
  if (!m) return false;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return mes >= 1 && mes <= 12 && dia >= 1 && dia <= diasNoMes(ano, mes);
}

export function ehMesValido(valor: string): boolean {
  const m = RE_MES.exec(valor);
  return !!m && Number(m[2]) >= 1 && Number(m[2]) <= 12;
}

export function diasNoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

export function partesData(data: DataISO): { ano: number; mes: number; dia: number } {
  const m = RE_DATA.exec(data);
  if (!m) throw new Error(`Data inválida: ${data}`);
  return { ano: Number(m[1]), mes: Number(m[2]), dia: Number(m[3]) };
}

export function partesMes(mes: MesISO): { ano: number; mes: number } {
  const m = RE_MES.exec(mes);
  if (!m) throw new Error(`Mês inválido: ${mes}`);
  return { ano: Number(m[1]), mes: Number(m[2]) };
}

const pad = (n: number, largura = 2) => String(n).padStart(largura, "0");

export function montarMes(ano: number, mes: number): MesISO {
  return `${pad(ano, 4)}-${pad(mes)}`;
}

/** Monta uma data; se o dia não existir no mês (ex.: 31 em fevereiro), usa o último dia. */
export function montarData(ano: number, mes: number, dia: number): DataISO {
  return `${pad(ano, 4)}-${pad(mes)}-${pad(Math.min(dia, diasNoMes(ano, mes)))}`;
}

export function mesDaData(data: DataISO): MesISO {
  return data.slice(0, 7);
}

export function somarMeses(mes: MesISO, quantidade: number): MesISO {
  const { ano, mes: m } = partesMes(mes);
  const total = ano * 12 + (m - 1) + quantidade;
  return montarMes(Math.floor(total / 12), (total % 12) + 1);
}

export function primeiroDia(mes: MesISO): DataISO {
  return `${mes}-01`;
}

export function ultimoDia(mes: MesISO): DataISO {
  const { ano, mes: m } = partesMes(mes);
  return montarData(ano, m, 31);
}

/** Data de hoje no fuso de São Paulo. */
export function hoje(agora: Date = new Date()): DataISO {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
}

const NOMES_MES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

export function nomeDoMes(mes: MesISO): string {
  const { ano, mes: m } = partesMes(mes);
  const nome = NOMES_MES[m - 1];
  return `${nome[0].toUpperCase()}${nome.slice(1)} de ${ano}`;
}

export function formatarData(data: DataISO): string {
  const { ano, mes, dia } = partesData(data);
  return `${pad(dia)}/${pad(mes)}/${ano}`;
}
