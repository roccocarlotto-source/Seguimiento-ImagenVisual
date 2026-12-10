import { Prisma, type Destino, type Cliente, type Config } from "@prisma/client";
import { db } from "./db";
import { leerConfig } from "./config";
import { completar } from "./plantilla";
import { normalizarTelefono } from "./telefono";
import { tokenAleatorio } from "./tokens";
import { enviarMail, htmlDelMail } from "./mail";
import { env } from "./env";

const DIA = 24 * 60 * 60 * 1000;

export class ErrorDeUso extends Error {}

export type DatosCliente = {
  nombre: string;
  apellido: string;
  telefono?: string | null;
  email?: string | null;
  aceptaWhatsapp: boolean;
};

export function validarCliente(d: DatosCliente): string[] {
  const errores: string[] = [];
  if (!d.nombre.trim()) errores.push("Falta el nombre.");
  if (!d.apellido.trim()) errores.push("Falta el apellido.");
  if (!d.telefono?.trim() && !d.email?.trim()) errores.push("Cargá al menos un teléfono o un mail.");
  if (d.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) errores.push("El mail no parece válido.");
  if (d.telefono?.trim() && d.aceptaWhatsapp && !normalizarTelefono(d.telefono))
    errores.push("Ese teléfono no sirve para WhatsApp (tiene que ser un celular, por ejemplo 099 123 456).");
  return errores;
}

export async function crearCliente(d: DatosCliente) {
  const errores = validarCliente(d);
  if (errores.length) throw new ErrorDeUso(errores.join(" "));
  return db.cliente.create({
    data: {
      nombre: d.nombre.trim(),
      apellido: d.apellido.trim(),
      telefono: d.telefono?.trim() || null,
      email: d.email?.trim().toLowerCase() || null,
      aceptaWhatsapp: d.aceptaWhatsapp,
      tokenBaja: tokenAleatorio(),
    },
  });
}

// ---- Por qué un canal no está disponible para un cliente (null = disponible) ----

export function motivoSinMail(c: Pick<Cliente, "email" | "bajaEmailEn">): string | null {
  if (!c.email) return "El cliente no tiene mail cargado.";
  if (c.bajaEmailEn) return "El cliente pidió no recibir más mails.";
  return null;
}

export function motivoSinWhatsapp(c: Pick<Cliente, "telefono" | "aceptaWhatsapp" | "bajaWhatsappEn">): string | null {
  if (!c.aceptaWhatsapp) return "El cliente no aceptó que le escribamos por WhatsApp.";
  if (!normalizarTelefono(c.telefono)) return "El cliente no tiene un celular válido.";
  if (c.bajaWhatsappEn) return "El cliente pidió no recibir más mensajes.";
  return null;
}

type Tx = Prisma.TransactionClient;

// El link que va en el mensaje: el de Google, o uno único de la página propia.
async function crearLink(tx: Tx, clienteId: string, destino: Destino, config: Config, ahora: Date): Promise<string> {
  if (destino === "GOOGLE") {
    if (!config.linkGoogle.trim()) throw new ErrorDeUso("Falta el link de reseñas de Google. Cargalo en Configuración.");
    return config.linkGoogle.trim();
  }
  const t = await tx.tokenResena.create({
    data: { token: tokenAleatorio(), clienteId, venceEn: new Date(ahora.getTime() + config.diasVenceToken * DIA) },
  });
  return `${env.appUrl}/r/${t.token}`;
}

export type Resultado = { ok: true; mensaje: string } | { ok: false; error: string };

// Manda un envío de mail que ya está en estado ENVIANDO y lo deja ENVIADO o FALLIDO.
async function mandarMail(envioId: string): Promise<Resultado> {
  const e = await db.envio.findUniqueOrThrow({ where: { id: envioId }, include: { cliente: true } });
  const sinMail = motivoSinMail(e.cliente);
  if (sinMail) {
    await db.envio.update({ where: { id: envioId }, data: { estado: "CANCELADO", error: sinMail } });
    return { ok: false, error: sinMail };
  }
  const linkBaja = `${env.appUrl}/baja/${e.cliente.tokenBaja}`;
  const res = await enviarMail({
    para: e.cliente.email!,
    asunto: e.asunto ?? "",
    texto: `${e.mensaje}\n\nSi no querés recibir más mails nuestros, avisanos acá: ${linkBaja}`,
    html: htmlDelMail(e.mensaje, e.link, linkBaja),
  });
  if (res.ok) {
    await db.envio.update({ where: { id: envioId }, data: { estado: "ENVIADO", enviadoEn: new Date(), idExterno: res.id, error: null } });
    return { ok: true, mensaje: `Mail enviado a ${e.cliente.email}.` };
  }
  await db.envio.update({ where: { id: envioId }, data: { estado: "FALLIDO", error: res.error.slice(0, 500) } });
  return { ok: false, error: `El mail no se pudo enviar: ${res.error}` };
}

// Botón "Enviar por mail": arma el mensaje y lo manda en el momento.
export async function enviarMailAhora(clienteId: string, destino: Destino, ahora = new Date()): Promise<Resultado> {
  const config = await leerConfig();
  const c = await db.cliente.findUniqueOrThrow({ where: { id: clienteId } });
  const motivo = motivoSinMail(c);
  if (motivo) return { ok: false, error: motivo };
  try {
    const envio = await db.$transaction(async (tx) => {
      const link = await crearLink(tx, clienteId, destino, config, ahora);
      const vars = { nombre: c.nombre, apellido: c.apellido, link, empresa: config.empresa };
      return tx.envio.create({
        data: {
          clienteId, canal: "EMAIL", destino, estado: "ENVIANDO", link,
          asunto: completar(config.asuntoEmail, vars),
          mensaje: completar(config.plantillaEmail, vars),
          programadoPara: ahora,
        },
      });
    });
    return mandarMail(envio.id);
  } catch (e) {
    if (e instanceof ErrorDeUso) return { ok: false, error: e.message };
    throw e;
  }
}

export function linkWhatsapp(telefono: string, mensaje: string): string {
  return `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`;
}

// Botón "Enviar por WhatsApp": arma el mensaje, lo anota como enviado y
// devuelve el link de wa.me que abre el chat con el texto escrito.
export async function enviarWhatsapp(clienteId: string, destino: Destino, ahora = new Date()): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const config = await leerConfig();
  const c = await db.cliente.findUniqueOrThrow({ where: { id: clienteId } });
  const motivo = motivoSinWhatsapp(c);
  if (motivo) return { ok: false, error: motivo };
  try {
    const envio = await db.$transaction(async (tx) => {
      const link = await crearLink(tx, clienteId, destino, config, ahora);
      const vars = { nombre: c.nombre, apellido: c.apellido, link, empresa: config.empresa };
      return tx.envio.create({
        data: {
          clienteId, canal: "WHATSAPP", destino, estado: "ENVIADO", link,
          mensaje: completar(config.plantillaWhatsapp, vars),
          programadoPara: ahora, enviadoEn: ahora,
        },
      });
    });
    return { ok: true, url: linkWhatsapp(normalizarTelefono(c.telefono)!, envio.mensaje) };
  } catch (e) {
    if (e instanceof ErrorDeUso) return { ok: false, error: e.message };
    throw e;
  }
}

// Reintenta un mail que falló. Seguro ante dos clics seguidos: solo uno lo "toma".
export async function reintentar(envioId: string): Promise<Resultado> {
  const tomado = await db.envio.updateMany({
    where: { id: envioId, canal: "EMAIL", estado: "FALLIDO" },
    data: { estado: "ENVIANDO", error: null },
  });
  if (tomado.count !== 1) return { ok: false, error: "Ese mail ya no está pendiente de reintento." };
  return mandarMail(envioId);
}

export async function darDeBaja(clienteId: string, canal: "EMAIL" | "WHATSAPP") {
  await db.$transaction([
    db.cliente.update({
      where: { id: clienteId },
      data: canal === "EMAIL" ? { bajaEmailEn: new Date() } : { bajaWhatsappEn: new Date() },
    }),
    db.envio.updateMany({
      where: { clienteId, canal, estado: { in: ["PROGRAMADO", "PENDIENTE_CLIC", "FALLIDO"] } },
      data: { estado: "CANCELADO", error: "Baja del cliente." },
    }),
  ]);
}

export async function bajaPorToken(tokenBaja: string): Promise<boolean> {
  const c = await db.cliente.findUnique({ where: { tokenBaja } });
  if (!c) return false;
  if (!c.bajaEmailEn) await darDeBaja(c.id, "EMAIL");
  return true;
}
