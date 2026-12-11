"use client";

import Link from "next/link";
import { useActionState } from "react";
import { crearClienteAccion, type EstadoNuevoCliente } from "../../acciones";
import { Boton } from "@/app/Boton";

// Formulario de alta. Si ya hay un cliente con el mismo mail o celular, muestra
// cuál es (para abrir su ficha) y deja cargarlo igual si es otra persona.
export function FormNuevo() {
  const [estado, accion] = useActionState<EstadoNuevoCliente, FormData>(crearClienteAccion, {});
  const v = estado.valores ?? {};
  const dup = estado.duplicados ?? [];
  // `key` cambia con cada respuesta para que los campos tomen los valores devueltos.
  const k = JSON.stringify(v);
  return (
    <form action={accion} className="caja" style={{ display: "grid", gap: 16 }} key={k}>
      {estado.error && <p className="msg error" role="alert" style={{ margin: 0 }}>{estado.error}</p>}
      {dup.length > 0 && (
        <div className="msg aviso" role="alert" style={{ margin: 0 }}>
          <b>Ojo: ya {dup.length === 1 ? "hay un cliente" : `hay ${dup.length} clientes`} con estos datos.</b>
          <ul style={{ margin: "8px 0" }}>
            {dup.map((d) => (
              <li key={d.id}>
                {d.visible
                  ? <Link href={`/panel/clientes/${d.id}`}>{d.nombre} {d.apellido}</Link>
                  : <>{d.nombre} {d.apellido}, cargado por <b>{d.duenoNombre ?? "otro usuario"}</b></>}{" "}
                <span className="ayuda">(mismo {[d.porMail && "mail", d.porCelular && "celular"].filter(Boolean).join(" y ")})</span>
              </li>
            ))}
          </ul>
          {dup.some((d) => d.visible)
            ? "Si es la misma persona, abrí su ficha y pedile la reseña desde ahí. Si es otra persona, cargalo igual."
            : "Si es la misma persona, ya lo está atendiendo otro usuario: hablalo con esa persona antes de mandarle algo. Si es otra persona, cargalo igual."}
        </div>
      )}
      <div className="grid2">
        <label>Nombre<input type="text" name="nombre" required autoComplete="off" defaultValue={v.nombre} /></label>
        <label>Apellido<input type="text" name="apellido" required autoComplete="off" defaultValue={v.apellido} /></label>
        <label>Celular<input type="tel" name="telefono" placeholder="099 123 456" autoComplete="off" defaultValue={v.telefono} /></label>
        <label>Mail<input type="email" name="email" placeholder="cliente@correo.com" autoComplete="off" defaultValue={v.email} /></label>
      </div>
      <fieldset>
        <legend>¿El cliente aceptó que le escribamos por WhatsApp?</legend>
        <div className="fila">
          <label className="op"><input type="radio" name="aceptaWhatsapp" value="si" required defaultChecked={v.aceptaWhatsapp === "si"} />Sí</label>
          <label className="op"><input type="radio" name="aceptaWhatsapp" value="no" defaultChecked={v.aceptaWhatsapp === "no"} />No</label>
        </div>
        <p className="ayuda" style={{ margin: "4px 0 0" }}>Por ejemplo: nos escribió él por WhatsApp, o lo acordamos en persona o por teléfono.</p>
      </fieldset>
      <div className="fila">
        {dup.length > 0
          ? <Boton className="btn" name="forzar" value="1" espera="Guardando…">Es otra persona: cargar igual</Boton>
          : <Boton className="btn pri">Guardar cliente</Boton>}
      </div>
    </form>
  );
}
