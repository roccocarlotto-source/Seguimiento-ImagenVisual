import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, claveDeInstalacionCorrecta, crearSesion, opcionesCookie } from "@/lib/sesion";
import { ErrorUsuario, comprobarLogin, crearUsuario, hayUsuarios, normalizarUsuario } from "@/lib/usuarios";
import { ipDelVisitante, limpiarIntentos, minutosBloqueado, registrarFallo } from "@/lib/intentos";
import { Boton } from "@/app/Boton";
import { avisoValido, conAviso } from "@/lib/aviso";
import { destinoSeguro } from "@/lib/destino";


async function entrar(form: FormData) {
  "use server";
  const volver = String(form.get("volver") || "/panel");
  const usuario = String(form.get("usuario") || "");
  // El freno por usuario va atado a la IP: así nadie puede dejar afuera a un
  // empleado probando contraseñas mal desde otra conexión.
  const ip = await ipDelVisitante();
  const claves = [`u:${normalizarUsuario(usuario)}|ip:${ip}`, `ip:${ip}`];
  const espera = await minutosBloqueado(claves);
  if (espera) redirect(`/login?bloqueado=${espera}&volver=${encodeURIComponent(volver)}`);
  const u = await comprobarLogin(usuario, String(form.get("clave") || ""));
  if (!u) {
    await registrarFallo(claves);
    redirect(`/login?error=1&volver=${encodeURIComponent(volver)}`);
  }
  await limpiarIntentos([claves[0]]);
  (await cookies()).set(COOKIE, (await crearSesion({ uid: u.id, ver: u.versionSesion })).valor, opcionesCookie());
  redirect(destinoSeguro(volver));
}

// Solo funciona mientras no hay ningún usuario: crea el primero, como administrador.
async function crearPrimero(form: FormData) {
  "use server";
  const volverError = (m: string): never => redirect(conAviso("/login", "error2", m));
  if (await hayUsuarios()) redirect("/login");
  const ip = await ipDelVisitante();
  const claves = [`instalacion|ip:${ip}`, `ip:${ip}`];
  const espera = await minutosBloqueado(claves);
  if (espera) volverError(`Demasiados intentos. Probá de nuevo en ${espera} minuto${espera === 1 ? "" : "s"}.`);
  if (!claveDeInstalacionCorrecta(String(form.get("instalacion") || ""))) {
    await registrarFallo(claves);
    volverError("La clave de instalación no es correcta.");
  }
  const clave = String(form.get("clave") || "");
  if (clave !== String(form.get("clave2") || "")) volverError("Las dos contraseñas no coinciden.");
  let id = "";
  try {
    id = (await crearUsuario({ nombre: String(form.get("nombre") || ""), usuario: String(form.get("usuario") || ""), email: String(form.get("email") || ""), clave, esAdmin: true })).id;
  } catch (e) {
    if (e instanceof ErrorUsuario) volverError(e.message);
    throw e;
  }
  (await cookies()).set(COOKIE, (await crearSesion({ uid: id, ver: 0 })).valor, opcionesCookie());
  redirect(conAviso("/panel/usuarios", "ok", "Listo, ya tenés tu usuario. Desde acá podés crear los de los demás."));
}

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; error2?: string; volver?: string; salio?: string; bloqueado?: string; f?: string }> }) {
  const sp = await searchParams;
  const primeraVez = !(await hayUsuarios());
  return (
    <main style={{ maxWidth: 420, paddingTop: 80 }}>
      <div className="caja">
        <p className="marca" style={{ marginTop: 0 }}><b>IMAGEN</b> VISUAL · Seguimiento</p>
        {primeraVez ? (
          <>
            <h1>Crear el primer usuario</h1>
            <p className="ayuda">Todavía no hay usuarios. Este va a ser el administrador: después crea los de los demás.</p>
            {avisoValido("error2", sp.error2, sp.f) && <p className="msg error" role="alert">{sp.error2}</p>}
            <form action={crearPrimero} style={{ display: "grid", gap: 14 }}>
              <label>Clave de instalación<input type="password" name="instalacion" required autoComplete="off" />
                <span className="ayuda">Es la contraseña que se usaba antes para entrar al panel.</span></label>
              <label>Tu nombre<input type="text" name="nombre" required placeholder="Gabriel" /></label>
              <label>Usuario<input type="text" name="usuario" required autoComplete="username" placeholder="gabriel" /></label>
              <label>Tu mail<input type="email" name="email" required placeholder="gabriel@imagenvisual.com.uy" />
                <span className="ayuda">Los pedidos de reseña que mandes salen desde esta casilla.</span></label>
              <label>Contraseña (mínimo 8)<input type="password" name="clave" required minLength={8} autoComplete="new-password" /></label>
              <label>Repetí la contraseña<input type="password" name="clave2" required minLength={8} autoComplete="new-password" /></label>
              <Boton className="btn pri" espera="Creando…">Crear y entrar</Boton>
            </form>
          </>
        ) : (
          <>
            <h1>Entrar</h1>
            {sp.error && <p className="msg error" role="alert">Usuario o contraseña incorrectos.</p>}
            {sp.bloqueado && <p className="msg error" role="alert">Demasiados intentos fallidos. Probá de nuevo en {Number(sp.bloqueado) || 15} minuto{Number(sp.bloqueado) === 1 ? "" : "s"}.</p>}
            {sp.salio && !sp.error && <p className="msg">Tu sesión se cerró. Volvé a entrar.</p>}
            <form action={entrar} style={{ display: "grid", gap: 14 }}>
              <input type="hidden" name="volver" value={sp.volver ?? "/panel"} />
              <label>Usuario o mail<input type="text" name="usuario" autoComplete="username" required autoFocus autoCapitalize="none" /></label>
              <label>Contraseña<input type="password" name="clave" autoComplete="current-password" required /></label>
              <Boton className="btn pri" espera="Entrando…">Entrar</Boton>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
