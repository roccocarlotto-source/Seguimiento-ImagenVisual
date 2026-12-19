"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { conAviso } from "@/lib/aviso";
import type { Destino } from "@prisma/client";
import { db } from "@/lib/db";
import { COOKIE, crearSesion, opcionesCookie } from "@/lib/sesion";
import { leerConfig } from "@/lib/config";
import { variablesDesconocidas } from "@/lib/plantilla";
import { ErrorDeUso, ErrorDuplicado, crearCliente, darDeBaja, enviarMailAhora, reintentar, validarCliente, type Coincidencia } from "@/lib/pedidos";
import { ErrorUsuario, claveCoincide, crearUsuario, editarUsuario, filtroClientes, hashClave, puedeVer, quedariaSinAdmin, requerirAdmin, requerirUsuario, usuarioActual, validarNuevaClave } from "@/lib/usuarios";
import type { Usuario } from "@prisma/client";

// Un usuario común solo puede tocar los clientes que cargó él.
async function exigirCliente(yo: Usuario, id: string) {
  const c = await db.cliente.findFirst({ where: { id, ...filtroClientes(yo) }, select: { id: true } });
  if (!c) volverCon("/panel/clientes", "error", "Ese cliente no existe o lo cargó otro usuario.");
}

const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const volverCon = (ruta: string, tipo: "ok" | "error", msg: string): never => redirect(conAviso(ruta, tipo, msg));
const destinoDe = (f: FormData): Destino => (txt(f, "destino") === "WEB" ? "WEB" : "GOOGLE");

export type EstadoNuevoCliente = {
  error?: string;
  // `visible`: si quien carga puede abrir ese cliente (es suyo, o es administrador).
  duplicados?: (Coincidencia & { visible: boolean })[];
  valores?: Record<string, string>;
};

// Formulario "Nuevo cliente". Si ya hay otro cliente con el mismo mail o celular,
// no lo carga: devuelve los parecidos para que la persona decida (abrir su ficha o cargar igual).
export async function crearClienteAccion(_prev: EstadoNuevoCliente, f: FormData): Promise<EstadoNuevoCliente> {
  const yo = await requerirUsuario();
  const valores = Object.fromEntries(["nombre", "apellido", "telefono", "email"].map((k) => [k, txt(f, k)]));
  let id = "";
  try {
    const c = await crearCliente(
      { nombre: valores.nombre, apellido: valores.apellido, telefono: valores.telefono, email: valores.email, aceptaWhatsapp: true },
      { forzar: txt(f, "forzar") === "1", creadoPorId: yo.id },
    );
    id = c.id;
  } catch (e) {
    if (e instanceof ErrorDuplicado) return { duplicados: e.coincidencias.map((c) => ({ ...c, visible: puedeVer(yo, c.duenoId) })), valores };
    if (e instanceof ErrorDeUso) return { error: e.message, valores };
    throw e;
  }
  revalidatePath("/panel");
  volverCon(`/panel/clientes/${id}`, "ok", "Cliente cargado. Ahora pedile la reseña con los botones de abajo.");
  return {};
}

export async function editarClienteAccion(f: FormData) {
  const yo = await requerirUsuario();
  const id = txt(f, "id");
  await exigirCliente(yo, id);
  const datos = {
    nombre: txt(f, "nombre"),
    apellido: txt(f, "apellido"),
    telefono: txt(f, "telefono"),
    email: txt(f, "email"),
    aceptaWhatsapp: true,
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
  const u = await requerirUsuario();
  const id = txt(f, "id");
  await exigirCliente(u, id);
  const conocidos = Number(txt(f, "conocidos"));
  const r = await enviarMailAhora(id, destinoDe(f), { usuarioId: u.id, conocidos: Number.isInteger(conocidos) && conocidos >= 0 ? conocidos : 0 });
  revalidatePath("/panel");
  volverCon(`/panel/clientes/${id}`, r.ok ? "ok" : "error", r.ok ? r.mensaje : r.error);
}

export async function bajaAccion(f: FormData) {
  const yo = await requerirUsuario();
  const id = txt(f, "id");
  await exigirCliente(yo, id);
  const canal = txt(f, "canal") === "WHATSAPP" ? "WHATSAPP" : "EMAIL";
  await darDeBaja(id, canal);
  volverCon(`/panel/clientes/${id}`, "ok", canal === "EMAIL" ? "No se le van a mandar más mails." : "No se le van a mandar más WhatsApp.");
}

export async function reactivarAccion(f: FormData) {
  const yo = await requerirUsuario();
  const id = txt(f, "id");
  await exigirCliente(yo, id);
  const canal = txt(f, "canal");
  await db.cliente.update({ where: { id }, data: canal === "WHATSAPP" ? { bajaWhatsappEn: null } : { bajaEmailEn: null } });
  volverCon(`/panel/clientes/${id}`, "ok", "Canal reactivado. Hacelo solo si el cliente lo pidió.");
}

export async function eliminarClienteAccion(f: FormData) {
  const yo = await requerirUsuario();
  const id = txt(f, "id");
  await exigirCliente(yo, id);
  if (f.get("confirmar") !== "on") volverCon(`/panel/clientes/${id}`, "error", "Marcá la casilla para confirmar que querés eliminarlo.");
  await db.cliente.delete({ where: { id } });
  revalidatePath("/panel");
  volverCon("/panel/clientes", "ok", "Cliente eliminado con su historial y sus reseñas.");
}

export async function reintentarAccion(f: FormData) {
  const u = await requerirUsuario();
  const envio = await db.envio.findUnique({ where: { id: txt(f, "envio") }, select: { id: true, clienteId: true } });
  if (!envio) volverCon(txt(f, "volver") || "/panel", "error", "Ese envío ya no existe.");
  await exigirCliente(u, envio!.clienteId);
  const r = await reintentar(envio!.id, u.id);
  revalidatePath("/panel");
  volverCon(txt(f, "volver") || "/panel", r.ok ? "ok" : "error", r.ok ? r.mensaje : r.error);
}

export async function moderarAccion(f: FormData) {
  await requerirAdmin();
  const estado = txt(f, "estado");
  if (!["APROBADA", "RECHAZADA", "PENDIENTE"].includes(estado)) return;
  await db.resena.update({ where: { id: txt(f, "id") }, data: { estado: estado as "APROBADA" | "RECHAZADA" | "PENDIENTE" } });
  revalidatePath("/panel/resenas");
  redirect("/panel/resenas");
}

export async function guardarConfigAccion(f: FormData) {
  await requerirAdmin();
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

// Salir corta todas las sesiones de ese usuario (en esta y en otras computadoras).
export async function salirAccion() {
  const yo = await usuarioActual();
  if (yo) await db.usuario.update({ where: { id: yo.id }, data: { versionSesion: { increment: 1 } } });
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

// ---- Usuarios ----

const U = "/panel/usuarios";

export async function crearUsuarioAccion(f: FormData) {
  await requerirAdmin();
  try {
    const u = await crearUsuario({ nombre: txt(f, "nombre"), usuario: txt(f, "usuario"), email: txt(f, "email"), clave: String(f.get("clave") ?? ""), esAdmin: txt(f, "esAdmin") === "si" });
    volverCon(U, "ok", `Usuario «${u.usuario}» creado. Pasale su usuario y contraseña a ${u.nombre}.`);
  } catch (e) {
    if (e instanceof ErrorUsuario) volverCon(U, "error", e.message);
    throw e;
  }
}

// Cada uno cambia su propia contraseña (pide la actual). Un admin puede ponerle una nueva a otro.
export async function cambiarClaveAccion(f: FormData) {
  const yo = await requerirUsuario();
  const id = txt(f, "id") || yo.id;
  const nueva = String(f.get("clave") ?? "");
  if (id === yo.id) {
    if (!(await claveCoincide(String(f.get("actual") ?? ""), yo.hashClave))) volverCon(U, "error", "Tu contraseña actual no es correcta.");
  } else if (!yo.esAdmin) volverCon(U, "error", "Solo un administrador puede cambiar la contraseña de otro.");
  const mala = validarNuevaClave(nueva);
  if (mala) volverCon(U, "error", mala);
  // Cambiar la contraseña corta todas las sesiones abiertas de ese usuario.
  const u = await db.usuario.update({ where: { id }, data: { hashClave: await hashClave(nueva), versionSesion: { increment: 1 } } });
  if (id === yo.id) {
    // Quien cambió su propia contraseña sigue adentro en esta computadora.
    (await cookies()).set(COOKIE, (await crearSesion({ uid: u.id, ver: u.versionSesion })).valor, opcionesCookie());
  }
  volverCon(U, "ok", id === yo.id ? "Tu contraseña cambió. Se cerraron tus sesiones en otras computadoras." : "Contraseña cambiada. Se cerraron sus sesiones abiertas; pasásela a esa persona.");
}

export async function activarUsuarioAccion(f: FormData) {
  const yo = await requerirAdmin();
  const id = txt(f, "id");
  const activar = txt(f, "activo") === "si";
  if (!activar) {
    if (id === yo.id) volverCon(U, "error", "No te podés desactivar a vos mismo.");
    if (await quedariaSinAdmin(id)) volverCon(U, "error", "Tiene que quedar al menos un administrador activo.");
  }
  await db.usuario.update({ where: { id }, data: { activo: activar } });
  volverCon(U, "ok", activar ? "Usuario reactivado." : "Usuario desactivado: ya no puede entrar. Lo que mandó sigue en el historial.");
}

export async function rolUsuarioAccion(f: FormData) {
  await requerirAdmin();
  const id = txt(f, "id");
  const esAdmin = txt(f, "esAdmin") === "si";
  if (!esAdmin && (await quedariaSinAdmin(id))) volverCon(U, "error", "Tiene que quedar al menos un administrador activo.");
  await db.usuario.update({ where: { id }, data: { esAdmin } });
  volverCon(U, "ok", esAdmin ? "Ahora es administrador." : "Ya no es administrador.");
}

// Nombre y mail de un usuario: el administrador los cambia para cualquiera.
export async function editarUsuarioAccion(f: FormData) {
  await requerirAdmin();
  try {
    await editarUsuario(txt(f, "id"), { nombre: txt(f, "nombre"), email: txt(f, "email") });
  } catch (e) {
    if (e instanceof ErrorUsuario) volverCon(U, "error", e.message);
    throw e;
  }
  volverCon(U, "ok", "Datos del usuario guardados.");
}
