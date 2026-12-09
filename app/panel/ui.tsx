import type { EstadoEnvio, Canal, Destino } from "@prisma/client";

export function Aviso({ sp }: { sp: { ok?: string; error?: string } }) {
  if (sp.error) return <p className="msg error" role="alert">{sp.error}</p>;
  if (sp.ok) return <p className="msg ok" role="status">{sp.ok}</p>;
  return null;
}

const ESTADOS: Record<EstadoEnvio, [string, string]> = {
  PROGRAMADO: ["Programado", "aviso"],
  ENVIANDO: ["Enviando", "aviso"],
  PENDIENTE_CLIC: ["Falta mandar", "rojo"],
  ENVIADO: ["Enviado", "ok"],
  FALLIDO: ["Falló", "error"],
  CANCELADO: ["Cancelado", ""],
};

export const ChipEstado = ({ e }: { e: EstadoEnvio }) => <span className={`chip ${ESTADOS[e][1]}`}>{ESTADOS[e][0]}</span>;
export const nombreCanal = (c: Canal) => (c === "EMAIL" ? "Mail" : "WhatsApp");
export const nombreDestino = (d: Destino) => (d === "GOOGLE" ? "Google" : "Web");
export const Estrellas = ({ n }: { n: number }) => (
  <span className="estrellas" aria-label={`${n} de 5 estrellas`}>{"★".repeat(n)}<span style={{ color: "#d4d4d8" }}>{"★".repeat(5 - n)}</span></span>
);

// Campos del pedido de reseña, usados al cargar un cliente y en su ficha.
export function CamposPedido({ diasDemora, hayGoogle }: { diasDemora: number; hayGoogle: boolean }) {
  return (
    <div className="grid2">
      <fieldset>
        <legend>Link de la reseña</legend>
        <label className="op"><input type="radio" name="destino" value="GOOGLE" defaultChecked={hayGoogle} disabled={!hayGoogle} />Google {hayGoogle ? "" : <span className="ayuda">(cargalo en Configuración)</span>}</label>
        <label className="op"><input type="radio" name="destino" value="WEB" defaultChecked={!hayGoogle} />Página propia (reseñas de la web)</label>
      </fieldset>
      <fieldset>
        <legend>Por dónde</legend>
        <label className="op"><input type="checkbox" name="porEmail" defaultChecked />Mail (sale solo)</label>
        <label className="op"><input type="checkbox" name="porWhatsapp" defaultChecked />WhatsApp (queda listo para mandar con un clic)</label>
        {diasDemora > 0 ? (
          <div className="fila" style={{ marginTop: 6 }}>
            <label className="op"><input type="radio" name="cuando" value="ahora" />Mail ahora</label>
            <label className="op"><input type="radio" name="cuando" value="demora" defaultChecked />Mail en {diasDemora} día{diasDemora === 1 ? "" : "s"}</label>
          </div>
        ) : <input type="hidden" name="cuando" value="ahora" />}
      </fieldset>
    </div>
  );
}
