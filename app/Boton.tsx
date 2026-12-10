"use client";

import { useFormStatus } from "react-dom";

// Botón de envío que muestra que está trabajando: se desactiva, muestra una
// ruedita y cambia el texto, así nunca parece que la página se congeló.
export function Boton({ children, className = "btn", espera = "Guardando…", disabled = false }: { children: React.ReactNode; className?: string; espera?: string; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={pending || disabled} aria-busy={pending}>
      {pending ? <><span className="rueda" aria-hidden="true" />{espera}</> : children}
    </button>
  );
}
