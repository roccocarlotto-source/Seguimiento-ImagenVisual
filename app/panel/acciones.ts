"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Destino } from "@prisma/client";
import { db } from "@/lib/db";
import { COOKIE } from "@/lib/sesion";
import { leerConfig } from "@/lib/config";
import { variablesDesconocidas } from "@/lib/plantilla";
import { ErrorDeUso, crearCliente, darDeBaja, enviarMailAhora, reintentar, validarCliente } from "@/lib/pedidos";

const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const volverCon = (ruta: string, tipo: "ok" | "error", msg: string): never =>
  redirect(`${ruta}${ruta.includes("?") ? "&" : "?"}${tipo}=${encodeURIComponent(msg)}`);
const destinoDe = (f: FormData): Destino => (txt(f, "destino") === "WEB" ? "WEB" : "GOOGLE");

export async function crearClienteAccion(f: FormData) {
  const acepta = txt(f, "aceptaWhatsapp");
  if (acepta !== "si" && acepta !== "no") volverCon("/panel/clientes/nuevo", "error", "Marcá si el cliente acepta WhatsApp (sí o no).");
  let id = "";
  try {
    const c = await crearCliente({
      nombre: txt(f, "nombre"),
      apellido: txt(f, "apellido"),
      telefono: txt(f, "telefono"),
      email: txt(f, "email"),
      aceptaWhatsapp: acepta === "si",
    });
    id = c.id;
  } catch (e) {
    if (e instanceof ErrorDeUso) volverCon("/panel/clientes/nuevo", "error", e.message);
    throw e;
  }
  revalidatePath("/panel");
  volverCon(`/panel/clientes/${id}`, "ok", "Cliente cargado. Ahora pedile la reseña con los botones de abajo.");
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

// Botón "Enviar por mail" de la ficha del cliente.
export async function enviarMailAccion(f: FormData) {
  const id = txt(f, "id");
  const r = await enviarMailAhora(id, destinoDe(f));
  revalidatePath("/panel");
  volverCon(`/panel/clientes/${id}`, r.ok ? "ok" : "error", r.ok ? r.mensaje : r.error);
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

export async function reintentarAccion(f: FormData) {
  const r = await reintentar(txt(f, "envio"));
  revalidatePath("/panel");
  volverCon(txt(f, "volver") || "/panel", r.ok ? "ok" : "error", r.ok ? r.mensaje : r.error);
}

export async function moderarAccion(f: FormData) {
  const estado = txt(f, "estado");
  if (!["APROBADA", "RECHAZADA", "PENDIENTE"].includes(estado)) return;
  await db.resena.update({ where: { id: txt(f, "id") }, data: { estado: estado as "APROBADA" | "RECHAZADA" | "PENDIENTE" } });
  revalidatePath("/panel/resenas");
  redirect("/panel/resenas");
}

export async function guardarConfigAccion(f: FormData) {
  const actual = await leerConfig();
  const venc = Number(txt(f, "diasVenceToken"));
  const datos = {
    empresa: txt(f, "empresa") || actual.empresa,
    linkGoogle: txt(f, "linkGoogle"),
    plantillaWhatsapp: String(f.get("plantillaWhatsapp") ?? "").trim(),
    asuntoEmail: txt(f, "asuntoEmail"),
    plantillaEmail: String(f.get("plantillaEmail") ?? "").trim(),
    diasVenceToken: Number.isInteger(venc) && venc >= 1 && venc <= 365 ? venc : actual.diasVenceToken,
  };
  if (datos.linkGoogle && !/^https:\/\//.test(datos.linkGoogle)) volverCon("/panel/config", "error", "El link de Google tiene que empezar con https://");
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
