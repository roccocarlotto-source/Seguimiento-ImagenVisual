import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, crearSesion, opcionesCookie, sesionValida } from "./lib/sesion";

export async function middleware(req: NextRequest) {
  const s = await sesionValida(req.cookies.get(COOKIE)?.value);
  if (s) {
    // Sesión válida: se renueva (30 minutos más sin uso), sin pasar de 12 horas desde que se entró.
    const res = NextResponse.next();
    res.cookies.set(COOKIE, (await crearSesion(s)).valor, opcionesCookie());
    return res;
  }
  if (req.nextUrl.pathname.startsWith("/api/")) {
    const res = NextResponse.json({ error: "Tu sesión venció. Volvé a entrar." }, { status: 401 });
    res.cookies.delete(COOKIE);
    return res;
  }
  const url = new URL("/login", req.url);
  url.searchParams.set("volver", req.nextUrl.pathname);
  const res = NextResponse.redirect(url);
  res.cookies.delete(COOKIE);
  return res;
}

export const config = { matcher: ["/panel/:path*", "/api/wa/:path*"] };
