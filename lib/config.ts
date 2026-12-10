import { db } from "./db";

// Lee la configuración (una sola fila, id = 1). Solo la crea la primera vez:
// así cada página hace una lectura y no una escritura.
export async function leerConfig() {
  const c = await db.config.findUnique({ where: { id: 1 } });
  if (c) return c;
  return db.config.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
}
