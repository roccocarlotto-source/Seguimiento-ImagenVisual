import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { formatoFecha } from "@/lib/horario";
import { moderarAccion } from "../acciones";
import { Estrellas } from "../ui";
import { Boton } from "@/app/Boton";
import { requerirAdmin } from "@/lib/usuarios";

const ETIQUETA = { PENDIENTE: ["Por revisar", "aviso"], APROBADA: ["Publicada", "ok"], RECHAZADA: ["Oculta", "error"] } as const;

export default async function Resenas() {
  await requerirAdmin();
  const resenas = await db.resena.findMany({ include: { token: { include: { cliente: true } } }, orderBy: [{ estado: "asc" }, { creadaEn: "desc" }] });
  const prom = resenas.filter((r) => r.estado === "APROBADA");
  const media = prom.length ? (prom.reduce((s, r) => s + r.estrellas, 0) / prom.length).toFixed(1) : "—";
  return (
    <>
      <h1>Reseñas de la web</h1>
      <p className="sub">Las que dejan los clientes en la página propia. Publicadas: {prom.length} · Promedio: {media}</p>
      <div className="caja">
        <p style={{ marginTop: 0 }}>Ocultá solo spam o contenido ofensivo: una reseña negativa legítima se publica igual.</p>
        <p className="ayuda" style={{ margin: 0 }}>La web las puede mostrar leyendo <code>{env.appUrl}/api/resenas</code> (solo las publicadas).</p>
      </div>
      {resenas.length === 0 ? <p className="vacio">Todavía no hay reseñas.</p> : resenas.map((r) => (
        <article className="caja" key={r.id}>
          <div className="fila" style={{ justifyContent: "space-between" }}>
            <div><Estrellas n={r.estrellas} /> <strong>{r.nombreVisible ?? "Anónimo"}</strong> <span className="ayuda">· {r.token.cliente.nombre} {r.token.cliente.apellido} · {formatoFecha(r.creadaEn)}</span></div>
            <span className={`chip ${ETIQUETA[r.estado][1]}`}>{ETIQUETA[r.estado][0]}</span>
          </div>
          <p style={{ whiteSpace: "pre-wrap" }}>{r.comentario ?? <span className="ayuda">Sin comentario.</span>}</p>
          <div className="fila">
            {([["APROBADA", "Publicar", "btn chico pri"], ["RECHAZADA", "Ocultar", "btn chico"]] as const).filter(([e]) => e !== r.estado).map(([estado, texto, clase]) => (
              <form key={estado} action={moderarAccion}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="estado" value={estado} />
                <Boton className={clase} espera="…">{texto}</Boton>
              </form>
            ))}
          </div>
        </article>
      ))}
    </>
  );
}
