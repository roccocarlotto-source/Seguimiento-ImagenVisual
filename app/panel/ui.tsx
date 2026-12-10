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
