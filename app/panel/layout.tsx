import Link from "next/link";
import { salirAccion } from "./acciones";

export const dynamic = "force-dynamic";

export default function Panel({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="barra">
        <div className="in">
          <Link href="/panel" className="marca"><b>IMAGEN</b> VISUAL · Seguimiento</Link>
          <nav aria-label="Panel">
            <Link href="/panel">Inicio</Link>
            <Link href="/panel/clientes">Clientes</Link>
            <Link href="/panel/resenas">Reseñas web</Link>
            <Link href="/panel/config">Configuración</Link>
            <form action={salirAccion}><button className="btn chico" type="submit">Salir</button></form>
          </nav>
        </div>
      </header>
      <main>{children}</main>
    </>
  );
}
