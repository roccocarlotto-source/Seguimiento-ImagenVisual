import { db } from "./db";

export async function leerConfig() {
  return db.config.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
}
