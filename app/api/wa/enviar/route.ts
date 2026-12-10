import { enviarWhatsapp } from "@/lib/pedidos";

// Botón "Enviar por WhatsApp": anota el envío y devuelve el link de wa.me.
// Protegida por el middleware (requiere sesión).
export async function POST(req: Request) {
  const { clienteId, destino } = (await req.json().catch(() => ({}))) as { clienteId?: string; destino?: string };
  if (!clienteId) return Response.json({ error: "Falta el cliente." }, { status: 400 });
  const r = await enviarWhatsapp(clienteId, destino === "WEB" ? "WEB" : "GOOGLE");
  return Response.json(r.ok ? { url: r.url } : { error: r.error }, { status: r.ok ? 200 : 422 });
}
