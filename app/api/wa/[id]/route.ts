import { abrirWhatsapp } from "@/lib/pedidos";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const link = await abrirWhatsapp((await params).id);
  if (!link) return Response.redirect(new URL("/panel?error=" + encodeURIComponent("Ese WhatsApp ya no se puede abrir."), req.url), 303);
  return Response.redirect(link, 303);
}
