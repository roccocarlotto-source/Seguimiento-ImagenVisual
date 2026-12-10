import Link from "next/link";
import { db } from "@/lib/db";
import { formatoFecha } from "@/lib/horario";
import { reintentarAccion } from "./acciones";
import { Aviso, ChipEstado, nombreCanal, nombreDestino } from "./ui";
import { Boton } from "@/app/Boton";

export default async function Inicio({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const hace30 = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const [mails30, wa30, fallidos, ultimos, pendientesResena] = await Promise.all([
    db.envio.count({ where: { canal: "EMAIL", estado: "ENVIADO", enviadoEn: { gte: hace30 } } }),
    db.envio.count({ where: { canal: "WHATSAPP", estado: "ENVIADO", enviadoEn: { gte: hace30 } } }),
    db.envio.findMany({ where: { estado: "FALLIDO" }, include: { cliente: true }, orderBy: { creadoEn: "desc" } }),
    db.envio.findMany({ include: { cliente: true }, orderBy: { creadoEn: "desc" }, take: 12 }),
    db.resena.count({ where: { estado: "PENDIENTE" } }),
  ]);

  return (
    <>
      <div className="fila" style={{ justifyContent: "space-between", marginBottom: 18 }}>
        <div><h1>Pedidos de reseña</h1><p className="sub" style={{ margin: 0 }}>Cargá un cliente y pedile la reseña por mail o WhatsApp con un botón.</p></div>
        <Link className="btn pri" href="/panel/clientes/nuevo">+ Nuevo cliente</Link>
      </div>
      <Aviso sp={sp} />

      <div className="cifras">
        <div><strong>{mails30}</strong><span>mails enviados (30 días)</span></div>
        <div><strong>{wa30}</strong><span>WhatsApp enviados (30 días)</span></div>
        <div><strong>{fallidos.length}</strong><span>mails con error</span></div>
        <div><strong>{pendientesResena}</strong><span><Link href="/panel/resenas">reseñas web por revisar</Link></span></div>
      </div>

      {fallidos.length > 0 && (
        <section className="caja">
          <h2>Mails que no salieron</h2>
          <div className="tabla"><table>
            <thead><tr><th>Cliente</th><th>Error</th><th></th></tr></thead>
            <tbody>{fallidos.map((e) => (
              <tr key={e.id}>
                <td><Link href={`/panel/clientes/${e.clienteId}`}>{e.cliente.nombre} {e.cliente.apellido}</Link></td>
                <td>{e.error}</td>
                <td><form action={reintentarAccion}><input type="hidden" name="envio" value={e.id} /><Boton className="btn chico" espera="Enviando…">Reintentar</Boton></form></td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
      )}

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
