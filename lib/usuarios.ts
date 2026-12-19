// Usuarios del panel: contraseñas con scrypt y quién está conectado.
// Solo se usa en el servidor (no en el middleware).
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Usuario } from "@prisma/client";
import { db } from "./db";
import { COOKIE, sesionValida } from "./sesion";
import { conAviso } from "./aviso";

const scrypt = promisify(scryptCb) as (clave: string, sal: Buffer, largo: number) => Promise<Buffer>;

export class ErrorUsuario extends Error {}

export async function hashClave(clave: string): Promise<string> {
  const sal = randomBytes(16);
  const h = await scrypt(clave, sal, 32);
  return `scrypt$${sal.toString("hex")}$${h.toString("hex")}`;
}

export async function claveCoincide(clave: string, guardado: string): Promise<boolean> {
  const [tipo, sal, h] = guardado.split("$");
  if (tipo !== "scrypt" || !sal || !h) return false;
  const esperado = Buffer.from(h, "hex");
  const calculado = await scrypt(clave, Buffer.from(sal, "hex"), esperado.length);
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}

export const normalizarUsuario = (u: string) => u.trim().toLowerCase();

export function validarNuevaClave(clave: string): string | null {
  if (clave.length < 8) return "La contraseña tiene que tener al menos 8 caracteres.";
  if (clave.length > 200) return "La contraseña es demasiado larga.";
  return null;
}

const MAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function validarMail(email: string, excluirId?: string): Promise<string> {
  const e = email.trim().toLowerCase();
  if (!MAIL_VALIDO.test(e)) throw new ErrorUsuario("El mail no parece válido.");
  const otro = await db.usuario.findUnique({ where: { email: e } });
  if (otro && otro.id !== excluirId) throw new ErrorUsuario(`Ese mail ya lo tiene ${otro.nombre}.`);
  return e;
}

export async function crearUsuario(d: { nombre: string; usuario: string; email: string; clave: string; esAdmin: boolean }): Promise<Usuario> {
  const nombre = d.nombre.trim();
  const usuario = normalizarUsuario(d.usuario);
  if (!nombre) throw new ErrorUsuario("Falta el nombre.");
  const email = await validarMail(d.email);
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) throw new ErrorUsuario("El usuario tiene que tener de 3 a 30 letras o números, sin espacios ni tildes (puede llevar . _ -).");
  const mala = validarNuevaClave(d.clave);
  if (mala) throw new ErrorUsuario(mala);
  if (await db.usuario.findUnique({ where: { usuario } })) throw new ErrorUsuario(`Ya existe el usuario «${usuario}».`);
  return db.usuario.create({ data: { nombre, usuario, email, hashClave: await hashClave(d.clave), esAdmin: d.esAdmin } });
}

export async function editarUsuario(id: string, d: { nombre: string; email: string }): Promise<Usuario> {
  const nombre = d.nombre.trim();
  if (!nombre) throw new ErrorUsuario("Falta el nombre.");
  const email = await validarMail(d.email, id);
  return db.usuario.update({ where: { id }, data: { nombre, email } });
}

// Para el login (con el usuario o con el mail): devuelve el usuario si existe,
// está activo y la contraseña es correcta.
export async function comprobarLogin(usuario: string, clave: string): Promise<Usuario | null> {
  const u = normalizarUsuario(usuario).includes("@")
    ? await db.usuario.findUnique({ where: { email: normalizarUsuario(usuario) } })
    : await db.usuario.findUnique({ where: { usuario: normalizarUsuario(usuario) } });
  // Si el usuario no existe se calcula igual un hash, para no delatarlo por el tiempo de respuesta.
  if (!u) { await hashClave(clave); return null; }
  if (!(await claveCoincide(clave, u.hashClave)) || !u.activo) return null;
  return u;
}

export async function hayUsuarios(): Promise<boolean> {
  return (await db.usuario.count()) > 0;
}

// El usuario conectado (o null si la sesión no vale o lo desactivaron).
export async function usuarioActual(): Promise<Usuario | null> {
  const s = await sesionValida((await cookies()).get(COOKIE)?.value);
  if (!s) return null;
  const u = await db.usuario.findUnique({ where: { id: s.uid } });
  return u?.activo && u.versionSesion === s.ver ? u : null;
}

export async function requerirUsuario(): Promise<Usuario> {
  const u = await usuarioActual();
  if (!u) redirect("/login?salio=1");
  return u;
}

export async function requerirAdmin(): Promise<Usuario> {
  const u = await requerirUsuario();
  if (!u.esAdmin) redirect(conAviso("/panel", "error", "Eso solo lo puede hacer un administrador."));
  return u;
}

// ---- Qué clientes ve cada uno ----

// El administrador ve todos los clientes; un usuario común, solo los que cargó él.
export const filtroClientes = (yo: Pick<Usuario, "id" | "esAdmin">) => (yo.esAdmin ? {} : { creadoPorId: yo.id });

export const puedeVer = (yo: Pick<Usuario, "id" | "esAdmin">, duenoId: string | null) => yo.esAdmin || duenoId === yo.id;

// No se puede dejar el sistema sin ningún administrador activo.
export async function quedariaSinAdmin(sacandoId: string): Promise<boolean> {
  const otros = await db.usuario.count({ where: { esAdmin: true, activo: true, id: { not: sacandoId } } });
  return otros === 0;
}
