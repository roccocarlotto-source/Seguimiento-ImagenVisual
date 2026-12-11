"use client";

import { useFormStatus } from "react-dom";

// Botón de envío que muestra que está trabajando: se desactiva, muestra una
// ruedita y cambia el texto, así nunca parece que la página se congeló.
// `confirmar`: si viene, pregunta antes de enviar (y si dicen que no, no envía).
export function Boton({ children, className = "btn", espera = "Guardando…", disabled = false, confirmar, name, value }: {
  children: React.ReactNode; className?: string; espera?: string; disabled?: boolean; confirmar?: string; name?: string; value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" name={name} value={value} disabled={pending || disabled} aria-busy={pending}
      onClick={confirmar ? (e) => { if (!window.confirm(confirmar)) e.preventDefault(); } : undefined}>
      {pending ? <><span className="rueda" aria-hidden="true" />{espera}</> : children}
    </button>
  );
}
