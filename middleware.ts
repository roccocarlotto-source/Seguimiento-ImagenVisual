import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, sesionValida } from "./lib/sesion";

export async function middleware(req: NextRequest) {
  if (await sesionValida(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  const url = new URL("/login", req.url);
  url.searchParams.set("volver", req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/panel/:path*", "/api/wa/:path*"] };
