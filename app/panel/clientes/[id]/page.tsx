import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { leerConfig } from "@/lib/config";
import { formatoFecha } from "@/lib/horario";
import { bajaAccion, editarClienteAccion, eliminarClienteAccion, enviarMailAccion, reactivarAccion, reintentarAccion } from "../../acciones";
import { clientesConMismoContacto, motivoSinMail, motivoSinWhatsapp, pedidosPrevios, type Previo } from "@/lib/pedidos";
import { BotonWhatsapp } from "../../BotonWhatsapp";
import { Aviso, ChipEstado, Estrellas, nombreCanal, nombreDestino } from "../../ui";
import { Boton } from "@/app/Boton";
import { filtroClientes, puedeVer, requerirUsuario } from "@/lib/usuarios";

export default async function Ficha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [{ id }, sp, yo] = await Promise.all([params, searchParams, requerirUsuario()]);
  const [c, config] = await Promise.all([
    db.cliente.findFirst({ where: { id, ...filtroClientes(yo) }, include: { creadoPor: { select: { nombre: true } }, envios: { orderBy: { creadoEn: "desc" }, include: { usuario: { select: { nombre: true } } } }, tokens: { include: { resena: true } } } }),
    leerConfig(),
  ]);
  if (!c) notFound();
  const volver = `/panel/clientes/${c.id}`;
  const resenas = c.tokens.flatMap((t) => (t.resena ? [t.resena] : []));
  const sinMail = motivoSinMail(c);
  const sinWa = motivoSinWhatsapp(c);
  const hayGoogle = !!config.linkGoogle;
  const [previosMail, previosWa, mismos] = await Promise.all([
    pedidosPrevios(c.id, "EMAIL"),
    pedidosPrevios(c.id, "WHATSAPP"),
    clientesConMismoContacto({ email: c.email, telefono: c.telefono }, c.id),
  ]);
  // A otro cliente con el mismo contacto: con su nombre si quien mira lo puede abrir; si no, solo de quién es.
  const aOtro = (o: NonNullable<Previo["otroCliente"]>) =>
    puedeVer(yo, o.duenoId) ? `a ${o.nombre}, mismo contacto` : `a un cliente de ${o.duenoNombre ?? "otro usuario"} con el mismo contacto`;
  const describir = (p: Previo) =>
    `${formatoFecha(p.fecha)}${p.porUsuario ? ` por ${p.porUsuario}` : ""}${p.otroCliente ? ` (${aOtro(p.otroCliente)})` : ""}`;
  const pregunta = (canal: string, ps: Previo[]) =>
    ps.length ? `Ya se le pidió la reseña por ${canal} ${ps.length === 1 ? "una vez" : `${ps.length} veces`}. La última: ${describir(ps[0])}.\n\n¿Mandarle de nuevo?` : undefined;

  return (
    <>
      <p style={{ margin: "0 0 8px" }}><Link href="/panel/clientes">← Clientes</Link></p>
      <h1>{c.nombre} {c.apellido}</h1>
      <p className="sub">Cargado el {formatoFecha(c.creadoEn)}{yo.esAdmin && <> por {c.creadoPor?.nombre ?? "—"}</>}</p>
      <Aviso sp={sp} />

      <section className="caja">
        <h2>Pedir reseña</h2>
        {(previosMail.length > 0 || previosWa.length > 0) && (
          <div className="msg aviso" role="status">
            <b>Ya se le pidió la reseña.</b> Antes de mandar de nuevo, fijate si hace falta.
            <ul style={{ margin: "8px 0 0" }}>
              {previosMail.length > 0 && <li>Mail: {previosMail.length === 1 ? "1 vez" : `${previosMail.length} veces`}. Última: {describir(previosMail[0])}</li>}
              {previosWa.length > 0 && <li>WhatsApp: {previosWa.length === 1 ? "1 vez" : `${previosWa.length} veces`}. Última: {describir(previosWa[0])}</li>}
            </ul>
          </div>
        )}
        {mismos.length > 0 && (
          <p className="msg" style={{ background: "#f4f4f5" }}>
            Hay otro{mismos.length > 1 ? "s" : ""} cliente{mismos.length > 1 ? "s" : ""} con el mismo contacto:{" "}
            {mismos.map((m, i) => (
              <span key={m.id}>{i > 0 && ", "}{puedeVer(yo, m.duenoId)
                ? <Link href={`/panel/clientes/${m.id}`}>{m.nombre} {m.apellido}</Link>
                : <>{m.nombre} {m.apellido}, de <b>{m.duenoNombre ?? "otro usuario"}</b></>} <span className="ayuda">(mismo {[m.porMail && "mail", m.porCelular && "celular"].filter(Boolean).join(" y ")})</span></span>
            ))}
          </p>
        )}
        <form action={enviarMailAccion} style={{ display: "grid", gap: 16 }}>
          <input type="hidden" name="id" value={c.id} />
          <input type="hidden" name="conocidos" value={previosMail.length} />
          <fieldset>
            <legend>Link de la reseña</legend>
            <label className="op"><input type="radio" name="destino" value="GOOGLE" defaultChecked={hayGoogle} disabled={!hayGoogle} />Google {hayGoogle ? "" : <span className="ayuda">(cargalo en Configuración)</span>}</label>
            <label className="op"><input type="radio" name="destino" value="WEB" defaultChecked={!hayGoogle} />Página propia (reseñas de la web)</label>
          </fieldset>
          <div className="fila">
            <Boton className="btn pri" espera="Enviando mail…" disabled={!!sinMail} confirmar={pregunta("mail", previosMail)}>Enviar por mail</Boton>
            <BotonWhatsapp clienteId={c.id} deshabilitado={!!sinWa} confirmar={pregunta("WhatsApp", previosWa)} conocidos={previosWa.length} />
          </div>
          {(sinMail || sinWa) && (
            <p className="ayuda" style={{ margin: 0 }}>
              {sinMail && <>Mail: {sinMail} </>}
              {sinWa && <>WhatsApp: {sinWa}</>}
            </p>
          )}
        </form>
      </section>

      <section className="caja">
        <h2>Historial</h2>
        {c.envios.length === 0 ? <p className="vacio">Todavía no se le pidió reseña.</p> : (
          <div className="tabla"><table>
            <thead><tr><th>Canal</th><th>Link</th><th>Estado</th><th>Fecha</th><th>Por</th><th></th></tr></thead>
            <tbody>{c.envios.map((e) => (
              <tr key={e.id}>
                <td>{nombreCanal(e.canal)}</td>
                <td>{nombreDestino(e.destino)}</td>
                <td><ChipEstado e={e.estado} />{e.error && <><br /><span className="ayuda">{e.error}</span></>}</td>
                <td>{formatoFecha(e.enviadoEn ?? e.programadoPara)}</td>
                <td>{e.usuario?.nombre ?? <span className="ayuda">—</span>}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {e.estado === "FALLIDO" && e.canal === "EMAIL" && <form action={reintentarAccion}><input type="hidden" name="envio" value={e.id} /><input type="hidden" name="volver" value={volver} /><Boton className="btn chico" espera="Enviando…">Reintentar</Boton></form>}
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
          <div><Boton>Guardar cambios</Boton></div>
        </form>
      </section>

      <section className="caja">
        <h2>Bajas</h2>
        {([["EMAIL", "mails", c.bajaEmailEn], ["WHATSAPP", "WhatsApp", c.bajaWhatsappEn]] as const).map(([canal, nombre, baja]) => (
          <form key={canal} action={baja ? reactivarAccion : bajaAccion} className="fila" style={{ marginBottom: 10 }}>
            <input type="hidden" name="id" value={c.id} /><input type="hidden" name="canal" value={canal} />
            {baja ? <><span className="chip error">Pidió no recibir {nombre} ({formatoFecha(baja)})</span><Boton className="btn chico" espera="…">Reactivar</Boton></>
                  : <><span>Recibe {nombre}</span><Boton className="btn chico" espera="…">Dar de baja</Boton></>}
          </form>
        ))}
        <p className="ayuda" style={{ margin: 0 }}>Si el cliente responde «BAJA» por WhatsApp, dalo de baja acá.</p>
      </section>

      <section className="caja">
        <h2>Eliminar cliente</h2>
        <form action={eliminarClienteAccion} className="fila">
          <input type="hidden" name="id" value={c.id} />
          <label className="op"><input type="checkbox" name="confirmar" />Sí, eliminar sus datos, el historial y sus reseñas</label>
          <Boton className="btn chico peligro" espera="Eliminando…">Eliminar</Boton>
        </form>
      </section>
    </>
  );
}
