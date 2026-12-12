import { env } from "./env";

export type Mail = { para: string; asunto: string; texto: string; html: string; de?: string; responderA?: string };

// Desde dónde sale el mail de un usuario y a dónde van las respuestas.
// - Casilla del dominio verificado: sale desde su casilla ("IMAGEN VISUAL · Gabriel <gabriel@...>"; la empresa siempre en mayúsculas).
// - Casilla de otro dominio (Gmail, etc.): sale desde MAIL_FROM y las respuestas le llegan a él.
// - Sin usuario (envíos viejos): MAIL_FROM y MAIL_REPLY_TO.
export function remitente(u: { nombre: string; email: string } | null | undefined, empresa: string): { de: string; responderA?: string } {
  if (!u) return { de: env.mailFrom, responderA: env.mailReplyTo };
  const email = u.email.trim().toLowerCase();
  const nombre = `${empresa.toUpperCase()} · ${u.nombre}`.replace(/[<>"\r\n]/g, "");
  if (email.endsWith("@" + env.mailDominioUsuarios)) return { de: `${nombre} <${email}>`, responderA: email };
  return { de: env.mailFrom, responderA: email };
}
export type Resultado = { ok: true; id: string } | { ok: false; error: string };

export async function enviarMail(m: Mail): Promise<Resultado> {
  if (!env.resendKey) {
    console.log(`\n[mail simulado] De: ${m.de ?? env.mailFrom}\nPara: ${m.para}\nAsunto: ${m.asunto}\n${m.texto}\n`);
    return { ok: true, id: "simulado" };
  }
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: m.de ?? env.mailFrom,
        to: [m.para],
        subject: m.asunto,
        text: m.texto,
        html: m.html,
        reply_to: m.responderA ?? env.mailReplyTo,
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

// Mail con aspecto de mail escrito por una persona: texto simple, el link dentro
// del texto y una línea chica de baja al final. Sin botones ni cajas de color,
// que es lo que hace que Gmail lo mande a Promociones.
export function htmlDelMail(texto: string, link: string, linkBaja: string): string {
  const parrafos = texto
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(esc(link), `<a href="${esc(link)}">${esc(link)}</a>`).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
  return `<!doctype html><html><body>
${parrafos}
<p style="font-size:12px;color:#777">Si no querés recibir más mails nuestros, <a href="${esc(linkBaja)}" style="color:#777">avisanos acá</a>.</p>
</body></html>`;
}
