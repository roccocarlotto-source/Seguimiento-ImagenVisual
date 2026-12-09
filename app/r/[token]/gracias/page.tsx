import { leerConfig } from "@/lib/config";
import "../../resena.css";

export default async function Gracias() {
  const config = await leerConfig();
  return (
    <main className="resena">
      <p className="marca"><b>IMAGEN</b> VISUAL</p>
      <div className="tarjeta">
        <h1>¡Gracias por tu reseña!</h1>
        <p className="bajada">La vamos a publicar en nuestra web.</p>
        {config.linkGoogle && <p>Si querés, también podés dejarla en Google: <a href={config.linkGoogle}>abrir Google</a>.</p>}
      </div>
    </main>
  );
}
