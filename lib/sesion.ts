// Sesión mínima: una contraseña para el panel (ADMIN_PASSWORD) y una cookie
// firmada con SESSION_SECRET. Usa Web Crypto para funcionar también en el middleware.
//
// La cookie es "de sesión" (sin fecha de vencimiento): el navegador la borra al
// cerrarse. Además vence a los 30 minutos sin uso; cada visita al panel la
// renueva (ver middleware.ts). Así siempre pide la contraseña al volver a abrir.
export const COOKIE = "sesion";
export const INACTIVIDAD_MS = 30 * 60 * 1000;

// Opciones de la cookie: sin "expires" ni "maxAge" a propósito.
export const opcionesCookie = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
});

async function clave() {
  const secreto = process.env.SESSION_SECRET;
  if (!secreto || secreto.length < 32) throw new Error("SESSION_SECRET tiene que tener al menos 32 caracteres");
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

const aHex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const deHex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map((h) => parseInt(h, 16)));

export async function crearSesion(ahora = Date.now()): Promise<{ valor: string; vence: Date }> {
  const vence = ahora + INACTIVIDAD_MS;
  const firma = await crypto.subtle.sign("HMAC", await clave(), new TextEncoder().encode(String(vence)));
  return { valor: `${vence}.${aHex(firma)}`, vence: new Date(vence) };
}

export async function sesionValida(valor: string | undefined, ahora = Date.now()): Promise<boolean> {
  if (!valor) return false;
  const [vence, firma] = valor.split(".");
  if (!vence || !firma || !/^[0-9a-f]{64}$/.test(firma) || Number(vence) < ahora) return false;
  return crypto.subtle.verify("HMAC", await clave(), deHex(firma), new TextEncoder().encode(vence));
}

export function contrasenaCorrecta(intento: string): boolean {
  const real = process.env.ADMIN_PASSWORD ?? "";
  if (!real) return false;
  const a = new TextEncoder().encode(intento), b = new TextEncoder().encode(real);
  let dif = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) dif |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return dif === 0;
}
