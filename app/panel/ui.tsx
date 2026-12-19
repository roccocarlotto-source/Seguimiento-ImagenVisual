import type { EstadoEnvio, Canal, Destino } from "@prisma/client";
import { avisoValido } from "@/lib/aviso";

// Solo muestra avisos firmados por la app (ver lib/aviso.ts).
export function Aviso({ sp }: { sp: { ok?: string; error?: string; f?: string } }) {
  const error = avisoValido("error", sp.error, sp.f);
  if (error) return <p className="msg error" role="alert">{error}</p>;
  const ok = avisoValido("ok", sp.ok, sp.f);
  if (ok) return <p className="msg ok" role="status">{ok}</p>;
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
