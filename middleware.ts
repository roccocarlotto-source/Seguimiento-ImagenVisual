import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, crearSesion, opcionesCookie, sesionValida } from "./lib/sesion";

export async function middleware(req: NextRequest) {
  if (await sesionValida(req.cookies.get(COOKIE)?.value)) {
    // Sesión válida: se renueva, así solo vence tras 30 minutos sin usar el panel.
    const res = NextResponse.next();
    res.cookies.set(COOKIE, (await crearSesion()).valor, opcionesCookie());
    return res;
  }
  const url = new URL("/login", req.url);
  url.searchParams.set("volver", req.nextUrl.pathname);
  const res = NextResponse.redirect(url);
  res.cookies.delete(COOKIE);
  return res;
}

export const config = { matcher: ["/panel/:path*", "/api/wa/:path*"] };
