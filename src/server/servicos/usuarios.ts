import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { categorias, espacos, usuarios } from "@/db/schema";
import { ErroDominio } from "./erros";

const CATEGORIAS_PADRAO: { nome: string; tipo: "receita" | "despesa"; cor: string }[] = [
  { nome: "Salário", tipo: "receita", cor: "#16a34a" },
  { nome: "Serviços (PJ)", tipo: "receita", cor: "#15803d" },
  { nome: "Rendimentos", tipo: "receita", cor: "#0d9488" },
  { nome: "Outras receitas", tipo: "receita", cor: "#65a30d" },
  { nome: "Moradia", tipo: "despesa", cor: "#7c3aed" },
  { nome: "Alimentação", tipo: "despesa", cor: "#ea580c" },
  { nome: "Mercado", tipo: "despesa", cor: "#f59e0b" },
  { nome: "Transporte", tipo: "despesa", cor: "#0284c7" },
  { nome: "Saúde", tipo: "despesa", cor: "#e11d48" },
  { nome: "Educação", tipo: "despesa", cor: "#4f46e5" },
  { nome: "Lazer", tipo: "despesa", cor: "#db2777" },
  { nome: "Assinaturas", tipo: "despesa", cor: "#9333ea" },
  { nome: "Compras", tipo: "despesa", cor: "#c026d3" },
  { nome: "Impostos (DAS)", tipo: "despesa", cor: "#475569" },
  { nome: "Ferramentas e software", tipo: "despesa", cor: "#0891b2" },
  { nome: "Tarifas", tipo: "despesa", cor: "#64748b" },
  { nome: "Juros e encargos", tipo: "despesa", cor: "#b91c1c" },
  { nome: "Outras despesas", tipo: "despesa", cor: "#78716c" },
];

export async function criarUsuario(db: Db, dados: { nome: string; email: string; senha: string }) {
  const email = dados.email.trim().toLowerCase();
  const [existente] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, email));
  if (existente) throw new ErroDominio("Já existe uma conta com esse e-mail");

  const senhaHash = await bcrypt.hash(dados.senha, 12);

  return db.transaction(async (tx) => {
    const [usuario] = await tx
      .insert(usuarios)
      .values({ nome: dados.nome.trim(), email, senhaHash })
      .returning({ id: usuarios.id, nome: usuarios.nome });

    await tx.insert(espacos).values([
      { usuarioId: usuario.id, nome: "Pessoal", tipo: "pessoal" },
      { usuarioId: usuario.id, nome: "MEI", tipo: "mei" },
    ]);
    await tx.insert(categorias).values(CATEGORIAS_PADRAO.map((c) => ({ ...c, usuarioId: usuario.id })));

    return usuario;
  });
}

export async function autenticar(db: Db, email: string, senha: string) {
  const [usuario] = await db
    .select()
    .from(usuarios)
    .where(eq(usuarios.email, email.trim().toLowerCase()));
  // Compara mesmo sem usuário, para não revelar pelo tempo de resposta quais e-mails existem.
  const hash = usuario?.senhaHash ?? "$2b$12$C6UzMDM.H6dfI/f/IKcEeO7Z8m1Sx8L7m7P9JZb2e5yO1QJx8Qh2a";
  const ok = await bcrypt.compare(senha, hash);
  if (!usuario || !ok) throw new ErroDominio("E-mail ou senha incorretos");
  return { id: usuario.id, nome: usuario.nome };
}

export async function obterUsuario(db: Db, id: string) {
  const [usuario] = await db
    .select({ id: usuarios.id, nome: usuarios.nome, email: usuarios.email })
    .from(usuarios)
    .where(eq(usuarios.id, id));
  return usuario ?? null;
}
