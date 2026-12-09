"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Destino } from "@prisma/client";
import { db } from "@/lib/db";
import { COOKIE } from "@/lib/sesion";
import { leerConfig } from "@/lib/config";
import { variablesDesconocidas } from "@/lib/plantilla";
import {
  ErrorDeUso,
  cancelarEnvio,
  crearCliente,
  darDeBaja,
  pedirResena,
  procesarMails,
  reintentar,
  validarCliente,
  type ResumenPedido,
} from "@/lib/pedidos";

const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const volverCon = (ruta: string, tipo: "ok" | "error", msg: string): never =>
  redirect(`${ruta}${ruta.includes("?") ? "&" : "?"}${tipo}=${encodeURIComponent(msg)}`);

function opcionesDelPedido(f: FormData) {
  return {
    destino: (txt(f, "destino") === "WEB" ? "WEB" : "GOOGLE") as Destino,
    porEmail: f.get("porEmail") === "on",
    porWhatsapp: f.get("porWhatsapp") === "on",
    mailAhora: txt(f, "cuando") !== "demora",
  };
}

async function despuesDelPedido(r: ResumenPedido, mailAhora: boolean) {
  // Si el mail sale "ahora", no esperamos al envío programado.
  if (mailAhora && r.creados.some((c) => c.startsWith("Mail"))) {
    const p = await procesarMails();
    if (p.fueraDeHorario) r.creados.push("Está fuera del horario de envío: el mail sale apenas abra el horario.");
    if (p.fallidos) r.omitidos.push("El mail no se pudo enviar. Mirá el error en el historial.");
  }
  return [...r.creados, ...r.omitidos].join(" ");
}

export async function crearClienteAccion(f: FormData) {
  const acepta = txt(f, "aceptaWhatsapp");
  if (acepta !== "si" && acepta !== "no") volverCon("/panel/clientes/nuevo", "error", "Marcá si el cliente acepta WhatsApp (sí o no).");
  let id = "";
  let resumen = "Cliente cargado.";
  try {
    const c = await crearCliente({
      nombre: txt(f, "nombre"),
      apellido: txt(f, "apellido"),
      telefono: txt(f, "telefono"),
      email: txt(f, "email"),
      aceptaWhatsapp: acepta === "si",
    });
    id = c.id;
    if (f.get("pedir") === "on") {
      const o = opcionesDelPedido(f);
      resumen += " " + (await despuesDelPedido(await pedirResena(c.id, o), o.mailAhora));
    }
  } catch (e) {
    if (e instanceof ErrorDeUso) volverCon(id ? `/panel/clientes/${id}` : "/panel/clientes/nuevo", "error", e.message);
    throw e;
  }
  revalidatePath("/panel");
  volverCon(`/panel/clientes/${id}`, "ok", resumen.trim());
}

export async function editarClienteAccion(f: FormData) {
  const id = txt(f, "id");
  const datos = {
    nombre: txt(f, "nombre"),
    apellido: txt(f, "apellido"),
    telefono: txt(f, "telefono"),
    email: txt(f, "email"),
    aceptaWhatsapp: txt(f, "aceptaWhatsapp") === "si",
  };
  const errores = validarCliente(datos);
  if (errores.length) volverCon(`/panel/clientes/${id}`, "error", errores.join(" "));
  await db.cliente.update({
    where: { id },
    data: { ...datos, telefono: datos.telefono || null, email: datos.email.toLowerCase() || null },
  });
  volverCon(`/panel/clientes/${id}`, "ok", "Datos guardados.");
}

export async function pedirResenaAccion(f: FormData) {
  const id = txt(f, "id");
  const o = opcionesDelPedido(f);
  if (!o.porEmail && !o.porWhatsapp) volverCon(`/panel/clientes/${id}`, "error", "Elegí al menos un canal: mail o WhatsApp.");
  let msg = "";
  try {
    const r = await pedirResena(id, o);
    if (!r.creados.length) volverCon(`/panel/clientes/${id}`, "error", r.omitidos.join(" ") || "No se pudo armar el pedido.");
    msg = await despuesDelPedido(r, o.mailAhora);
  } catch (e) {
    if (e instanceof ErrorDeUso) volverCon(`/panel/clientes/${id}`, "error", e.message);
    throw e;
  }
  revalidatePath("/panel");
  volverCon(`/panel/clientes/${id}`, "ok", msg);
}

export async function bajaAccion(f: FormData) {
  const id = txt(f, "id");
  const canal = txt(f, "canal") === "WHATSAPP" ? "WHATSAPP" : "EMAIL";
  await darDeBaja(id, canal);
  volverCon(`/panel/clientes/${id}`, "ok", canal === "EMAIL" ? "No se le van a mandar más mails." : "No se le van a mandar más WhatsApp.");
}

export async function reactivarAccion(f: FormData) {
  const id = txt(f, "id");
  const canal = txt(f, "canal");
  await db.cliente.update({ where: { id }, data: canal === "WHATSAPP" ? { bajaWhatsappEn: null } : { bajaEmailEn: null } });
  volverCon(`/panel/clientes/${id}`, "ok", "Canal reactivado. Hacelo solo si el cliente lo pidió.");
}

export async function eliminarClienteAccion(f: FormData) {
  const id = txt(f, "id");
  if (f.get("confirmar") !== "on") volverCon(`/panel/clientes/${id}`, "error", "Marcá la casilla para confirmar que querés eliminarlo.");
  await db.cliente.delete({ where: { id } });
  revalidatePath("/panel");
  volverCon("/panel/clientes", "ok", "Cliente eliminado con su historial y sus reseñas.");
}

export async function cancelarEnvioAccion(f: FormData) {
  await cancelarEnvio(txt(f, "envio"));
  revalidatePath("/panel");
  volverCon(txt(f, "volver") || "/panel", "ok", "Envío cancelado.");
}

export async function reintentarAccion(f: FormData) {
  await reintentar(txt(f, "envio"));
  const p = await procesarMails();
  const volver = txt(f, "volver") || "/panel";
  if (p.fueraDeHorario) volverCon(volver, "ok", "Quedó programado: sale cuando abra el horario de envío.");
  volverCon(volver, p.fallidos ? "error" : "ok", p.fallidos ? "Volvió a fallar. Mirá el error." : "Mail enviado.");
}

export async function enviarPendientesAccion() {
  const p = await procesarMails();
  revalidatePath("/panel");
  if (p.fueraDeHorario) volverCon("/panel", "error", "Está fuera del horario de envío configurado.");
  volverCon("/panel", "ok", `Enviados: ${p.enviados}. Fallidos: ${p.fallidos}.`);
}

export async function moderarAccion(f: FormData) {
  const estado = txt(f, "estado");
  if (!["APROBADA", "RECHAZADA", "PENDIENTE"].includes(estado)) return;
  await db.resena.update({ where: { id: txt(f, "id") }, data: { estado: estado as "APROBADA" | "RECHAZADA" | "PENDIENTE" } });
  revalidatePath("/panel/resenas");
  redirect("/panel/resenas");
}

export async function guardarConfigAccion(f: FormData) {
  const n = (k: string, min: number, max: number, def: number) => {
    const v = Number(txt(f, k));
    return Number.isInteger(v) && v >= min && v <= max ? v : def;
  };
  const actual = await leerConfig();
  const datos = {
    empresa: txt(f, "empresa") || actual.empresa,
    linkGoogle: txt(f, "linkGoogle"),
    plantillaWhatsapp: String(f.get("plantillaWhatsapp") ?? "").trim(),
    asuntoEmail: txt(f, "asuntoEmail"),
    plantillaEmail: String(f.get("plantillaEmail") ?? "").trim(),
    diasDemora: n("diasDemora", 0, 60, actual.diasDemora),
    horaDesde: n("horaDesde", 0, 23, actual.horaDesde),
    horaHasta: n("horaHasta", 1, 24, actual.horaHasta),
    diasVenceToken: n("diasVenceToken", 1, 365, actual.diasVenceToken),
  };
  if (datos.linkGoogle && !/^https:\/\//.test(datos.linkGoogle)) volverCon("/panel/config", "error", "El link de Google tiene que empezar con https://");
  if (datos.horaDesde >= datos.horaHasta) volverCon("/panel/config", "error", "La hora de inicio tiene que ser antes que la de fin.");
  for (const [nombre, p] of [["WhatsApp", datos.plantillaWhatsapp], ["mail", datos.plantillaEmail]] as const) {
    if (!p.includes("{link}")) volverCon("/panel/config", "error", `La plantilla de ${nombre} tiene que incluir {link}.`);
    const raras = variablesDesconocidas(p);
    if (raras.length) volverCon("/panel/config", "error", `En la plantilla de ${nombre} hay variables que no existen: ${raras.map((r) => `{${r}}`).join(", ")}.`);
  }
  if (!datos.asuntoEmail) volverCon("/panel/config", "error", "Falta el asunto del mail.");
  await db.config.update({ where: { id: 1 }, data: datos });
  volverCon("/panel/config", "ok", "Configuración guardada.");
}

export async function salirAccion() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}
