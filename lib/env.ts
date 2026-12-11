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
  // Dominio verificado en Resend desde el que pueden salir los mails de cada usuario
  // (por ejemplo gabriel@imagenvisual.com.uy). Si la casilla de un usuario es de
  // otro dominio, el mail sale desde MAIL_FROM y las respuestas le llegan a él.
  get mailDominioUsuarios() {
    return (process.env.MAIL_DOMINIO_USUARIOS || "imagenvisual.com.uy").toLowerCase();
  },
  // Sin clave de Resend, los mails se muestran en la consola y no salen.
  get resendKey() {
    return process.env.RESEND_API_KEY || "";
  },
};
