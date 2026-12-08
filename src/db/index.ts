import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function criarDb(url: string) {
  const cliente = postgres(url, { max: 10 });
  return drizzle(cliente, { schema });
}

export type Db = ReturnType<typeof criarDb>;

// Reaproveita a conexão entre recarregamentos do servidor de desenvolvimento.
const globalParaDb = globalThis as unknown as { __db?: Db };

export function obterDb(): Db {
  if (!globalParaDb.__db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL não configurada. Veja o README.");
    globalParaDb.__db = criarDb(url);
  }
  return globalParaDb.__db;
}

export { criarDb };
