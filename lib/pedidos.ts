import { Prisma, type Destino, type Cliente, type Config } from "@prisma/client";
import { db } from "./db";
import { leerConfig } from "./config";
import { completar } from "./plantilla";
import { normalizarTelefono } from "./telefono";
import { tokenAleatorio } from "./tokens";
import { enviarMail, htmlDelMail, remitente } from "./mail";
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

// ---- Clientes que comparten mail o celular ----

// Clave para comparar teléfonos: el celular normalizado, o solo los dígitos si es otro tipo de número.
export function claveTelefono(t: string | null | undefined): string | null {
  if (!t?.trim()) return null;
  return normalizarTelefono(t) ?? (t.replace(/\D/g, "") || null);
}

export type Coincidencia = {
  id: string; nombre: string; apellido: string; porMail: boolean; porCelular: boolean;
  // Quién lo cargó (para que un usuario sepa de quién es un cliente que no puede abrir).
  duenoId: string | null; duenoNombre: string | null;
};

// Otros clientes con el mismo mail o el mismo celular (sin contar a `excluirId`).
export async function clientesConMismoContacto(d: { email?: string | null; telefono?: string | null }, excluirId?: string): Promise<Coincidencia[]> {
  const email = d.email?.trim().toLowerCase() || null;
  const tel = claveTelefono(d.telefono);
  if (!email && !tel) return [];
  const candidatos = await db.cliente.findMany({
    where: { id: excluirId ? { not: excluirId } : undefined, OR: [...(email ? [{ email }] : []), ...(tel ? [{ telefono: { not: null } }] : [])] },
    select: { id: true, nombre: true, apellido: true, email: true, telefono: true, creadoPorId: true, creadoPor: { select: { nombre: true } } },
    orderBy: { creadoEn: "asc" },
  });
  return candidatos
    .map((c) => ({
      id: c.id, nombre: c.nombre, apellido: c.apellido,
      porMail: !!email && c.email === email, porCelular: !!tel && claveTelefono(c.telefono) === tel,
      duenoId: c.creadoPorId, duenoNombre: c.creadoPor?.nombre ?? null,
    }))
    .filter((c) => c.porMail || c.porCelular);
}

export class ErrorDuplicado extends Error {
  constructor(public coincidencias: Coincidencia[]) {
    super("Ya hay un cliente con ese mail o celular.");
  }
}

// `forzar`: cargarlo igual aunque haya otro cliente con el mismo mail o celular.
export async function crearCliente(d: DatosCliente, { forzar = false, creadoPorId = null as string | null } = {}) {
  const errores = validarCliente(d);
  if (errores.length) throw new ErrorDeUso(errores.join(" "));
  if (!forzar) {
    const iguales = await clientesConMismoContacto(d);
    if (iguales.length) throw new ErrorDuplicado(iguales);
  }
  return db.cliente.create({
    data: {
      nombre: d.nombre.trim(),
      apellido: d.apellido.trim(),
      telefono: d.telefono?.trim() || null,
      email: d.email?.trim().toLowerCase() || null,
      aceptaWhatsapp: d.aceptaWhatsapp,
      tokenBaja: tokenAleatorio(),
      creadoPorId,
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

// ---- Pedidos anteriores por un canal (para avisar antes de repetir) ----

const ESTADOS_MANDADOS = ["ENVIADO", "ENVIANDO", "PENDIENTE_CLIC"] as const;

export type Previo = {
  id: string;
  fecha: Date;
  destino: Destino;
  porUsuario: string | null;
  // Si fue a otro cliente con el mismo mail o celular: quién es y quién lo cargó.
  otroCliente: { id: string; nombre: string; duenoId: string | null; duenoNombre: string | null } | null;
};

// Pedidos ya mandados por `canal` a este cliente, o a otros clientes con el mismo
// mail (si es mail) o el mismo celular (si es WhatsApp). Del más nuevo al más viejo.
export async function pedidosPrevios(clienteId: string, canal: "EMAIL" | "WHATSAPP"): Promise<Previo[]> {
  const c = await db.cliente.findUniqueOrThrow({ where: { id: clienteId }, select: { email: true, telefono: true } });
  const otros = (await clientesConMismoContacto(canal === "EMAIL" ? { email: c.email } : { telefono: c.telefono }, clienteId)).map((o) => o.id);
  const envios = await db.envio.findMany({
    where: { canal, estado: { in: [...ESTADOS_MANDADOS] }, clienteId: { in: [clienteId, ...otros] } },
    include: { usuario: { select: { nombre: true } }, cliente: { select: { id: true, nombre: true, apellido: true, creadoPorId: true, creadoPor: { select: { nombre: true } } } } },
    orderBy: { creadoEn: "desc" },
  });
  return envios.map((e) => ({
    id: e.id,
    fecha: e.enviadoEn ?? e.creadoEn,
    destino: e.destino,
    porUsuario: e.usuario?.nombre ?? null,
    otroCliente: e.clienteId === clienteId ? null : {
      id: e.cliente.id, nombre: `${e.cliente.nombre} ${e.cliente.apellido}`,
      duenoId: e.cliente.creadoPorId, duenoNombre: e.cliente.creadoPor?.nombre ?? null,
    },
  }));
}

export type OpcionesEnvio = {
  usuarioId?: string | null;
  // Cuántos pedidos previos por este canal se le mostraron a quien apretó el botón.
  // Si ahora hay más, alguien mandó mientras tanto: se frena para que lo vea.
  conocidos?: number;
};

// Para {remitente}: el nombre de quien manda; si no hay usuario, el de la empresa.
async function nombreRemitente(usuarioId: string | null | undefined, empresa: string): Promise<string> {
  if (!usuarioId) return empresa;
  return (await db.usuario.findUnique({ where: { id: usuarioId }, select: { nombre: true } }))?.nombre ?? empresa;
}

async function chequearConcurrencia(clienteId: string, canal: "EMAIL" | "WHATSAPP", conocidos?: number): Promise<string | null> {
  if (conocidos === undefined) return null;
  const previos = await pedidosPrevios(clienteId, canal);
  if (previos.length <= conocidos) return null;
  const p = previos[0];
  const quien = p.porUsuario ?? "otra persona";
  const nombreCanal = canal === "EMAIL" ? "mail" : "WhatsApp";
  return `No se mandó: mientras tenías la ficha abierta, ${quien} ya le pidió la reseña por ${nombreCanal}${p.otroCliente ? ` (a otro cliente con el mismo ${canal === "EMAIL" ? "mail" : "celular"})` : ""}. Revisá el aviso y, si igual querés mandarlo, volvé a apretar el botón.`;
}

// Manda un envío de mail que ya está en estado ENVIANDO y lo deja ENVIADO o FALLIDO.
async function mandarMail(envioId: string): Promise<Resultado> {
  const e = await db.envio.findUniqueOrThrow({ where: { id: envioId }, include: { cliente: true, usuario: true } });
  const sinMail = motivoSinMail(e.cliente);
  if (sinMail) {
    await db.envio.update({ where: { id: envioId }, data: { estado: "CANCELADO", error: sinMail } });
    return { ok: false, error: sinMail };
  }
  const linkBaja = `${env.appUrl}/baja/${e.cliente.tokenBaja}`;
  const { empresa } = await leerConfig();
  const res = await enviarMail({
    ...remitente(e.usuario, empresa),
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
export async function enviarMailAhora(clienteId: string, destino: Destino, op: OpcionesEnvio = {}, ahora = new Date()): Promise<Resultado> {
  const config = await leerConfig();
  const c = await db.cliente.findUniqueOrThrow({ where: { id: clienteId } });
  const motivo = motivoSinMail(c);
  if (motivo) return { ok: false, error: motivo };
  const choque = await chequearConcurrencia(clienteId, "EMAIL", op.conocidos);
  if (choque) return { ok: false, error: choque };
  const firma = await nombreRemitente(op.usuarioId, config.empresa);
  try {
    const envio = await db.$transaction(async (tx) => {
      const link = await crearLink(tx, clienteId, destino, config, ahora);
      const vars = { nombre: c.nombre, apellido: c.apellido, link, empresa: config.empresa, remitente: firma };
      return tx.envio.create({
        data: {
          clienteId, canal: "EMAIL", destino, estado: "ENVIANDO", link, usuarioId: op.usuarioId ?? null,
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
export async function enviarWhatsapp(clienteId: string, destino: Destino, op: OpcionesEnvio = {}, ahora = new Date()): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const config = await leerConfig();
  const c = await db.cliente.findUniqueOrThrow({ where: { id: clienteId } });
  const motivo = motivoSinWhatsapp(c);
  if (motivo) return { ok: false, error: motivo };
  const choque = await chequearConcurrencia(clienteId, "WHATSAPP", op.conocidos);
  if (choque) return { ok: false, error: choque };
  const firma = await nombreRemitente(op.usuarioId, config.empresa);
  try {
    const envio = await db.$transaction(async (tx) => {
      const link = await crearLink(tx, clienteId, destino, config, ahora);
      const vars = { nombre: c.nombre, apellido: c.apellido, link, empresa: config.empresa, remitente: firma };
      return tx.envio.create({
        data: {
          clienteId, canal: "WHATSAPP", destino, estado: "ENVIADO", link, usuarioId: op.usuarioId ?? null,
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
export async function reintentar(envioId: string, usuarioId?: string | null): Promise<Resultado> {
  const tomado = await db.envio.updateMany({
    where: { id: envioId, canal: "EMAIL", estado: "FALLIDO" },
    data: { estado: "ENVIANDO", error: null, ...(usuarioId ? { usuarioId } : {}) },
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
