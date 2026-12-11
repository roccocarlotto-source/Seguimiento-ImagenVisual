"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Botón "Enviar por WhatsApp": anota el envío en el servidor y abre WhatsApp
// con el mensaje escrito. La pestaña se abre en el mismo clic (antes de
// esperar al servidor) para que el navegador no la bloquee como ventana emergente.
// `confirmar`: pregunta antes (si ya se le mandó por WhatsApp). `conocidos`: cuántos
// envíos previos vio esta persona, para que el servidor frene si alguien mandó mientras tanto.
export function BotonWhatsapp({ clienteId, deshabilitado, confirmar, conocidos }: { clienteId: string; deshabilitado: boolean; confirmar?: string; conocidos: number }) {
  const router = useRouter();
  const [abriendo, setAbriendo] = useState(false);
  const [error, setError] = useState("");

  async function enviar(e: React.MouseEvent<HTMLButtonElement>) {
    const form = e.currentTarget.form;
    if (confirmar && !window.confirm(confirmar)) return;
    const destino = form ? new FormData(form).get("destino") : "GOOGLE";
    const ventana = window.open("", "_blank");
    setAbriendo(true);
    setError("");
    try {
      const r = await fetch("/api/wa/enviar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clienteId, destino, conocidos }),
      });
      if (r.status === 401 || r.redirected || !(r.headers.get("content-type") ?? "").includes("json")) {
        ventana?.close();
        setError("Tu sesión venció. Volvé a entrar.");
        window.location.reload();
        return;
      }
      const d = (await r.json()) as { url?: string; error?: string };
      if (!r.ok || !d.url) {
        ventana?.close();
        setError(d.error ?? "No se pudo armar el mensaje.");
        router.refresh();
        return;
      }
      if (ventana) ventana.location.href = d.url;
      else window.location.href = d.url;
      router.refresh();
    } catch {
      ventana?.close();
      setError("No hay conexión. Probá de nuevo.");
    } finally {
      setAbriendo(false);
    }
  }

  return (
    <>
      <button type="button" className="btn wa" onClick={enviar} disabled={deshabilitado || abriendo} aria-busy={abriendo}>
        {abriendo ? <><span className="rueda" aria-hidden="true" />Abriendo WhatsApp…</> : "Enviar por WhatsApp"}
      </button>
      {error && <p className="msg error" role="alert" style={{ flexBasis: "100%", margin: 0 }}>{error}</p>}
    </>
  );
}
