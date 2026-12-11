import Link from "next/link";
import { db } from "@/lib/db";
import { formatoFecha } from "@/lib/horario";
import { Aviso, ChipEstado, nombreCanal } from "../ui";
import { Boton } from "@/app/Boton";
import { filtroClientes, requerirUsuario } from "@/lib/usuarios";

export default async function Clientes({ searchParams }: { searchParams: Promise<{ q?: string; de?: string; ok?: string; error?: string }> }) {
  const [sp, yo] = await Promise.all([searchParams, requerirUsuario()]);
  const q = (sp.q ?? "").trim();
  // El administrador puede filtrar por quién lo cargó.
  const de = yo.esAdmin ? (sp.de ?? "") : "";
  const usuarios = yo.esAdmin ? await db.usuario.findMany({ select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }) : [];
  const clientes = await db.cliente.findMany({
    where: {
      ...filtroClientes(yo),
      ...(de ? { creadoPorId: de } : {}),
      ...(q ? { OR: ["nombre", "apellido", "email", "telefono"].map((k) => ({ [k]: { contains: q, mode: "insensitive" as const } })) } : {}),
    },
    include: { envios: { orderBy: { creadoEn: "desc" }, take: 1 }, creadoPor: { select: { nombre: true } } },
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
        {yo.esAdmin && (
          <select name="de" defaultValue={de} aria-label="Cargado por" style={{ maxWidth: 200 }}>
            <option value="">Todos los usuarios</option>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
        )}
        <Boton espera="Buscando…">Buscar</Boton>
      </form>
      <div className="caja tabla">
        {clientes.length === 0 ? <p className="vacio">{q ? "No hay clientes que coincidan." : "Todavía no cargaste clientes."}</p> : (
          <table>
            <thead><tr><th>Cliente</th><th>Contacto</th><th>Último pedido</th><th>Cargado</th>{yo.esAdmin && <th>Por</th>}</tr></thead>
            <tbody>{clientes.map((c) => {
              const u = c.envios[0];
              return (
                <tr key={c.id}>
                  <td><Link href={`/panel/clientes/${c.id}`}>{c.nombre} {c.apellido}</Link></td>
                  <td>{c.telefono ?? "—"}<br /><span className="ayuda">{c.email ?? "sin mail"}</span></td>
                  <td>{u ? <>{nombreCanal(u.canal)} <ChipEstado e={u.estado} /></> : <span className="ayuda">Ninguno</span>}</td>
                  <td>{formatoFecha(c.creadoEn)}</td>
                  {yo.esAdmin && <td>{c.creadoPor?.nombre ?? <span className="ayuda">—</span>}</td>}
                </tr>
              );
            })}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
