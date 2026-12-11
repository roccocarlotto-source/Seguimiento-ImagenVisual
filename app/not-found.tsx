import Link from "next/link";

export default function NoEncontrado() {
  return (
    <main style={{ maxWidth: 480, paddingTop: 80 }}>
      <div className="caja">
        <h1>No encontrado</h1>
        <p>Esta página no existe, o es un cliente que cargó otro usuario.</p>
        <p style={{ marginBottom: 0 }}><Link href="/panel/clientes">Volver a tus clientes</Link></p>
      </div>
    </main>
  );
}
