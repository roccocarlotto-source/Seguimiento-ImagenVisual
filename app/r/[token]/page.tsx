import { redirect } from "next/navigation";
import { estadoDelToken, guardarResena, MAX_COMENTARIO } from "@/lib/resenas";
import { leerConfig } from "@/lib/config";
import "../resena.css";
import { Boton } from "@/app/Boton";
import { avisoValido, conAviso } from "@/lib/aviso";

export const dynamic = "force-dynamic";

async function enviar(form: FormData) {
  "use server";
  const token = String(form.get("token") ?? "");
  const r = await guardarResena(token, {
    anonimo: form.get("como") === "anonimo",
    estrellas: Number(form.get("estrellas")),
    comentario: String(form.get("comentario") ?? ""),
  });
  if (!r.ok) redirect(conAviso(`/r/${encodeURIComponent(token)}`, "error", r.error));
  redirect(`/r/${encodeURIComponent(token)}/gracias`);
}

const MOTIVOS = { "no-existe": "Este link no es válido.", vencido: "Este link venció.", usado: "Con este link ya se dejó una reseña. ¡Gracias!" };

export default async function Resena({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string; f?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const [estado, config] = await Promise.all([estadoDelToken(token), leerConfig()]);
  return (
    <main className="resena">
      <p className="marca"><img className="logo" src="/logo-imagen-visual.png" alt="Imagen Visual" width={197} height={50} /></p>
      {!estado.valido ? (
        <div className="tarjeta"><h1>{MOTIVOS[estado.motivo]}</h1><p>Si querés dejar tu opinión, escribinos a {config.empresa}.</p></div>
      ) : (
        <form action={enviar} className="tarjeta">
          <h1>Hola {estado.nombre}, ¿cómo te fue con {config.empresa}?</h1>
          <p className="bajada">Tu opinión nos ayuda a mejorar y a que otros nos conozcan.</p>
          {avisoValido("error", sp.error, sp.f) && <p className="error" role="alert">{sp.error}</p>}
          <input type="hidden" name="token" value={token} />
          <fieldset className="estrellas-in">
            <legend>Tu calificación</legend>
            <div className="fila-estrellas">
              {[5, 4, 3, 2, 1].map((n) => (
                <span key={n}><input type="radio" id={`e${n}`} name="estrellas" value={n} required /><label htmlFor={`e${n}`} title={`${n} de 5`}>★<span className="sr">{n} de 5 estrellas</span></label></span>
              ))}
            </div>
          </fieldset>
          <label className="campo">Comentario (opcional)<textarea name="comentario" maxLength={MAX_COMENTARIO} placeholder="¿Qué te pareció el trabajo?" /></label>
          <fieldset className="como">
            <legend>¿Cómo querés que aparezca?</legend>
            <label><input type="radio" name="como" value="nombre" defaultChecked /> Como {estado.nombreCorto}</label>
            <label><input type="radio" name="como" value="anonimo" /> Anónimo</label>
          </fieldset>
          <Boton className="" espera="Enviando…">Enviar reseña</Boton>
        </form>
      )}
    </main>
  );
}
