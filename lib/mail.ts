import { env } from "./env";

export type Mail = { para: string; asunto: string; texto: string; html: string; linkBajaUnClic: string };
export type Resultado = { ok: true; id: string } | { ok: false; error: string };

export async function enviarMail(m: Mail): Promise<Resultado> {
  if (!env.resendKey) {
    console.log(`\n[mail simulado] Para: ${m.para}\nAsunto: ${m.asunto}\n${m.texto}\n`);
    return { ok: true, id: "simulado" };
  }
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.mailFrom,
        to: [m.para],
        subject: m.asunto,
        text: m.texto,
        html: m.html,
        reply_to: env.mailReplyTo,
        headers: { "List-Unsubscribe": `<${m.linkBajaUnClic}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      }),
    });
    const cuerpo = (await r.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!r.ok || !cuerpo.id) return { ok: false, error: cuerpo.message || `Resend respondió ${r.status}` };
    return { ok: true, id: cuerpo.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Texto plano a HTML simple: respeta párrafos y convierte el link en botón.
export function htmlDelMail(texto: string, link: string, linkBaja: string, empresa: string): string {
  const parrafos = texto
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 16px">${esc(p).replace(esc(link), `<a href="${esc(link)}" style="color:#c8102e">${esc(link)}</a>`).replace(/\n/g, "<br>")}</p>`)
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;padding:24px;font:16px/1.55 Arial,sans-serif;color:#18181b">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:28px">${parrafos}
<p style="margin:24px 0 8px"><a href="${esc(link)}" style="display:inline-block;background:#c8102e;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold">Dejar mi reseña</a></p></div>
<p style="max-width:560px;margin:16px auto 0;font-size:12px;color:#71717a;text-align:center">Recibiste este mail porque sos cliente de ${esc(empresa)}. <a href="${esc(linkBaja)}" style="color:#71717a">No quiero recibir más mails</a>.</p>
</body></html>`;
}
