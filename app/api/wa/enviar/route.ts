import { enviarWhatsapp } from "@/lib/pedidos";
import { db } from "@/lib/db";
import { filtroClientes, usuarioActual } from "@/lib/usuarios";

// Botón "Enviar por WhatsApp": anota el envío y devuelve el link de wa.me.
// El middleware exige la cookie; acá además se controla que el usuario siga activo.
export async function POST(req: Request) {
  const u = await usuarioActual();
  if (!u) return Response.json({ error: "Tu sesión venció. Volvé a entrar." }, { status: 401 });
  const { clienteId, destino, conocidos } = (await req.json().catch(() => ({}))) as { clienteId?: string; destino?: string; conocidos?: number };
  if (!clienteId) return Response.json({ error: "Falta el cliente." }, { status: 400 });
  if (!(await db.cliente.findFirst({ where: { id: clienteId, ...filtroClientes(u) }, select: { id: true } })))
    return Response.json({ error: "Ese cliente no existe o lo cargó otro usuario." }, { status: 404 });
  const r = await enviarWhatsapp(clienteId, destino === "WEB" ? "WEB" : "GOOGLE", {
    usuarioId: u.id,
    conocidos: Number.isInteger(conocidos) && conocidos! >= 0 ? conocidos : 0,
  });
  return Response.json(r.ok ? { url: r.url } : { error: r.error }, { status: r.ok ? 200 : 422 });
}
