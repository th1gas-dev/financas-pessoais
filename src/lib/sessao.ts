import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";

export const COOKIE_SESSAO = "sessao";
const DURACAO_DIAS = 30;

function chave() {
  const segredo = process.env.SESSION_SECRET;
  if (!segredo || segredo.length < 32) {
    throw new Error("SESSION_SECRET ausente ou curta (mínimo 32 caracteres). Veja o README.");
  }
  return new TextEncoder().encode(segredo);
}

export async function assinarSessao(usuarioId: string) {
  return new SignJWT({ sub: usuarioId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DURACAO_DIAS}d`)
    .sign(chave());
}

export async function lerSessao(token: string | undefined): Promise<{ usuarioId: string } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, chave(), { algorithms: ["HS256"] });
    return typeof payload.sub === "string" ? { usuarioId: payload.sub } : null;
  } catch {
    return null;
  }
}

export async function iniciarSessao(usuarioId: string) {
  const token = await assinarSessao(usuarioId);
  (await cookies()).set(COOKIE_SESSAO, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_DIAS * 24 * 60 * 60,
  });
}

export async function encerrarSessao() {
  (await cookies()).delete(COOKIE_SESSAO);
}
