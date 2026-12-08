import { type NextRequest, NextResponse } from "next/server";

const PUBLICAS = ["/login", "/cadastro"];

// Checagem otimista: sem cookie de sessão, manda para o login.
// A validação real da sessão acontece no servidor (src/server/dal.ts).
export function proxy(request: NextRequest) {
  const temSessao = request.cookies.has("sessao");
  const publica = PUBLICAS.some((p) => request.nextUrl.pathname.startsWith(p));
  if (!temSessao && !publica) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico)$).*)"],
};
