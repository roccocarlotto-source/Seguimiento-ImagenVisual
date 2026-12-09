# Seguimiento · Imagen Visual

Pedido de reseñas para los clientes de Imagen Visual. Se carga un cliente (nombre, apellido, celular, mail) y el sistema:

- **manda el mail solo**, desde `info@imagenvisual.com.uy`, con el link de la reseña;
- **deja el WhatsApp listo**: en el panel aparece «Abrir WhatsApp», se abre el chat del número de la empresa con el mensaje escrito y solo hay que tocar Enviar.

El link puede ser el de **Google** (por defecto) o el de la **página propia** (`/r/<token>`), donde el cliente pone estrellas, un comentario y elige aparecer con su nombre o anónimo. Las reseñas de la página propia se revisan en el panel y la web las puede leer en `/api/resenas`.

> Esta es la opción «WhatsApp con un clic», mientras Xentech tramita el alta como Tech Provider de Meta. Con eso, el WhatsApp pasa a salir solo por la API desde el mismo número (coexistencia). El diseño completo, con el seguimiento de presupuestos, está en [`docs/seguimiento-resenas-diseno.md`](docs/seguimiento-resenas-diseno.md).

## Stack

Next.js 15 (App Router) + TypeScript, Prisma con Postgres (Supabase) y Resend para los mails.

## Probar en la PC

Necesitás Node 20 o más nuevo y una base Postgres. La más simple: un proyecto gratis de Supabase (ver «Poner en marcha», pasos 1 y 2).

```bash
npm install
cp .env.example .env        # completar DATABASE_URL, DIRECT_URL, ADMIN_PASSWORD, SESSION_SECRET y CRON_SECRET
npx prisma migrate deploy   # crea las tablas
npm run dev                 # http://localhost:3000 → entrar con ADMIN_PASSWORD
```

Sin `RESEND_API_KEY`, los mails **no salen**: se imprimen en la consola. Sirve para probar sin mandarle nada a nadie.

Tests (usan la base de `.env` y **la vacían**: usá una base de prueba, nunca la real):

```bash
npm test
```

## Poner en marcha

1. **Base de datos.** Crear un proyecto en [supabase.com](https://supabase.com). En *Project Settings → Database → Connection string* copiar la del *pooler* (puerto 6543) a `DATABASE_URL`, agregándole `?pgbouncer=true`, y la directa (puerto 5432) a `DIRECT_URL`.
2. **Tablas.** `npx prisma migrate deploy`.
3. **Mail con Resend.** Crear la cuenta en [resend.com](https://resend.com), agregar el dominio `imagenvisual.com.uy` y cargar en el DNS del dominio los registros que pide Resend (SPF, DKIM). Cuando figure «Verified», crear una API key y ponerla en `RESEND_API_KEY`.
4. **Publicar la app** en un hosting de Node (Vercel, Fly.io o similar) con las variables de `.env.example`. `APP_URL` tiene que ser la dirección pública: con ella se arman los links de reseña y de baja.
5. **Mails programados.** Si se usa «Mail en X días», algo tiene que llamar a `/api/cron` cada tanto. Ya está el workflow de GitHub Actions (`.github/workflows/enviar-mails.yml`): cargar los secretos `APP_URL` y `CRON_SECRET` y la variable `ENVIO_ACTIVO=si` en el repo. Los mails «ahora» salen en el momento y no dependen de esto.
6. **En el panel → Configuración:** pegar el link de reseñas de Google (Perfil de Empresa → «Pedir reseñas»), revisar los textos y el horario de envío.

## Cómo se usa

1. **+ Nuevo cliente:** datos, si aceptó WhatsApp (obligatorio), link de Google o de la web, y por dónde.
2. **Inicio → WhatsApp para mandar:** «Abrir WhatsApp», tocar Enviar en WhatsApp. Queda marcado como enviado.
3. **Reseñas web:** publicar u ocultar. Solo se ocultan spam o contenido ofensivo; una reseña negativa legítima se publica.
4. **Bajas:** cada mail trae su enlace de baja. Si alguien responde «BAJA» por WhatsApp, se lo da de baja desde su ficha.

## Reglas que respeta

- El link de reseña se manda igual a todos los clientes, sin filtrar por si quedaron conformes (Google no permite filtrar).
- WhatsApp solo a quien lo aceptó, y cada mensaje ofrece la baja.
- Un link de la página propia sirve para **una** reseña y vence (30 días por defecto).
- El mail no se manda dos veces aunque el envío corra dos veces a la vez.
