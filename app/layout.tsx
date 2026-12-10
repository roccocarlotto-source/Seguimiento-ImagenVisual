import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { BarraCarga } from "./BarraCarga";

export const metadata: Metadata = { title: "Seguimiento · Imagen Visual", robots: { index: false } };

export default function Raiz({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <Suspense fallback={null}>
          <BarraCarga />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
