import { db } from "./db";

export const MAX_COMENTARIO = 1000;

export type EstadoToken = { valido: true; nombre: string; nombreCorto: string } | { valido: false; motivo: "no-existe" | "vencido" | "usado" };

// Nombre que se publica si el cliente no elige anónimo: nombre e inicial del apellido.
export const nombrePublico = (nombre: string, apellido: string) => `${nombre} ${apellido.trim().charAt(0).toUpperCase()}.`;

export async function estadoDelToken(token: string, ahora = new Date()): Promise<EstadoToken> {
  const t = await db.tokenResena.findUnique({ where: { token }, include: { cliente: true } });
  if (!t) return { valido: false, motivo: "no-existe" };
  if (t.usadoEn) return { valido: false, motivo: "usado" };
  if (t.venceEn <= ahora) return { valido: false, motivo: "vencido" };
  return { valido: true, nombre: t.cliente.nombre, nombreCorto: nombrePublico(t.cliente.nombre, t.cliente.apellido) };
}

export type DatosResena = { anonimo: boolean; estrellas: number; comentario?: string | null };

export function validarResena(d: DatosResena): string | null {
  if (!Number.isInteger(d.estrellas) || d.estrellas < 1 || d.estrellas > 5) return "Elegí de 1 a 5 estrellas.";
  if ((d.comentario ?? "").length > MAX_COMENTARIO) return `El comentario puede tener hasta ${MAX_COMENTARIO} caracteres.`;
  return null;
}

// Guarda la reseña y marca el token como usado en la misma transacción:
// un link sirve para una sola reseña aunque se envíe el formulario dos veces.
export async function guardarResena(token: string, d: DatosResena, ahora = new Date()) {
  const error = validarResena(d);
  if (error) return { ok: false as const, error };
  return db.$transaction(async (tx) => {
    const t = await tx.tokenResena.findUnique({ where: { token }, include: { cliente: true } });
    if (!t) return { ok: false as const, error: "Este link no es válido." };
    const tomado = await tx.tokenResena.updateMany({
      where: { id: t.id, usadoEn: null, venceEn: { gt: ahora } },
      data: { usadoEn: ahora },
    });
    if (tomado.count !== 1) return { ok: false as const, error: t.usadoEn ? "Con este link ya se dejó una reseña." : "Este link venció." };
    await tx.resena.create({
      data: {
        tokenId: t.id,
        nombreVisible: d.anonimo ? null : nombrePublico(t.cliente.nombre, t.cliente.apellido),
        estrellas: d.estrellas,
        comentario: d.comentario?.trim() || null,
      },
    });
    return { ok: true as const };
  });
}
