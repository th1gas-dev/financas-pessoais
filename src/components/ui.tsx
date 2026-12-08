import Link from "next/link";
import { type MesISO, nomeDoMes, somarMeses } from "@/lib/dominio/datas";
import { formatarBRL } from "@/lib/dominio/dinheiro";

export function Valor({ centavos, tipo }: { centavos: number; tipo?: "receita" | "despesa" | "transferencia" | "neutro" }) {
  const cor =
    tipo === "receita" ? "text-emerald-700" : tipo === "despesa" ? "text-red-600" : tipo === "transferencia" ? "text-slate-500" : "";
  const sinal = tipo === "receita" ? "+ " : tipo === "despesa" ? "− " : "";
  return <span className={`tabular-nums ${cor}`}>{sinal}{formatarBRL(centavos)}</span>;
}

/** Monta uma URL mantendo os parâmetros atuais e trocando os informados. */
export function urlCom(base: string, atuais: Record<string, string | undefined>, trocas: Record<string, string | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...atuais, ...trocas })) if (v) p.set(k, v);
  const q = p.toString();
  return q ? `${base}?${q}` : base;
}

export function SeletorMes({ base, mes, params }: { base: string; mes: MesISO; params: Record<string, string | undefined> }) {
  return (
    <div className="flex items-center gap-2">
      <Link className="btn-secundario" href={urlCom(base, params, { mes: somarMeses(mes, -1) })} aria-label="Mês anterior">
        ←
      </Link>
      <span className="min-w-40 text-center font-medium">{nomeDoMes(mes)}</span>
      <Link className="btn-secundario" href={urlCom(base, params, { mes: somarMeses(mes, 1) })} aria-label="Próximo mês">
        →
      </Link>
    </div>
  );
}

export function Abas({
  opcoes,
  ativa,
}: {
  opcoes: { valor: string; rotulo: string; href: string }[];
  ativa: string;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {opcoes.map((o) => (
        <Link key={o.valor} href={o.href} className={`aba ${o.valor === ativa ? "aba-ativa" : ""}`}>
          {o.rotulo}
        </Link>
      ))}
    </div>
  );
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500">{children}</p>;
}

export const NOMES_TIPO_CONTA: Record<string, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  carteira: "Carteira",
  investimento: "Investimento",
};

export const NOMES_STATUS_FATURA: Record<string, { rotulo: string; classe: string }> = {
  aberta: { rotulo: "Aberta", classe: "bg-sky-100 text-sky-800" },
  fechada: { rotulo: "Fechada", classe: "bg-amber-100 text-amber-800" },
  parcial: { rotulo: "Paga parcialmente", classe: "bg-orange-100 text-orange-800" },
  paga: { rotulo: "Paga", classe: "bg-emerald-100 text-emerald-800" },
};
