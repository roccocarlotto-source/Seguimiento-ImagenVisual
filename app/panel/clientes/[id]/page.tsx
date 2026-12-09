import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { leerConfig } from "@/lib/config";
import { formatoFecha } from "@/lib/horario";
import { bajaAccion, cancelarEnvioAccion, editarClienteAccion, eliminarClienteAccion, pedirResenaAccion, reactivarAccion, reintentarAccion } from "../../acciones";
import { Aviso, CamposPedido, ChipEstado, Estrellas, nombreCanal, nombreDestino } from "../../ui";

export default async function Ficha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [c, config] = await Promise.all([
    db.cliente.findUnique({ where: { id }, include: { envios: { orderBy: { creadoEn: "desc" } }, tokens: { include: { resena: true } } } }),
    leerConfig(),
  ]);
  if (!c) notFound();
  const volver = `/panel/clientes/${c.id}`;
  const resenas = c.tokens.flatMap((t) => (t.resena ? [t.resena] : []));

  return (
    <>
      <p style={{ margin: "0 0 8px" }}><Link href="/panel/clientes">← Clientes</Link></p>
      <h1>{c.nombre} {c.apellido}</h1>
      <p className="sub">Cargado el {formatoFecha(c.creadoEn)}</p>
      <Aviso sp={sp} />

      <section className="caja">
        <h2>Pedir reseña</h2>
        <form action={pedirResenaAccion} style={{ display: "grid", gap: 14 }}>
          <input type="hidden" name="id" value={c.id} />
          <CamposPedido diasDemora={config.diasDemora} hayGoogle={!!config.linkGoogle} />
          <div><button className="btn pri" type="submit">Armar pedido</button></div>
        </form>
      </section>

      <section className="caja">
        <h2>Historial</h2>
        {c.envios.length === 0 ? <p className="vacio">Todavía no se le pidió reseña.</p> : (
          <div className="tabla"><table>
            <thead><tr><th>Canal</th><th>Link</th><th>Estado</th><th>Fecha</th><th></th></tr></thead>
            <tbody>{c.envios.map((e) => (
              <tr key={e.id}>
                <td>{nombreCanal(e.canal)}</td>
                <td>{nombreDestino(e.destino)}</td>
                <td><ChipEstado e={e.estado} />{e.error && <><br /><span className="ayuda">{e.error}</span></>}</td>
                <td>{formatoFecha(e.enviadoEn ?? e.programadoPara)}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {e.estado === "PENDIENTE_CLIC" && <a className="btn wa chico" href={`/api/wa/${e.id}`} target="_blank" rel="noopener">Abrir WhatsApp</a>}
                  {e.estado === "FALLIDO" && e.canal === "EMAIL" && <form action={reintentarAccion}><input type="hidden" name="envio" value={e.id} /><input type="hidden" name="volver" value={volver} /><button className="btn chico" type="submit">Reintentar</button></form>}
                  {["PROGRAMADO", "PENDIENTE_CLIC"].includes(e.estado) && <form action={cancelarEnvioAccion} style={{ marginTop: 6 }}><input type="hidden" name="envio" value={e.id} /><input type="hidden" name="volver" value={volver} /><button className="btn chico" type="submit">Cancelar</button></form>}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        {resenas.length > 0 && (
          <>
            <h2 style={{ marginTop: 18 }}>Reseñas que dejó en la web</h2>
            {resenas.map((r) => <p key={r.id}><Estrellas n={r.estrellas} /> {r.comentario ?? <span className="ayuda">sin comentario</span>}</p>)}
          </>
        )}
      </section>

      <section className="caja">
        <h2>Datos</h2>
        <form action={editarClienteAccion} style={{ display: "grid", gap: 14 }}>
          <input type="hidden" name="id" value={c.id} />
          <div className="grid2">
            <label>Nombre<input type="text" name="nombre" defaultValue={c.nombre} required /></label>
            <label>Apellido<input type="text" name="apellido" defaultValue={c.apellido} required /></label>
            <label>Celular<input type="tel" name="telefono" defaultValue={c.telefono ?? ""} /></label>
            <label>Mail<input type="email" name="email" defaultValue={c.email ?? ""} /></label>
          </div>
          <fieldset>
            <legend>¿Aceptó WhatsApp?</legend>
            <div className="fila">
              <label className="op"><input type="radio" name="aceptaWhatsapp" value="si" defaultChecked={c.aceptaWhatsapp} />Sí</label>
              <label className="op"><input type="radio" name="aceptaWhatsapp" value="no" defaultChecked={!c.aceptaWhatsapp} />No</label>
            </div>
          </fieldset>
          <div><button className="btn" type="submit">Guardar cambios</button></div>
        </form>
      </section>

      <section className="caja">
        <h2>Bajas</h2>
        {([["EMAIL", "mails", c.bajaEmailEn], ["WHATSAPP", "WhatsApp", c.bajaWhatsappEn]] as const).map(([canal, nombre, baja]) => (
          <form key={canal} action={baja ? reactivarAccion : bajaAccion} className="fila" style={{ marginBottom: 10 }}>
            <input type="hidden" name="id" value={c.id} /><input type="hidden" name="canal" value={canal} />
            {baja ? <><span className="chip error">Pidió no recibir {nombre} ({formatoFecha(baja)})</span><button className="btn chico" type="submit">Reactivar</button></>
                  : <><span>Recibe {nombre}</span><button className="btn chico" type="submit">Dar de baja</button></>}
          </form>
        ))}
        <p className="ayuda" style={{ margin: 0 }}>Si el cliente responde «BAJA» por WhatsApp, dalo de baja acá.</p>
      </section>

      <section className="caja">
        <h2>Eliminar cliente</h2>
        <form action={eliminarClienteAccion} className="fila">
          <input type="hidden" name="id" value={c.id} />
          <label className="op"><input type="checkbox" name="confirmar" />Sí, eliminar sus datos, el historial y sus reseñas</label>
          <button className="btn chico peligro" type="submit">Eliminar</button>
        </form>
      </section>
    </>
  );
}
