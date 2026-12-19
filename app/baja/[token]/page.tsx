import { redirect } from "next/navigation";
import { bajaPorToken } from "@/lib/pedidos";
import { leerConfig } from "@/lib/config";
import "../../r/resena.css";
import { Boton } from "@/app/Boton";

async function confirmar(form: FormData) {
  "use server";
  const token = String(form.get("token") ?? "");
  const ok = await bajaPorToken(token);
  redirect(`/baja/${encodeURIComponent(token)}?${ok ? "listo=1" : "error=1"}`);
}

export default async function Baja({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ listo?: string; error?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const config = await leerConfig();
  return (
    <main className="resena">
      <p className="marca"><img className="logo" src="/logo-imagen-visual.png" alt="Imagen Visual" width={197} height={50} /></p>
      <div className="tarjeta">
        {sp.listo ? <><h1>Listo</h1><p className="bajada">No te vamos a mandar más mails de {config.empresa}.</p></>
        : sp.error ? <><h1>Este link no es válido</h1><p className="bajada">Si querés darte de baja, respondé el mail y lo hacemos nosotros.</p></>
        : <form action={confirmar} style={{ display: "grid", gap: 14 }}>
            <h1>¿Dejar de recibir mails de {config.empresa}?</h1>
            <input type="hidden" name="token" value={token} />
            <Boton className="" espera="Un momento…">Sí, no quiero recibir más mails</Boton>
          </form>}
      </div>
    </main>
  );
}
