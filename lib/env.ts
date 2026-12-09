function leer(nombre: string, porDefecto?: string): string {
  const v = process.env[nombre] ?? porDefecto;
  if (v === undefined || v === "") throw new Error(`Falta la variable de entorno ${nombre}`);
  return v;
}

export const env = {
  get appUrl() {
    return leer("APP_URL", "http://localhost:3000").replace(/\/$/, "");
  },
  get mailFrom() {
    return leer("MAIL_FROM", "Imagen Visual <info@imagenvisual.com.uy>");
  },
  get mailReplyTo() {
    return process.env.MAIL_REPLY_TO || undefined;
  },
  // Sin clave de Resend, los mails se muestran en la consola y no salen.
  get resendKey() {
    return process.env.RESEND_API_KEY || "";
  },
};
