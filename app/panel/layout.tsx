import Link from "next/link";
import { salirAccion } from "./acciones";
import { Boton } from "@/app/Boton";
import { requerirUsuario } from "@/lib/usuarios";

export const dynamic = "force-dynamic";

export default async function Panel({ children }: { children: React.ReactNode }) {
  const yo = await requerirUsuario();
  return (
    <>
      <header className="barra">
        <div className="in">
          <Link href="/panel" className="marca"><b>IMAGEN</b> VISUAL · Seguimiento</Link>
          <nav aria-label="Panel">
            <Link href="/panel">Inicio</Link>
            <Link href="/panel/clientes">Clientes</Link>
            {yo.esAdmin && <Link href="/panel/resenas">Reseñas web</Link>}
            {yo.esAdmin && <Link href="/panel/config">Configuración</Link>}
            <Link href="/panel/usuarios" title="Usuarios y tu contraseña">{yo.nombre}</Link>
            <form action={salirAccion}><Boton className="btn chico" espera="Saliendo…">Salir</Boton></form>
          </nav>
        </div>
      </header>
      <main>{children}</main>
    </>
  );
}
