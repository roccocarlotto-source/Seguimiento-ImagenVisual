// Sesión: una cookie firmada con SESSION_SECRET que dice qué usuario entró.
// Usa Web Crypto para funcionar también en el middleware (que no toca la base).
//
// La cookie es "de sesión" (sin fecha de vencimiento): el navegador la borra al
// cerrarse. Además vence a los 30 minutos sin uso (cada visita al panel la
// renueva, ver middleware.ts) y a las 12 horas de haber entrado, se use o no.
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

// Una sesión dura como máximo esto desde que se entró, aunque se siga usando.
export const DURACION_MAXIMA_MS = 12 * 60 * 60 * 1000;

export type DatosSesion = { uid: string; ver: number; inicio: number };

// Valor de la cookie: <usuarioId>.<versión>.<inicio>.<vence>.<firma>
// La versión se compara con Usuario.versionSesion: al cambiar la contraseña o
// tocar "Salir" sube, y todas las cookies viejas de ese usuario dejan de valer.
export async function crearSesion(d: { uid: string; ver: number; inicio?: number }, ahora = Date.now()): Promise<{ valor: string; vence: Date }> {
  if (!/^[a-z0-9]+$/i.test(d.uid) || !Number.isInteger(d.ver) || d.ver < 0) throw new Error("Datos de sesión inválidos");
  const inicio = d.inicio ?? ahora;
  const vence = Math.min(ahora + INACTIVIDAD_MS, inicio + DURACION_MAXIMA_MS);
  const base = `${d.uid}.${d.ver}.${inicio}.${vence}`;
  const firma = await crypto.subtle.sign("HMAC", await clave(), new TextEncoder().encode(base));
  return { valor: `${base}.${aHex(firma)}`, vence: new Date(vence) };
}

// Los datos de la sesión si la cookie es auténtica y no venció; si no, null.
// (Que la versión siga siendo la del usuario lo controla lib/usuarios.ts contra la base.)
export async function sesionValida(valor: string | undefined, ahora = Date.now()): Promise<DatosSesion | null> {
  if (!valor) return null;
  const partes = valor.split(".");
  if (partes.length !== 5) return null;
  const [uid, ver, inicio, vence, firma] = partes;
  if (!/^[a-z0-9]+$/i.test(uid) || !/^\d+$/.test(ver) || !/^\d+$/.test(inicio) || !/^\d+$/.test(vence) || !/^[0-9a-f]{64}$/.test(firma)) return null;
  if (Number(vence) < ahora || Number(inicio) + DURACION_MAXIMA_MS < ahora) return null;
  const ok = await crypto.subtle.verify("HMAC", await clave(), deHex(firma), new TextEncoder().encode(`${uid}.${ver}.${inicio}.${vence}`));
  return ok ? { uid, ver: Number(ver), inicio: Number(inicio) } : null;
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
