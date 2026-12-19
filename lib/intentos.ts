// Freno a quien intenta adivinar contraseñas.
// Se cuentan los intentos fallidos por usuario desde cada IP ("u:<usuario>|ip:<ip>",
// 5 intentos) y por IP ("ip:<ip>", 20). Atar el usuario a la IP evita que alguien
// deje afuera a un empleado probando contraseñas mal desde su propia conexión. Al llegar al
// límite dentro de la ventana, esa clave queda bloqueada un rato. Se guarda en la
// base (y no en memoria) para que no se borre si la máquina de Fly se apaga.
import { headers } from "next/headers";
import { db } from "./db";

export const VENTANA_MS = 15 * 60 * 1000;
export const BLOQUEO_MS = 15 * 60 * 1000;
const LIMITE = { usuario: 5, ip: 20 } as const;

const limiteDe = (clave: string) => (clave.startsWith("ip:") ? LIMITE.ip : LIMITE.usuario);

// La IP del visitante (Fly la pasa en Fly-Client-IP).
export async function ipDelVisitante(): Promise<string> {
  const h = await headers();
  return h.get("fly-client-ip") || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "desconocida";
}

// Minutos que faltan si alguna clave está bloqueada; 0 si se puede intentar.
export async function minutosBloqueado(claves: string[], ahora = new Date()): Promise<number> {
  const filas = await db.intentoLogin.findMany({ where: { clave: { in: claves }, bloqueadoHasta: { gt: ahora } } });
  const hasta = Math.max(0, ...filas.map((f) => f.bloqueadoHasta!.getTime()));
  return hasta ? Math.ceil((hasta - ahora.getTime()) / 60000) : 0;
}

export async function registrarFallo(claves: string[], ahora = new Date()): Promise<void> {
  for (const clave of claves) {
    const f = await db.intentoLogin.findUnique({ where: { clave } });
    const reinicia = !f || ahora.getTime() - f.primeroEn.getTime() > VENTANA_MS;
    const fallidos = reinicia ? 1 : f!.fallidos + 1;
    const bloqueadoHasta = fallidos >= limiteDe(clave) ? new Date(ahora.getTime() + BLOQUEO_MS) : null;
    await db.intentoLogin.upsert({
      where: { clave },
      create: { clave, fallidos, primeroEn: ahora, bloqueadoHasta },
      update: { fallidos, ...(reinicia ? { primeroEn: ahora } : {}), bloqueadoHasta: bloqueadoHasta ?? (reinicia ? null : f!.bloqueadoHasta) },
    });
  }
}

// Al entrar bien se borra el contador del usuario (el de la IP sigue, por si prueba con otros usuarios).
export async function limpiarIntentos(claves: string[]): Promise<void> {
  await db.intentoLogin.deleteMany({ where: { clave: { in: claves } } });
}
