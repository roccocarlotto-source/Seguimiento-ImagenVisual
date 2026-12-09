import { bajaPorToken } from "@/lib/pedidos";

// Baja con un clic desde el botón del programa de correo (encabezado List-Unsubscribe-Post).
export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const ok = await bajaPorToken((await params).token);
  return new Response(null, { status: ok ? 200 : 404 });
}
