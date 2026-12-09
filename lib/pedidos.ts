import { Prisma, type Destino } from "@prisma/client";
import { db } from "./db";
import { leerConfig } from "./config";
import { completar } from "./plantilla";
import { normalizarTelefono } from "./telefono";
import { tokenAleatorio } from "./tokens";
import { dentroDeHorario } from "./horario";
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

export type OpcionesPedido = {
  destino: Destino;
  porEmail: boolean;
  porWhatsapp: boolean;
  // true: el mail sale ya (dentro del horario). false: usa los días de demora de la configuración.
  mailAhora: boolean;
};

export type ResumenPedido = { creados: string[]; omitidos: string[] };

// Arma el pedido de reseña de un cliente: un mail programado y/o un WhatsApp
// listo para mandar con un clic. Los dos llevan el mismo link.
export async function pedirResena(clienteId: string, o: OpcionesPedido, ahora = new Date()): Promise<ResumenPedido> {
  const config = await leerConfig();
  const cliente = await db.cliente.findUniqueOrThrow({ where: { id: clienteId } });
  const creados: string[] = [];
  const omitidos: string[] = [];

  const quiereEmail = o.porEmail && !!cliente.email && !cliente.bajaEmailEn;
  if (o.porEmail && !cliente.email) omitidos.push("Mail: el cliente no tiene mail.");
  if (o.porEmail && cliente.email && cliente.bajaEmailEn) omitidos.push("Mail: el cliente pidió no recibir más mails.");

  const tel = normalizarTelefono(cliente.telefono);
  const quiereWa = o.porWhatsapp && cliente.aceptaWhatsapp && !!tel && !cliente.bajaWhatsappEn;
  if (o.porWhatsapp && !cliente.aceptaWhatsapp) omitidos.push("WhatsApp: el cliente no aceptó que le escribamos por WhatsApp.");
  else if (o.porWhatsapp && !tel) omitidos.push("WhatsApp: el teléfono no es un celular válido.");
  else if (o.porWhatsapp && cliente.bajaWhatsappEn) omitidos.push("WhatsApp: el cliente pidió no recibir más mensajes.");

  if (!quiereEmail && !quiereWa) return { creados, omitidos };

  if (o.destino === "GOOGLE" && !config.linkGoogle.trim())
    throw new ErrorDeUso("Falta el link de reseñas de Google. Cargalo en Configuración.");

  await db.$transaction(async (tx) => {
    let link = config.linkGoogle.trim();
    if (o.destino === "WEB") {
      const t = await tx.tokenResena.create({
        data: { token: tokenAleatorio(), clienteId, venceEn: new Date(ahora.getTime() + config.diasVenceToken * DIA) },
      });
      link = `${env.appUrl}/r/${t.token}`;
    }
    const vars = { nombre: cliente.nombre, apellido: cliente.apellido, link, empresa: config.empresa };

    if (quiereEmail) {
      const cuando = o.mailAhora ? ahora : new Date(ahora.getTime() + config.diasDemora * DIA);
      await tx.envio.create({
        data: {
          clienteId,
          canal: "EMAIL",
          destino: o.destino,
          estado: "PROGRAMADO",
          link,
          asunto: completar(config.asuntoEmail, vars),
          mensaje: completar(config.plantillaEmail, vars),
          programadoPara: cuando,
        },
      });
      creados.push(o.mailAhora || config.diasDemora === 0 ? "Mail listo para salir." : `Mail programado en ${config.diasDemora} día(s).`);
    }
    if (quiereWa) {
      await tx.envio.create({
        data: {
          clienteId,
          canal: "WHATSAPP",
          destino: o.destino,
          estado: "PENDIENTE_CLIC",
          link,
          mensaje: completar(config.plantillaWhatsapp, vars),
          programadoPara: ahora,
        },
      });
      creados.push("WhatsApp listo para mandar con un clic.");
    }
  });
  return { creados, omitidos };
}

export function linkWhatsapp(telefono: string, mensaje: string): string {
  return `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`;
}

// Marca el WhatsApp como enviado y devuelve el link de wa.me para abrirlo.
// Si ya estaba enviado, igual devuelve el link (para volver a abrirlo).
export async function abrirWhatsapp(envioId: string): Promise<string | null> {
  const e = await db.envio.findUnique({ where: { id: envioId }, include: { cliente: true } });
  if (!e || e.canal !== "WHATSAPP" || e.estado === "CANCELADO") return null;
  const tel = normalizarTelefono(e.cliente.telefono);
  if (!tel) return null;
  await db.envio.updateMany({
    where: { id: envioId, estado: "PENDIENTE_CLIC" },
    data: { estado: "ENVIADO", enviadoEn: new Date() },
  });
  return linkWhatsapp(tel, e.mensaje);
}

export type ResultadoProceso = { enviados: number; fallidos: number; cancelados: number; fueraDeHorario: boolean };

// Manda los mails programados que ya vencieron. Seguro de correr dos veces a la
// vez: cada envío se "toma" con una actualización condicional antes de mandarlo.
export async function procesarMails(ahora = new Date(), limite = 50): Promise<ResultadoProceso> {
  const r: ResultadoProceso = { enviados: 0, fallidos: 0, cancelados: 0, fueraDeHorario: false };
  const config = await leerConfig();
  if (!dentroDeHorario(ahora, config.horaDesde, config.horaHasta)) return { ...r, fueraDeHorario: true };

  const vencidos = await db.envio.findMany({
    where: { canal: "EMAIL", estado: "PROGRAMADO", programadoPara: { lte: ahora } },
    orderBy: { programadoPara: "asc" },
    take: limite,
    select: { id: true },
  });

  for (const { id } of vencidos) {
    const tomado = await db.envio.updateMany({ where: { id, estado: "PROGRAMADO" }, data: { estado: "ENVIANDO" } });
    if (tomado.count !== 1) continue; // otro proceso lo tomó

    const e = await db.envio.findUniqueOrThrow({ where: { id }, include: { cliente: true } });
    if (!e.cliente.email || e.cliente.bajaEmailEn) {
      await db.envio.update({ where: { id }, data: { estado: "CANCELADO", error: "El cliente se dio de baja o no tiene mail." } });
      r.cancelados++;
      continue;
    }
    const linkBaja = `${env.appUrl}/baja/${e.cliente.tokenBaja}`;
    const res = await enviarMail({
      para: e.cliente.email,
      asunto: e.asunto ?? config.empresa,
      texto: `${e.mensaje}\n\n—\nSi no querés recibir más mails: ${linkBaja}`,
      html: htmlDelMail(e.mensaje, e.link, linkBaja, config.empresa),
      linkBajaUnClic: `${env.appUrl}/api/baja/${e.cliente.tokenBaja}`,
    });
    if (res.ok) {
      await db.envio.update({ where: { id }, data: { estado: "ENVIADO", enviadoEn: new Date(), idExterno: res.id, error: null } });
      r.enviados++;
    } else {
      await db.envio.update({ where: { id }, data: { estado: "FALLIDO", error: res.error.slice(0, 500) } });
      r.fallidos++;
    }
  }
  return r;
}

export async function reintentar(envioId: string) {
  await db.envio.updateMany({
    where: { id: envioId, canal: "EMAIL", estado: "FALLIDO" },
    data: { estado: "PROGRAMADO", programadoPara: new Date(), error: null },
  });
}

export async function cancelarEnvio(envioId: string) {
  await db.envio.updateMany({
    where: { id: envioId, estado: { in: ["PROGRAMADO", "PENDIENTE_CLIC", "FALLIDO"] } },
    data: { estado: "CANCELADO" },
  });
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

export const esErrorUnico = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
