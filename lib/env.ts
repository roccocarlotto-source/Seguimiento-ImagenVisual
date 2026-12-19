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
  // Dominio desde el que salen los pedidos de reseña de cada usuario: el de
  // MAIL_FROM (resenas.imagenvisual.com.uy). Es un subdominio aparte para que,
  // si algún filtro de spam lo marca, no afecte al mail diario de la empresa.
  get mailDominioEnvio() {
    const m = this.mailFrom.match(/@([^>\s]+)>?\s*$/);
    return (process.env.MAIL_DOMINIO_ENVIO || m?.[1] || "resenas.imagenvisual.com.uy").toLowerCase();
  },
  // Sin clave de Resend, los mails se muestran en la consola y no salen.
  get resendKey() {
    return process.env.RESEND_API_KEY || "";
  },
};
