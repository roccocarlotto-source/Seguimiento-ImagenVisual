import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import * as mail from "@/lib/mail";
import { crearCliente, darDeBaja, pedirResena, procesarMails, abrirWhatsapp, bajaPorToken } from "@/lib/pedidos";
import { guardarResena, estadoDelToken } from "@/lib/resenas";

const EN_HORARIO = new Date("2026-12-08T15:00:00Z"); // 12:00 en Montevideo
const FUERA = new Date("2026-12-09T02:00:00Z"); // 23:00

beforeEach(async () => {
  vi.restoreAllMocks();
  await db.$executeRawUnsafe(`TRUNCATE "Resena","TokenResena","Envio","Cliente","Config" CASCADE`);
  await db.config.create({ data: { id: 1, linkGoogle: "https://g.page/r/prueba/review" } });
});

const ana = () => crearCliente({ nombre: "Ana", apellido: "Pérez", telefono: "099 123 456", email: "ana@ejemplo.com", aceptaWhatsapp: true });

describe("pedido de reseña", () => {
  it("arma el mail y el WhatsApp con el link de Google y el nombre", async () => {
    const c = await ana();
    const r = await pedirResena(c.id, { destino: "GOOGLE", porEmail: true, porWhatsapp: true, mailAhora: true }, EN_HORARIO);
    expect(r.creados).toHaveLength(2);
    const envios = await db.envio.findMany({ where: { clienteId: c.id } });
    const wa = envios.find((e) => e.canal === "WHATSAPP")!;
    expect(wa.estado).toBe("PENDIENTE_CLIC");
    expect(wa.mensaje).toContain("Hola Ana");
    expect(wa.mensaje).toContain("https://g.page/r/prueba/review");
    expect(envios.find((e) => e.canal === "EMAIL")!.estado).toBe("PROGRAMADO");
  });

  it("con la página propia crea un link único y lo usa en los dos canales", async () => {
    const c = await ana();
    await pedirResena(c.id, { destino: "WEB", porEmail: true, porWhatsapp: true, mailAhora: true }, EN_HORARIO);
    const envios = await db.envio.findMany({ where: { clienteId: c.id } });
    expect(new Set(envios.map((e) => e.link)).size).toBe(1);
    expect(envios[0].link).toMatch(/\/r\/[\w-]{32}$/);
  });

  it("no manda WhatsApp si el cliente no lo aceptó", async () => {
    const c = await crearCliente({ nombre: "Bea", apellido: "Gómez", telefono: "099 111 222", email: "b@x.com", aceptaWhatsapp: false });
    const r = await pedirResena(c.id, { destino: "GOOGLE", porEmail: true, porWhatsapp: true, mailAhora: true }, EN_HORARIO);
    expect(r.omitidos[0]).toMatch(/no aceptó/);
    expect(await db.envio.count({ where: { canal: "WHATSAPP" } })).toBe(0);
  });

  it("pide el link de Google si falta", async () => {
    await db.config.update({ where: { id: 1 }, data: { linkGoogle: "" } });
    const c = await ana();
    await expect(pedirResena(c.id, { destino: "GOOGLE", porEmail: true, porWhatsapp: false, mailAhora: true })).rejects.toThrow(/link de reseñas de Google/);
  });

  it("abrir el WhatsApp lo marca enviado y devuelve el link de wa.me", async () => {
    const c = await ana();
    await pedirResena(c.id, { destino: "GOOGLE", porEmail: false, porWhatsapp: true, mailAhora: true });
    const e = await db.envio.findFirstOrThrow();
    const link = await abrirWhatsapp(e.id);
    expect(link).toMatch(/^https:\/\/wa\.me\/59899123456\?text=Hola%20Ana/);
    expect((await db.envio.findUniqueOrThrow({ where: { id: e.id } })).estado).toBe("ENVIADO");
  });
});

describe("envío de mails", () => {
  it("manda una sola vez aunque el proceso corra dos veces a la vez", async () => {
    const espia = vi.spyOn(mail, "enviarMail");
    const c = await ana();
    await pedirResena(c.id, { destino: "GOOGLE", porEmail: true, porWhatsapp: false, mailAhora: true }, EN_HORARIO);
    const [a, b] = await Promise.all([procesarMails(EN_HORARIO), procesarMails(EN_HORARIO)]);
    expect(a.enviados + b.enviados).toBe(1);
    expect(espia).toHaveBeenCalledTimes(1);
    expect((await db.envio.findFirstOrThrow()).estado).toBe("ENVIADO");
  });

  it("espera fuera del horario y respeta la demora", async () => {
    await db.config.update({ where: { id: 1 }, data: { diasDemora: 3 } });
    const c = await ana();
    await pedirResena(c.id, { destino: "GOOGLE", porEmail: true, porWhatsapp: false, mailAhora: false }, EN_HORARIO);
    expect((await procesarMails(FUERA)).fueraDeHorario).toBe(true);
    expect((await procesarMails(new Date(EN_HORARIO.getTime() + 2 * 864e5))).enviados).toBe(0);
    expect((await procesarMails(new Date(EN_HORARIO.getTime() + 3 * 864e5))).enviados).toBe(1);
  });

  it("marca el error si Resend falla", async () => {
    vi.spyOn(mail, "enviarMail").mockResolvedValue({ ok: false, error: "dominio sin verificar" });
    const c = await ana();
    await pedirResena(c.id, { destino: "GOOGLE", porEmail: true, porWhatsapp: false, mailAhora: true }, EN_HORARIO);
    expect((await procesarMails(EN_HORARIO)).fallidos).toBe(1);
    expect((await db.envio.findFirstOrThrow()).error).toBe("dominio sin verificar");
  });
});

describe("bajas", () => {
  it("la baja por mail cancela lo programado y bloquea pedidos nuevos", async () => {
    const c = await ana();
    await pedirResena(c.id, { destino: "GOOGLE", porEmail: true, porWhatsapp: true, mailAhora: false }, EN_HORARIO);
    expect(await bajaPorToken(c.tokenBaja)).toBe(true);
    expect((await db.envio.findFirstOrThrow({ where: { canal: "EMAIL" } })).estado).toBe("CANCELADO");
    expect((await db.envio.findFirstOrThrow({ where: { canal: "WHATSAPP" } })).estado).toBe("PENDIENTE_CLIC");
    const r = await pedirResena(c.id, { destino: "GOOGLE", porEmail: true, porWhatsapp: false, mailAhora: true });
    expect(r.creados).toHaveLength(0);
    expect(await bajaPorToken("no-existe")).toBe(false);
  });

  it("la baja de WhatsApp cancela el pendiente", async () => {
    const c = await ana();
    await pedirResena(c.id, { destino: "GOOGLE", porEmail: false, porWhatsapp: true, mailAhora: true });
    await darDeBaja(c.id, "WHATSAPP");
    expect((await db.envio.findFirstOrThrow()).estado).toBe("CANCELADO");
  });
});

describe("reseñas en la página propia", () => {
  async function token() {
    const c = await ana();
    await pedirResena(c.id, { destino: "WEB", porEmail: true, porWhatsapp: false, mailAhora: true });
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
    const r = await db.resena.findFirstOrThrow();
    expect(r).toMatchObject({ nombreVisible: "Ana P.", estrellas: 4, comentario: "Muy bien", estado: "PENDIENTE" });
  });

  it("rechaza un link vencido", async () => {
    const t = await token();
    const despues = new Date(Date.now() + 31 * 864e5);
    expect(await estadoDelToken(t, despues)).toEqual({ valido: false, motivo: "vencido" });
    expect((await guardarResena(t, { anonimo: true, estrellas: 3 }, despues)).ok).toBe(false);
  });
});
