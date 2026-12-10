import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, contrasenaCorrecta, crearSesion, opcionesCookie } from "@/lib/sesion";
import { Boton } from "@/app/Boton";

async function entrar(form: FormData) {
  "use server";
  const volver = String(form.get("volver") || "/panel");
  if (!contrasenaCorrecta(String(form.get("clave") || ""))) redirect(`/login?error=1&volver=${encodeURIComponent(volver)}`);
  const s = await crearSesion();
  (await cookies()).set(COOKIE, s.valor, opcionesCookie());
  redirect(volver.startsWith("/") && !volver.startsWith("//") ? volver : "/panel");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; volver?: string }> }) {
  const sp = await searchParams;
  return (
    <main style={{ maxWidth: 400, paddingTop: 80 }}>
      <div className="caja">
        <p className="marca" style={{ marginTop: 0 }}><b>IMAGEN</b> VISUAL · Seguimiento</p>
        <h1>Entrar</h1>
        {sp.error && <p className="msg error">La contraseña no es correcta.</p>}
        <form action={entrar} style={{ display: "grid", gap: 14 }}>
          <input type="hidden" name="volver" value={sp.volver ?? "/panel"} />
          <label>Contraseña<input type="password" name="clave" autoComplete="current-password" required autoFocus /></label>
          <Boton className="btn pri" espera="Entrando…">Entrar</Boton>
        </form>
      </div>
    </main>
  );
}
