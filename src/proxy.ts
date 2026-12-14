import { NextResponse, type NextRequest } from "next/server";

// Verificação otimista: sem cookie de sessão, manda para o login.
// A validação real da sessão acontece no servidor (requireUser) em cada página e rota.
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has("aelon_session");
  if (!hasSession) {
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    const url = new URL("/login", request.url);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|api/webhooks|_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico|jpg)$).*)"],
};
