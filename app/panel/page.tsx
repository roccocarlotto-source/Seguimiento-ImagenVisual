import Link from "next/link";
import { db } from "@/lib/db";
import { formatoFecha } from "@/lib/horario";
import { reintentarAccion } from "./acciones";
import { Aviso, ChipEstado, nombreCanal, nombreDestino } from "./ui";
import { Boton } from "@/app/Boton";
import { filtroClientes, requerirUsuario } from "@/lib/usuarios";

export default async function Inicio({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [sp, yo] = await Promise.all([searchParams, requerirUsuario()]);
  const hace30 = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  // Un usuario común ve solo lo de sus clientes; el administrador, todo.
  const deMisClientes = { cliente: filtroClientes(yo) };
  const [mails30, wa30, fallidos, ultimos, pendientesResena, usuarios, porUsuario, clientesPorUsuario] = await Promise.all([
    db.envio.count({ where: { ...deMisClientes, canal: "EMAIL", estado: "ENVIADO", enviadoEn: { gte: hace30 } } }),
    db.envio.count({ where: { ...deMisClientes, canal: "WHATSAPP", estado: "ENVIADO", enviadoEn: { gte: hace30 } } }),
    db.envio.findMany({ where: { ...deMisClientes, estado: "FALLIDO" }, include: { cliente: true }, orderBy: { creadoEn: "desc" } }),
    db.envio.findMany({ where: deMisClientes, include: { cliente: true, usuario: { select: { nombre: true } } }, orderBy: { creadoEn: "desc" }, take: 12 }),
    yo.esAdmin ? db.resena.count({ where: { estado: "PENDIENTE" } }) : Promise.resolve(0),
    yo.esAdmin ? db.usuario.findMany({ orderBy: [{ activo: "desc" }, { nombre: "asc" }] }) : Promise.resolve([]),
    yo.esAdmin
      ? db.envio.groupBy({ by: ["usuarioId", "canal"], where: { estado: "ENVIADO", enviadoEn: { gte: hace30 } }, _count: { _all: true } })
      : Promise.resolve([]),
    yo.esAdmin ? db.cliente.groupBy({ by: ["creadoPorId"], _count: { _all: true } }) : Promise.resolve([]),
  ]);
  const cuenta = (uid: string, canal: "EMAIL" | "WHATSAPP") => porUsuario.find((g) => g.usuarioId === uid && g.canal === canal)?._count._all ?? 0;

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
        {yo.esAdmin && <div><strong>{pendientesResena}</strong><span><Link href="/panel/resenas">reseñas web por revisar</Link></span></div>}
      </div>

      {yo.esAdmin && usuarios.length > 0 && (
        <section className="caja">
          <h2>Por usuario</h2>
          <div className="tabla"><table>
            <thead><tr><th>Usuario</th><th>Clientes cargados</th><th>Mails (30 días)</th><th>WhatsApp (30 días)</th><th></th></tr></thead>
            <tbody>{usuarios.map((u) => (
              <tr key={u.id} style={u.activo ? undefined : { opacity: 0.55 }}>
                <td>{u.nombre}{!u.activo && <span className="ayuda"> (desactivado)</span>}</td>
                <td>{clientesPorUsuario.find((g) => g.creadoPorId === u.id)?._count._all ?? 0}</td>
                <td>{cuenta(u.id, "EMAIL")}</td>
                <td>{cuenta(u.id, "WHATSAPP")}</td>
                <td><Link href={`/panel/clientes?de=${u.id}`}>Ver sus clientes</Link></td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
      )}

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
            <thead><tr><th>Cliente</th><th>Canal</th><th>Link</th><th>Estado</th><th>Fecha</th><th>Por</th></tr></thead>
            <tbody>{ultimos.map((e) => (
              <tr key={e.id}>
                <td><Link href={`/panel/clientes/${e.clienteId}`}>{e.cliente.nombre} {e.cliente.apellido}</Link></td>
                <td>{nombreCanal(e.canal)}</td>
                <td>{nombreDestino(e.destino)}</td>
                <td><ChipEstado e={e.estado} /></td>
                <td>{formatoFecha(e.enviadoEn ?? e.programadoPara)}</td>
                <td>{e.usuario?.nombre ?? <span className="ayuda">—</span>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
