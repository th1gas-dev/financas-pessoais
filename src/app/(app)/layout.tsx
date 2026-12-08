import Link from "next/link";
import { sair } from "@/server/acoes/auth";
import { exigirUsuario } from "@/server/dal";

const LINKS = [
  { href: "/", rotulo: "Resumo" },
  { href: "/lancamentos", rotulo: "Lançamentos" },
  { href: "/cartoes", rotulo: "Cartões" },
  { href: "/contas", rotulo: "Contas" },
  { href: "/categorias", rotulo: "Categorias" },
];

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const usuario = await exigirUsuario();
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="font-semibold">Finanças Pessoais</Link>
          <nav className="flex flex-wrap gap-1 text-sm">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="aba">{l.rotulo}</Link>
            ))}
          </nav>
          <form action={sair} className="flex items-center gap-3 text-sm text-slate-600">
            <span className="hidden sm:inline">{usuario.nome}</span>
            <button className="underline-offset-2 hover:underline">Sair</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
