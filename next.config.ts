import type { NextConfig } from "next";

// Encabezados de seguridad para todas las páginas:
// - HSTS: el navegador usa siempre https.
// - frame-ancestors / X-Frame-Options: nadie puede meter el panel dentro de otra web (clickjacking).
// - nosniff, Referrer-Policy y Permissions-Policy: endurecen lo que el navegador permite.
const seguridad = [
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: seguridad }];
  },
};
export default config;
