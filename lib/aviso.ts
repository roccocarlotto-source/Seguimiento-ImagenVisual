// Mensajes de aviso que viajan en la dirección (?ok=… o ?error=…), firmados.
// Sin firma, cualquiera podría armar un link a la app con un aviso inventado
// ("Llamá al 09…") y que se vea como si lo mostrara el sistema.
import { createHmac, timingSafeEqual } from "node:crypto";

function firmar(tipo: string, texto: string): string {
  const secreto = process.env.SESSION_SECRET ?? "";
  return createHmac("sha256", secreto).update(`aviso:${tipo}:${texto}`).digest("base64url").slice(0, 22);
}

// Ruta con el aviso y su firma, para redirect().
export function conAviso(ruta: string, tipo: string, texto: string): string {
  const sep = ruta.includes("?") ? "&" : "?";
  return `${ruta}${sep}${tipo}=${encodeURIComponent(texto)}&f=${firmar(tipo, texto)}`;
}

// El texto si la firma coincide; si no, null (el aviso no se muestra).
export function avisoValido(tipo: string, texto: string | undefined, f: string | undefined): string | null {
  if (!texto || !f) return null;
  const a = Buffer.from(firmar(tipo, texto)), b = Buffer.from(f);
  return a.length === b.length && timingSafeEqual(a, b) ? texto : null;
}
