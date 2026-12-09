export type Variables = Record<string, string>;

// Reemplaza {nombre}, {apellido}, {link}, {empresa}... Las variables
// desconocidas quedan tal cual, para que se note el error en la vista previa.
export function completar(plantilla: string, vars: Variables): string {
  return plantilla.replace(/\{(\w+)\}/g, (todo, clave: string) =>
    Object.prototype.hasOwnProperty.call(vars, clave) ? vars[clave] : todo,
  );
}

export const VARIABLES = ["nombre", "apellido", "link", "empresa"] as const;

export function variablesDesconocidas(plantilla: string): string[] {
  const usadas = [...plantilla.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  return [...new Set(usadas.filter((v) => !(VARIABLES as readonly string[]).includes(v)))];
}
