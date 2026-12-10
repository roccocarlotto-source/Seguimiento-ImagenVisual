import Link from "next/link";
import { db } from "@/lib/db";
import { formatoFecha } from "@/lib/horario";
import { Aviso, ChipEstado, nombreCanal } from "../ui";
import { Boton } from "@/app/Boton";

export default async function Clientes({ searchParams }: { searchParams: Promise<{ q?: string; ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const clientes = await db.cliente.findMany({
    where: q ? { OR: ["nombre", "apellido", "email", "telefono"].map((k) => ({ [k]: { contains: q, mode: "insensitive" as const } })) } : {},
    include: { envios: { orderBy: { creadoEn: "desc" }, take: 1 } },
    orderBy: { creadoEn: "desc" },
    take: 200,
  });
  return (
    <>
      <div className="fila" style={{ justifyContent: "space-between", marginBottom: 18 }}>
        <h1>Clientes</h1>
        <Link className="btn pri" href="/panel/clientes/nuevo">+ Nuevo cliente</Link>
      </div>
      <Aviso sp={sp} />
      <form className="fila" style={{ marginBottom: 16 }}>
        <input type="search" name="q" defaultValue={q} placeholder="Buscar por nombre, mail o teléfono" style={{ maxWidth: 380 }} aria-label="Buscar" />
        <Boton espera="Buscando…">Buscar</Boton>
      </form>
      <div className="caja tabla">
        {clientes.length === 0 ? <p className="vacio">{q ? "No hay clientes que coincidan." : "Todavía no cargaste clientes."}</p> : (
          <table>
            <thead><tr><th>Cliente</th><th>Contacto</th><th>Último pedido</th><th>Cargado</th></tr></thead>
            <tbody>{clientes.map((c) => {
              const u = c.envios[0];
              return (
                <tr key={c.id}>
                  <td><Link href={`/panel/clientes/${c.id}`}>{c.nombre} {c.apellido}</Link></td>
                  <td>{c.telefono ?? "—"}<br /><span className="ayuda">{c.email ?? "sin mail"}</span></td>
                  <td>{u ? <>{nombreCanal(u.canal)} <ChipEstado e={u.estado} /></> : <span className="ayuda">Ninguno</span>}</td>
                  <td>{formatoFecha(c.creadoEn)}</td>
                </tr>
              );
            })}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
