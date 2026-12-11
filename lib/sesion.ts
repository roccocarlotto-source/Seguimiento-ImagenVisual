// Sesión: una cookie firmada con SESSION_SECRET que dice qué usuario entró.
// Usa Web Crypto para funcionar también en el middleware (que no toca la base).
//
// La cookie es "de sesión" (sin fecha de vencimiento): el navegador la borra al
// cerrarse. Además vence a los 30 minutos sin uso; cada visita al panel la
// renueva (ver middleware.ts). Así siempre pide entrar al volver a abrir.
// Que el usuario siga activo lo controla lib/usuarios.ts contra la base.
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

// Valor de la cookie: <usuarioId>.<vence>.<firma>
export async function crearSesion(usuarioId: string, ahora = Date.now()): Promise<{ valor: string; vence: Date }> {
  if (!/^[a-z0-9]+$/i.test(usuarioId)) throw new Error("Id de usuario inválido");
  const vence = ahora + INACTIVIDAD_MS;
  const firma = await crypto.subtle.sign("HMAC", await clave(), new TextEncoder().encode(`${usuarioId}.${vence}`));
  return { valor: `${usuarioId}.${vence}.${aHex(firma)}`, vence: new Date(vence) };
}

// Devuelve el id del usuario si la cookie es auténtica y no venció; si no, null.
export async function sesionValida(valor: string | undefined, ahora = Date.now()): Promise<string | null> {
  if (!valor) return null;
  const [uid, vence, firma, ...resto] = valor.split(".");
  if (resto.length || !uid || !vence || !firma || !/^[0-9a-f]{64}$/.test(firma) || Number(vence) < ahora) return null;
  const ok = await crypto.subtle.verify("HMAC", await clave(), deHex(firma), new TextEncoder().encode(`${uid}.${vence}`));
  return ok ? uid : null;
}

// ADMIN_PASSWORD ya no es la contraseña del panel: solo se pide una vez, para
// crear el primer usuario (ver /login cuando la base no tiene usuarios).
export function claveDeInstalacionCorrecta(intento: string): boolean {
  const real = process.env.ADMIN_PASSWORD ?? "";
  if (!real) return false;
  const a = new TextEncoder().encode(intento), b = new TextEncoder().encode(real);
  let dif = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) dif |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return dif === 0;
}
