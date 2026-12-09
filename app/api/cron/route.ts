import { timingSafeEqual } from "node:crypto";
import { procesarMails } from "@/lib/pedidos";

export const dynamic = "force-dynamic";

// Lo llama el envío programado cada 15 minutos: GET con "Authorization: Bearer <CRON_SECRET>".
export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET ?? "";
  const recibido = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const ok = secreto.length >= 32 && recibido.length === secreto.length && timingSafeEqual(Buffer.from(recibido), Buffer.from(secreto));
  if (!ok) return Response.json({ error: "no autorizado" }, { status: 401 });
  return Response.json(await procesarMails());
}
