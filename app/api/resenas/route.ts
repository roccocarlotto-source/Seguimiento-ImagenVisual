import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// Reseñas publicadas, para mostrarlas en la web de la empresa.
export async function GET() {
  const r = await db.resena.findMany({ where: { estado: "APROBADA" }, orderBy: { creadaEn: "desc" }, take: 100 });
  const datos = r.map((x) => ({ nombre: x.nombreVisible ?? "Anónimo", estrellas: x.estrellas, comentario: x.comentario, fecha: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo" }).format(x.creadaEn) }));
  const promedio = datos.length ? Math.round((datos.reduce((s, x) => s + x.estrellas, 0) / datos.length) * 10) / 10 : null;
  return Response.json({ promedio, total: datos.length, resenas: datos }, { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=300" } });
}
