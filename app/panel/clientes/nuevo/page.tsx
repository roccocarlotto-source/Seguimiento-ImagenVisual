import { leerConfig } from "@/lib/config";
import { crearClienteAccion } from "../../acciones";
import { Aviso, CamposPedido } from "../../ui";
import { Boton } from "@/app/Boton";

export default async function Nuevo({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const config = await leerConfig();
  return (
    <>
      <h1>Nuevo cliente</h1>
      <p className="sub">Cargá sus datos y, si querés, el pedido de reseña sale en el mismo paso.</p>
      <Aviso sp={sp} />
      <form action={crearClienteAccion} className="caja" style={{ display: "grid", gap: 16 }}>
        <div className="grid2">
          <label>Nombre<input type="text" name="nombre" required autoComplete="off" /></label>
          <label>Apellido<input type="text" name="apellido" required autoComplete="off" /></label>
          <label>Celular<input type="tel" name="telefono" placeholder="099 123 456" autoComplete="off" /></label>
          <label>Mail<input type="email" name="email" placeholder="cliente@correo.com" autoComplete="off" /></label>
        </div>
        <fieldset>
          <legend>¿El cliente aceptó que le escribamos por WhatsApp?</legend>
          <div className="fila">
            <label className="op"><input type="radio" name="aceptaWhatsapp" value="si" required />Sí</label>
            <label className="op"><input type="radio" name="aceptaWhatsapp" value="no" />No</label>
          </div>
          <p className="ayuda" style={{ margin: "4px 0 0" }}>Por ejemplo: nos escribió él por WhatsApp, o lo acordamos en persona o por teléfono.</p>
        </fieldset>
        <label className="op" style={{ fontWeight: 600 }}><input type="checkbox" name="pedir" defaultChecked />Pedirle una reseña ahora</label>
        <CamposPedido diasDemora={config.diasDemora} hayGoogle={!!config.linkGoogle} />
        <div><Boton className="btn pri">Guardar cliente</Boton></div>
      </form>
    </>
  );
}
