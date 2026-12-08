import { ehMesValido, hoje, mesDaData } from "@/lib/dominio/datas";

export type ParametrosBusca = Promise<Record<string, string | string[] | undefined>>;

/** Lê os filtros comuns da URL com valores padrão seguros. */
export async function lerFiltros(searchParams: ParametrosBusca) {
  const p = await searchParams;
  const um = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : undefined);
  const mes = um("mes");
  const visao = um("visao") === "competencia" ? "competencia" : "caixa";
  return {
    mes: mes && ehMesValido(mes) ? mes : mesDaData(hoje()),
    visao: visao as "caixa" | "competencia",
    espaco: um("espaco"),
    um,
  };
}
