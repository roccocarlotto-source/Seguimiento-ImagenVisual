// Normaliza un teléfono al formato internacional sin "+" que usa wa.me.
// Pensado para Uruguay (598): "099 123 456" → "59899123456".
// Devuelve null si no parece un celular con el que se pueda abrir WhatsApp.
export function normalizarTelefono(entrada: string | null | undefined): string | null {
  if (!entrada) return null;
  const conMas = entrada.trim().startsWith("+");
  let d = entrada.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  else if (!conMas && !d.startsWith("598")) {
    // Celular uruguayo: 09XXXXXXX (9 dígitos) o 9XXXXXXX (8 dígitos).
    if (/^09\d{7}$/.test(d)) d = "598" + d.slice(1);
    else if (/^9\d{7}$/.test(d)) d = "598" + d;
    else return null; // fijo (2XXX XXXX) u otro formato: no sirve para WhatsApp
  }
  if (d.startsWith("598") && !/^5989\d{7}$/.test(d)) return null;
  if (d.length < 8 || d.length > 15) return null;
  return d;
}

export function mostrarTelefono(normalizado: string): string {
  const m = normalizado.match(/^598(9\d)(\d{3})(\d{3})$/);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : `+${normalizado}`;
}
