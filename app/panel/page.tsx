import Link from "next/link";
import { db } from "@/lib/db";
import { formatoFecha } from "@/lib/horario";
import { mostrarTelefono, normalizarTelefono } from "@/lib/telefono";
import { cancelarEnvioAccion, enviarPendientesAccion, reintentarAccion } from "./acciones";
import { Aviso, ChipEstado, nombreCanal, nombreDestino } from "./ui";
import { Boton } from "@/app/Boton";

export default async function Inicio({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const ahora = new Date();
  const hoy = new Date(ahora.getTime() - 24 * 3600 * 1000);
  const [wa, programados, vencidos, fallidos, enviados24, ultimos, pendientesResena] = await Promise.all([
    db.envio.findMany({ where: { canal: "WHATSAPP", estado: "PENDIENTE_CLIC" }, include: { cliente: true }, orderBy: { creadoEn: "asc" } }),
    db.envio.count({ where: { canal: "EMAIL", estado: "PROGRAMADO" } }),
    db.envio.count({ where: { canal: "EMAIL", estado: "PROGRAMADO", programadoPara: { lte: ahora } } }),
    db.envio.findMany({ where: { estado: "FALLIDO" }, include: { cliente: true }, orderBy: { creadoEn: "desc" } }),
    db.envio.count({ where: { estado: "ENVIADO", enviadoEn: { gte: hoy } } }),
    db.envio.findMany({ include: { cliente: true }, orderBy: { creadoEn: "desc" }, take: 12 }),
    db.resena.count({ where: { estado: "PENDIENTE" } }),
  ]);

  return (
    <>
      <div className="fila" style={{ justifyContent: "space-between", marginBottom: 18 }}>
        <div><h1>Pedidos de reseña</h1><p className="sub" style={{ margin: 0 }}>Cargá un cliente y el sistema arma el mail y el WhatsApp.</p></div>
        <Link className="btn pri" href="/panel/clientes/nuevo">+ Nuevo cliente</Link>
      </div>
      <Aviso sp={sp} />

      <div className="cifras">
        <div><strong>{wa.length}</strong><span>WhatsApp por mandar</span></div>
        <div><strong>{programados}</strong><span>mails programados</span></div>
        <div><strong>{enviados24}</strong><span>enviados en 24 h</span></div>
        <div><strong>{pendientesResena}</strong><span><Link href="/panel/resenas">reseñas web por revisar</Link></span></div>
      </div>

      <section className="caja">
        <h2>WhatsApp para mandar</h2>
        {wa.length === 0 ? <p className="vacio">No hay mensajes pendientes.</p> : (
          <div className="tabla"><table>
            <thead><tr><th>Cliente</th><th>Mensaje</th><th></th></tr></thead>
            <tbody>{wa.map((e) => {
              const tel = normalizarTelefono(e.cliente.telefono);
              return (
                <tr key={e.id}>
                  <td><Link href={`/panel/clientes/${e.clienteId}`}>{e.cliente.nombre} {e.cliente.apellido}</Link><br /><span className="ayuda">{tel ? mostrarTelefono(tel) : "sin celular"} · {nombreDestino(e.destino)}</span></td>
                  <td><div className="prev">{e.mensaje}</div></td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <a className="btn wa" href={`/api/wa/${e.id}`} target="_blank" rel="noopener">Abrir WhatsApp</a>
                    <form action={cancelarEnvioAccion} style={{ marginTop: 8 }}>
                      <input type="hidden" name="envio" value={e.id} />
                      <Boton className="btn chico" espera="…">Descartar</Boton>
                    </form>
                  </td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
        <p className="ayuda" style={{ marginBottom: 0 }}>Al tocar «Abrir WhatsApp» se abre el chat con el mensaje escrito; solo falta tocar Enviar. Queda marcado como enviado.</p>
      </section>

      <section className="caja">
        <div className="fila" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>Mails</h2>
          {vencidos > 0 && <form action={enviarPendientesAccion}><Boton className="btn chico" espera="Enviando…">Enviar {vencidos} pendiente{vencidos === 1 ? "" : "s"} ahora</Boton></form>}
        </div>
        {fallidos.length > 0 && (
          <div className="tabla" style={{ marginTop: 12 }}><table>
            <thead><tr><th>Falló</th><th>Error</th><th></th></tr></thead>
            <tbody>{fallidos.map((e) => (
              <tr key={e.id}>
                <td><Link href={`/panel/clientes/${e.clienteId}`}>{e.cliente.nombre} {e.cliente.apellido}</Link><br /><span className="ayuda">{nombreCanal(e.canal)}</span></td>
                <td>{e.error}</td>
                <td>{e.canal === "EMAIL" && <form action={reintentarAccion}><input type="hidden" name="envio" value={e.id} /><Boton className="btn chico" espera="Enviando…">Reintentar</Boton></form>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        {fallidos.length === 0 && <p className="vacio">Sin errores de envío.</p>}
      </section>

      <section className="caja">
        <h2>Últimos movimientos</h2>
        {ultimos.length === 0 ? <p className="vacio">Todavía no hay envíos. Empezá cargando un cliente.</p> : (
          <div className="tabla"><table>
            <thead><tr><th>Cliente</th><th>Canal</th><th>Link</th><th>Estado</th><th>Fecha</th></tr></thead>
            <tbody>{ultimos.map((e) => (
              <tr key={e.id}>
                <td><Link href={`/panel/clientes/${e.clienteId}`}>{e.cliente.nombre} {e.cliente.apellido}</Link></td>
                <td>{nombreCanal(e.canal)}</td>
                <td>{nombreDestino(e.destino)}</td>
                <td><ChipEstado e={e.estado} /></td>
                <td>{formatoFecha(e.enviadoEn ?? e.programadoPara)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
