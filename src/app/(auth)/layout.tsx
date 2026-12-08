import { redirect } from "next/navigation";
import { usuarioAtual } from "@/server/dal";

export default async function LayoutAuth({ children }: { children: React.ReactNode }) {
  if (await usuarioAtual()) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <p className="mb-6 text-center text-2xl font-semibold">Finanças Pessoais</p>
        <div className="cartao-ui">{children}</div>
      </div>
    </main>
  );
}
