"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// Barra roja arriba de todo que aparece apenas se toca un link interno y se va
// cuando la página nueva está lista (los formularios ya muestran su propia
// ruedita en el botón). No depende
// de la red: así la página nunca parece congelada, aunque el servidor tarde.
export function BarraCarga() {
  const [activa, setActiva] = useState(false);
  const ruta = usePathname();
  const params = useSearchParams();

  // Llegó la página nueva: apagar.
  useEffect(() => setActiva(false), [ruta, params]);

  useEffect(() => {
    const alClic = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const destino = new URL(a.href, location.href);
      if (destino.origin !== location.origin) return;
      if (destino.pathname === location.pathname && destino.search === location.search) return;
      setActiva(true);
    };
    // En fase de captura: el <Link> de Next cancela el clic antes de que llegue al documento.
    document.addEventListener("click", alClic, true);
    return () => {
      document.removeEventListener("click", alClic, true);
    };
  }, []);

  // Por las dudas: si algo falla, no dejarla prendida para siempre.
  useEffect(() => {
    if (!activa) return;
    const t = setTimeout(() => setActiva(false), 30000);
    return () => clearTimeout(t);
  }, [activa]);

  return <div className={`barra-carga${activa ? " on" : ""}`} role="progressbar" aria-hidden={!activa} aria-label="Cargando" />;
}
