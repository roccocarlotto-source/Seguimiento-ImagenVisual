export const ZONA = "America/Montevideo";

export function horaLocal(fecha: Date, zona = ZONA): number {
  const h = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: zona }).format(fecha);
  return Number(h);
}

// ¿Se puede mandar un mail ahora? Entre horaDesde (incluida) y horaHasta (excluida).
export function dentroDeHorario(fecha: Date, desde: number, hasta: number): boolean {
  const h = horaLocal(fecha);
  return h >= desde && h < hasta;
}

export function formatoFecha(fecha: Date): string {
  return new Intl.DateTimeFormat("es-UY", { dateStyle: "short", timeStyle: "short", timeZone: ZONA }).format(fecha);
}
