import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import * as mail from "@/lib/mail";
import { ErrorDuplicado, crearCliente, darDeBaja, enviarMailAhora, enviarWhatsapp, pedidosPrevios, reintentar, bajaPorToken } from "@/lib/pedidos";
import { claveCoincide, comprobarLogin, crearUsuario, editarUsuario, filtroClientes, hashClave, puedeVer, quedariaSinAdmin } from "@/lib/usuarios";
import { remitente } from "@/lib/mail";
import { BLOQUEO_MS, VENTANA_MS, limpiarIntentos, minutosBloqueado, registrarFallo } from "@/lib/intentos";
import { guardarResena, estadoDelToken } from "@/lib/resenas";

beforeEach(async () => {
  vi.restoreAllMocks();
  await db.$executeRawUnsafe(`TRUNCATE "Resena","TokenResena","Envio","Cliente","Config","Usuario","IntentoLogin" CASCADE`);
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

  it("no lo arma si el cliente no tiene celular o pidió la baja", async () => {
    const c = await crearCliente({ nombre: "Bea", apellido: "G", email: "b@x.com", aceptaWhatsapp: true });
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

describe("clientes duplicados", () => {
  it("frena si ya hay otro con el mismo mail (sin importar mayúsculas) o el mismo celular escrito distinto", async () => {
    const a = await ana();
    await expect(crearCliente({ nombre: "Otra", apellido: "X", email: "ANA@ejemplo.com ", aceptaWhatsapp: false })).rejects.toBeInstanceOf(ErrorDuplicado);
    try {
      await crearCliente({ nombre: "Otra", apellido: "X", telefono: "+598 99 123 456", aceptaWhatsapp: true });
      expect.unreachable();
    } catch (e) {
      expect((e as ErrorDuplicado).coincidencias).toEqual([{ id: a.id, nombre: "Ana", apellido: "Pérez", porMail: false, porCelular: true, duenoId: null, duenoNombre: null }]);
    }
    expect(await db.cliente.count()).toBe(1);
  });
  it("deja cargarlo igual si se confirma, y no confunde datos distintos", async () => {
    await ana();
    await crearCliente({ nombre: "Ana", apellido: "Hija", email: "ana@ejemplo.com", aceptaWhatsapp: false }, { forzar: true });
    await crearCliente({ nombre: "Leo", apellido: "R", telefono: "099 999 888", email: "leo@x.com", aceptaWhatsapp: true });
    expect(await db.cliente.count()).toBe(3);
  });
});

describe("avisos antes de volver a mandar", () => {
  it("cuenta los pedidos previos del cliente y de otros con el mismo contacto, con quién los mandó", async () => {
    const rocco = await crearUsuario({ nombre: "Rocco", usuario: "rocco", email: "rocco@imagenvisual.com.uy", clave: "clave-larga-1", esAdmin: true });
    const a = await ana();
    const b = await crearCliente({ nombre: "Ana", apellido: "Dup", telefono: "99123456", email: "otra@x.com", aceptaWhatsapp: true }, { forzar: true });
    await enviarWhatsapp(a.id, "GOOGLE", { usuarioId: rocco.id });
    const previos = await pedidosPrevios(b.id, "WHATSAPP");
    expect(previos).toHaveLength(1);
    expect(previos[0]).toMatchObject({ porUsuario: "Rocco", otroCliente: { id: a.id, nombre: "Ana Pérez" } });
    expect(await pedidosPrevios(b.id, "EMAIL")).toEqual([]); // el mail es distinto
    expect((await db.envio.findFirstOrThrow()).usuarioId).toBe(rocco.id);
  });
  it("si alguien mandó mientras la ficha estaba abierta, no manda y explica quién fue", async () => {
    vi.spyOn(mail, "enviarMail").mockResolvedValue({ ok: true, id: "re_1" });
    const mari = await crearUsuario({ nombre: "Mariana", usuario: "mari", email: "mari@imagenvisual.com.uy", clave: "clave-larga-2", esAdmin: false });
    const a = await ana();
    // Las dos personas abren la ficha cuando no había nada (conocidos = 0).
    expect((await enviarMailAhora(a.id, "GOOGLE", { usuarioId: mari.id, conocidos: 0 })).ok).toBe(true);
    const r = await enviarMailAhora(a.id, "GOOGLE", { conocidos: 0 });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/Mariana ya le pidió la reseña por mail/);
    // Después de ver el aviso (conocidos = 1) y confirmar, sí se manda.
    expect((await enviarMailAhora(a.id, "GOOGLE", { conocidos: 1 })).ok).toBe(true);
    expect(await db.envio.count({ where: { estado: "ENVIADO" } })).toBe(2);
    // Lo mismo por WhatsApp.
    await enviarWhatsapp(a.id, "WEB", { conocidos: 0 });
    expect((await enviarWhatsapp(a.id, "WEB", { conocidos: 0 })).ok).toBe(false);
  });
});

describe("usuarios", () => {
  it("guarda la contraseña con hash y valida el login", async () => {
    const h = await hashClave("secreta-123");
    expect(h).not.toContain("secreta");
    expect(await claveCoincide("secreta-123", h)).toBe(true);
    expect(await claveCoincide("otra", h)).toBe(false);
    const u = await crearUsuario({ nombre: "Gabriel", usuario: " Gabriel ", email: "gabriel@imagenvisual.com.uy", clave: "secreta-123", esAdmin: true });
    expect(u.usuario).toBe("gabriel");
    expect((await comprobarLogin("GABRIEL", "secreta-123"))?.id).toBe(u.id);
    expect(await comprobarLogin("gabriel", "mal")).toBeNull();
    expect(await comprobarLogin("nadie", "secreta-123")).toBeNull();
    await db.usuario.update({ where: { id: u.id }, data: { activo: false } });
    expect(await comprobarLogin("gabriel", "secreta-123")).toBeNull(); // desactivado
  });
  it("rechaza usuarios repetidos, contraseñas cortas y quedarse sin administrador", async () => {
    const g = await crearUsuario({ nombre: "G", usuario: "gabriel", email: "gabriel@imagenvisual.com.uy", clave: "secreta-123", esAdmin: true });
    await expect(crearUsuario({ nombre: "G2", usuario: "GABRIEL", email: "g2@imagenvisual.com.uy", clave: "secreta-123", esAdmin: false })).rejects.toThrow(/Ya existe/);
    await expect(crearUsuario({ nombre: "X", usuario: "x y", email: "xy@imagenvisual.com.uy", clave: "secreta-123", esAdmin: false })).rejects.toThrow(/usuario/);
    await expect(crearUsuario({ nombre: "X", usuario: "xx1", email: "xx1@imagenvisual.com.uy", clave: "corta", esAdmin: false })).rejects.toThrow(/8/);
    expect(await quedariaSinAdmin(g.id)).toBe(true);
    await crearUsuario({ nombre: "R", usuario: "rocco", email: "rocco@imagenvisual.com.uy", clave: "secreta-456", esAdmin: true });
    expect(await quedariaSinAdmin(g.id)).toBe(false);
  });
});

describe("permisos y casillas de cada usuario", () => {
  beforeEach(() => { vi.stubEnv("MAIL_DOMINIO_ENVIO", "resenas.imagenvisual.com.uy"); });
  afterEach(() => { vi.unstubAllEnvs(); });
  it("un usuario común solo ve sus clientes; el admin ve todos", async () => {
    const admin = await crearUsuario({ nombre: "Gabriel", usuario: "gabriel", email: "gabriel@imagenvisual.com.uy", clave: "secreta-123", esAdmin: true });
    const mika = await crearUsuario({ nombre: "Mikaela", usuario: "mikaela", email: "mikaela@imagenvisual.com.uy", clave: "secreta-123", esAdmin: false });
    const hector = await crearUsuario({ nombre: "Hector", usuario: "hector", email: "hector@imagenvisual.com.uy", clave: "secreta-123", esAdmin: false });
    await crearCliente({ nombre: "A", apellido: "M", email: "a@x.com", aceptaWhatsapp: false }, { creadoPorId: mika.id });
    await crearCliente({ nombre: "B", apellido: "H", email: "b@x.com", aceptaWhatsapp: false }, { creadoPorId: hector.id });
    const ver = async (u: typeof admin) => (await db.cliente.findMany({ where: filtroClientes(u), orderBy: { nombre: "asc" } })).map((c) => c.nombre);
    expect(await ver(admin)).toEqual(["A", "B"]);
    expect(await ver(mika)).toEqual(["A"]);
    expect(await ver(hector)).toEqual(["B"]);
    expect(puedeVer(hector, mika.id)).toBe(false);
    expect(puedeVer(admin, mika.id)).toBe(true);
  });
  it("el duplicado de otro usuario dice de quién es", async () => {
    const mika = await crearUsuario({ nombre: "Mikaela", usuario: "mikaela", email: "mikaela@imagenvisual.com.uy", clave: "secreta-123", esAdmin: false });
    await crearCliente({ nombre: "Ana", apellido: "P", telefono: "099 123 456", aceptaWhatsapp: true }, { creadoPorId: mika.id });
    try {
      await crearCliente({ nombre: "Ana", apellido: "P", telefono: "099123456", aceptaWhatsapp: true });
      expect.unreachable();
    } catch (e) {
      expect((e as ErrorDuplicado).coincidencias[0]).toMatchObject({ duenoId: mika.id, duenoNombre: "Mikaela", porCelular: true });
    }
  });
  it("cada mail sale desde la casilla de quien lo manda, firmado con {remitente}", async () => {
    const envio = vi.spyOn(mail, "enviarMail").mockResolvedValue({ ok: true, id: "re_1" });
    await db.config.update({ where: { id: 1 }, data: { plantillaEmail: "Hola {nombre}: {link}\n\n{remitente}" } }).catch(async () => {
      await (await import("@/lib/config")).leerConfig();
      await db.config.update({ where: { id: 1 }, data: { plantillaEmail: "Hola {nombre}: {link}\n\n{remitente}" } });
    });
    const mika = await crearUsuario({ nombre: "Mikaela", usuario: "mikaela", email: "Mikaela@ImagenVisual.com.uy", clave: "secreta-123", esAdmin: false });
    const a = await ana();
    expect((await enviarMailAhora(a.id, "WEB", { usuarioId: mika.id })).ok).toBe(true);
    const m = envio.mock.calls[0][0];
    expect(m.de).toBe("IMAGEN VISUAL · Mikaela <mikaela@resenas.imagenvisual.com.uy>");
    expect(m.responderA).toBe("mikaela@imagenvisual.com.uy");
    expect(m.texto).toContain("\n\nMikaela");
  });
  it("siempre sale desde el subdominio de envío, con respuesta a la casilla del usuario", () => {
    // Aunque la casilla sea de Gmail, sale desde el subdominio y las respuestas van a su casilla.
    expect(remitente({ nombre: "Héctor Araújo", email: "Hector@Gmail.com", usuario: "hector" }, "Imagen Visual")).toEqual({ de: "IMAGEN VISUAL · Héctor Araújo <hector@resenas.imagenvisual.com.uy>", responderA: "hector@gmail.com" });
    expect(remitente(null, "Imagen Visual").de).toBe(process.env.MAIL_FROM ?? "Imagen Visual <info@imagenvisual.com.uy>");
  });
  it("no deja repetir el mail entre usuarios y permite corregirlo", async () => {
    const g = await crearUsuario({ nombre: "Gabriel", usuario: "gabriel", email: "gabriel@imagenvisual.com.uy", clave: "secreta-123", esAdmin: true });
    await expect(crearUsuario({ nombre: "Otro", usuario: "otro", email: "GABRIEL@imagenvisual.com.uy", clave: "secreta-123", esAdmin: false })).rejects.toThrow(/ya lo tiene Gabriel/);
    await editarUsuario(g.id, { nombre: "Gabriel C.", email: "gcarlotto@imagenvisual.com.uy" });
    expect((await comprobarLogin("gcarlotto@imagenvisual.com.uy", "secreta-123"))?.nombre).toBe("Gabriel C."); // entra con el mail
  });
});

describe("freno a quien prueba contraseñas", () => {
  it("bloquea un usuario 15 minutos después de 5 intentos fallidos", async () => {
    const t0 = new Date("2026-12-19T12:00:00Z");
    const u = ["u:mikaela"];
    for (let i = 0; i < 4; i++) await registrarFallo(u, t0);
    expect(await minutosBloqueado(u, t0)).toBe(0); // 4 fallos: todavía puede probar
    await registrarFallo(u, t0);
    expect(await minutosBloqueado(u, t0)).toBe(15);
    expect(await minutosBloqueado(u, new Date(t0.getTime() + BLOQUEO_MS + 1000))).toBe(0); // pasado el bloqueo
  });
  it("la IP aguanta más intentos (20) y los fallos viejos no cuentan", async () => {
    const t0 = new Date("2026-12-19T12:00:00Z");
    const ip = ["ip:1.2.3.4"];
    for (let i = 0; i < 19; i++) await registrarFallo(ip, t0);
    expect(await minutosBloqueado(ip, t0)).toBe(0);
    await registrarFallo(ip, t0);
    expect(await minutosBloqueado(ip, t0)).toBe(15);
    const u = ["u:hector"];
    for (let i = 0; i < 4; i++) await registrarFallo(u, t0);
    await registrarFallo(u, new Date(t0.getTime() + VENTANA_MS + 1000)); // pasó la ventana: empieza de nuevo
    expect(await minutosBloqueado(u, new Date(t0.getTime() + VENTANA_MS + 1000))).toBe(0);
  });
  it("al entrar bien se borra el contador del usuario", async () => {
    const t0 = new Date();
    for (let i = 0; i < 4; i++) await registrarFallo(["u:gabriel"], t0);
    await limpiarIntentos(["u:gabriel"]);
    await registrarFallo(["u:gabriel"], t0);
    expect(await minutosBloqueado(["u:gabriel"], t0)).toBe(0);
  });
});
