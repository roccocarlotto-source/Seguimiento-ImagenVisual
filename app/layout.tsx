import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Seguimiento · Imagen Visual", robots: { index: false } };

export default function Raiz({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
