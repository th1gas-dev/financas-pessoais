import { z } from "zod";
import { ehDataValida } from "@/lib/dominio/datas";
import { paraCentavos } from "@/lib/dominio/dinheiro";

export const valor = z.string().transform((v, ctx) => {
  const c = paraCentavos(v);
  if (c === null || c <= 0) {
    ctx.addIssue({ code: "custom", message: "Informe um valor válido, ex.: 1.234,56" });
    return z.NEVER;
  }
  return c;
});

export const valorPodeZero = z.string().transform((v, ctx) => {
  if (v === "") return 0;
  const c = paraCentavos(v);
  if (c === null) {
    ctx.addIssue({ code: "custom", message: "Informe um valor válido, ex.: 1.234,56" });
    return z.NEVER;
  }
  return c;
});

export const data = z.string().refine(ehDataValida, "Data inválida");
export const id = z.uuid("Seleção inválida");
export const idOpcional = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.uuid("Seleção inválida").nullable());
export const texto = (nome: string, max = 120) =>
  z.string().min(1, `Informe ${nome}`).max(max, `${nome} muito longo`);
export const inteiro = (nome: string, min: number, max: number) =>
  z.coerce.number().int(`${nome} inválido`).min(min, `${nome} deve ser pelo menos ${min}`).max(max, `${nome} deve ser no máximo ${max}`);
