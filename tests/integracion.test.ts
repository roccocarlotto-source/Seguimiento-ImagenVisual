import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import * as mail from "@/lib/mail";
import { crearCliente, darDeBaja, enviarMailAhora, enviarWhatsapp, reintentar, bajaPorToken } from "@/lib/pedidos";
import { guardarResena, estadoDelToken } from "@/lib/resenas";

beforeEach(async () => {
  vi.restoreAllMocks();
  await db.$executeRawUnsafe(`TRUNCATE "Resena","TokenResena","Envio","Cliente","Config" CASCADE`);
  await db.config.create({ data: { id: 1, linkGoogle: "https://g.page/r/prueba/review" } });
});

const ana = () => crearCliente({ nombre: "Ana", apellido: "Pérez", telefono: "099 123 456", email: "ana@ejemplo.com", aceptaWhatsapp: true });

describe("enviar por mail (botón)", () => {
  it("manda el mail en el momento con el link de Google y el nombre", async () => {
    const espia = vi.spyOn(mail, "enviarMail");
    const c = await ana();
    const r = await enviarMailAhora(c.id, "GOOGLE");
    expect(r).toEqual({ ok: true, mensaje: "Mail enviado a ana@ejemplo.com." });
    expect(espia).toHaveBeenCalledTimes(1);
    const enviado = espia.mock.calls[0][0];
    expect(enviado.para).toBe("ana@ejemplo.com");
    expect(enviado.texto).toContain("Hola Ana");
    expect(enviado.texto).toContain("https://g.page/r/prueba/review");
    const e = await db.envio.findFirstOrThrow();
    expect(e).toMatchObject({ canal: "EMAIL", destino: "GOOGLE", estado: "ENVIADO" });
  });

  it("no manda nada solo: crear un cliente no genera envíos", async () => {
    await ana();
    expect(await db.envio.count()).toBe(0);
  });

  it("con la página propia usa un link único", async () => {
    const c = await ana();
    await enviarMailAhora(c.id, "WEB");
    expect((await db.envio.findFirstOrThrow()).link).toMatch(/\/r\/[\w-]{32}$/);
  });

  it("avisa si falta el link de Google y no crea nada", async () => {
    await db.config.update({ where: { id: 1 }, data: { linkGoogle: "" } });
    const c = await ana();
    const r = await enviarMailAhora(c.id, "GOOGLE");
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/link de reseñas de Google/);
    expect(await db.envio.count()).toBe(0);
  });

  it("no manda si no tiene mail o pidió la baja", async () => {
    const sin = await crearCliente({ nombre: "Bea", apellido: "G", telefono: "099 111 222", aceptaWhatsapp: true });
    expect(await enviarMailAhora(sin.id, "GOOGLE")).toEqual({ ok: false, error: "El cliente no tiene mail cargado." });
    const c = await ana();
    await bajaPorToken(c.tokenBaja);
    expect((await enviarMailAhora(c.id, "GOOGLE")).ok).toBe(false);
    expect(await db.envio.count()).toBe(0);
  });

  it("si Resend falla queda el error y se puede reintentar una sola vez a la vez", async () => {
    vi.spyOn(mail, "enviarMail").mockResolvedValueOnce({ ok: false, error: "dominio sin verificar" });
    const c = await ana();
    const r = await enviarMailAhora(c.id, "GOOGLE");
    expect(r.ok).toBe(false);
    const e = await db.envio.findFirstOrThrow();
    expect(e).toMatchObject({ estado: "FALLIDO", error: "dominio sin verificar" });
    const [a, b] = await Promise.all([reintentar(e.id), reintentar(e.id)]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect((await db.envio.findFirstOrThrow()).estado).toBe("ENVIADO");
  });
});

describe("enviar por WhatsApp (botón)", () => {
  it("lo anota como enviado y devuelve el link de wa.me con el mensaje", async () => {
    const c = await ana();
    const r = await enviarWhatsapp(c.id, "GOOGLE");
    expect(r.ok && r.url).toMatch(/^https:\/\/wa\.me\/59899123456\?text=Hola%20Ana/);
    expect(await db.envio.findFirstOrThrow()).toMatchObject({ canal: "WHATSAPP", estado: "ENVIADO" });
  });

  it("no lo arma si el cliente no aceptó WhatsApp o pidió la baja", async () => {
    const c = await crearCliente({ nombre: "Bea", apellido: "G", telefono: "099 111 222", email: "b@x.com", aceptaWhatsapp: false });
    expect((await enviarWhatsapp(c.id, "GOOGLE")).ok).toBe(false);
    const d = await ana();
    await darDeBaja(d.id, "WHATSAPP");
    expect((await enviarWhatsapp(d.id, "GOOGLE")).ok).toBe(false);
    expect(await db.envio.count()).toBe(0);
  });
});

describe("reseñas en la página propia", () => {
  async function token() {
    const c = await ana();
    await enviarWhatsapp(c.id, "WEB");
    return (await db.tokenResena.findFirstOrThrow()).token;
  }

  it("un link sirve para una sola reseña, aunque se envíe dos veces a la vez", async () => {
    const t = await token();
    const [a, b] = await Promise.all([guardarResena(t, { anonimo: false, estrellas: 5 }), guardarResena(t, { anonimo: false, estrellas: 5 })]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(await db.resena.count()).toBe(1);
    expect(await estadoDelToken(t)).toEqual({ valido: false, motivo: "usado" });
  });

  it("guarda anónima o con nombre e inicial, y queda por revisar", async () => {
    const t = await token();
    expect((await guardarResena(t, { anonimo: false, estrellas: 4, comentario: " Muy bien " })).ok).toBe(true);
    expect(await db.resena.findFirstOrThrow()).toMatchObject({ nombreVisible: "Ana P.", estrellas: 4, comentario: "Muy bien", estado: "PENDIENTE" });
  });

  it("rechaza un link vencido", async () => {
    const t = await token();
    const despues = new Date(Date.now() + 31 * 864e5);
    expect(await estadoDelToken(t, despues)).toEqual({ valido: false, motivo: "vencido" });
    expect((await guardarResena(t, { anonimo: true, estrellas: 3 }, despues)).ok).toBe(false);
  });
});
