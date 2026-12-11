import { leerConfig } from "@/lib/config";
import { completar } from "@/lib/plantilla";
import { guardarConfigAccion } from "../acciones";
import { Aviso } from "../ui";
import { Boton } from "@/app/Boton";
import { requerirAdmin } from "@/lib/usuarios";

export default async function Config({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [sp, yo] = await Promise.all([searchParams, requerirAdmin()]);
  const c = await leerConfig();
  const ejemplo = { nombre: "Ana", apellido: "Pérez", link: c.linkGoogle || "https://g.page/r/…/review", empresa: c.empresa, remitente: yo.nombre };
  return (
    <>
      <h1>Configuración</h1>
      <p className="sub">Variables que podés usar en los mensajes: {"{nombre}"}, {"{apellido}"}, {"{link}"}, {"{empresa}"} y {"{remitente}"} (el nombre de quien manda el pedido, para firmar).</p>
      <Aviso sp={sp} />
      <form action={guardarConfigAccion} style={{ display: "grid", gap: 0 }}>
        <section className="caja" style={{ display: "grid", gap: 14 }}>
          <h2 style={{ margin: 0 }}>Empresa y link de Google</h2>
          <div className="grid2">
            <label>Nombre de la empresa<input type="text" name="empresa" defaultValue={c.empresa} required /></label>
            <label>Link de reseñas de Google<input type="url" name="linkGoogle" defaultValue={c.linkGoogle} placeholder="https://g.page/r/…/review" />
              <span className="ayuda">En el Perfil de Empresa de Google: «Pedir reseñas» → copiar el link.</span></label>
          </div>
        </section>
        <section className="caja" style={{ display: "grid", gap: 14 }}>
          <h2 style={{ margin: 0 }}>Mensaje de WhatsApp</h2>
          <label>Texto<textarea name="plantillaWhatsapp" defaultValue={c.plantillaWhatsapp} required /></label>
          <div><span className="ayuda">Vista previa con datos de ejemplo:</span><div className="prev">{completar(c.plantillaWhatsapp, ejemplo)}</div></div>
        </section>
        <section className="caja" style={{ display: "grid", gap: 14 }}>
          <h2 style={{ margin: 0 }}>Mail</h2>
          <label>Asunto<input type="text" name="asuntoEmail" defaultValue={c.asuntoEmail} required /></label>
          <label>Texto<textarea name="plantillaEmail" defaultValue={c.plantillaEmail} required style={{ minHeight: 170 }} />
            <span className="ayuda">Al final del mail se agrega solo una línea chica para darse de baja. El mail sale como texto simple, sin botones, para que no caiga en Promociones.</span></label>
          <div><span className="ayuda">Vista previa:</span><div className="prev"><strong>{completar(c.asuntoEmail, ejemplo)}</strong>{"\n\n"}{completar(c.plantillaEmail, ejemplo)}</div></div>
        </section>
        <section className="caja" style={{ display: "grid", gap: 14 }}>
          <h2 style={{ margin: 0 }}>Página propia de reseñas</h2>
          <label style={{ maxWidth: 420 }}>Días de validez del link<input type="number" name="diasVenceToken" min={1} max={365} defaultValue={c.diasVenceToken} />
            <span className="ayuda">Después de esos días, el link de la página propia ya no sirve.</span></label>
        </section>
        <div><Boton className="btn pri">Guardar</Boton></div>
      </form>
    </>
  );
}
