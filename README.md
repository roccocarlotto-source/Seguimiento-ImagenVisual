# Seguimiento · Imagen Visual

Pedido de reseñas para los clientes de Imagen Visual. Se carga un cliente (nombre, apellido, celular, mail) y, desde su ficha, se le pide la reseña con un botón por canal:

- **Enviar por mail:** el mail sale en el momento, desde la dirección configurada en `MAIL_FROM` (Resend).
- **Enviar por WhatsApp:** se abre el chat con el mensaje escrito, desde el WhatsApp abierto en ese aparato (el de la empresa); solo hay que tocar Enviar. Queda anotado en el historial.

Nada sale solo: no hay envíos automáticos ni programados.

El link puede ser el de **Google** (por defecto) o el de la **página propia** (`/r/<token>`), donde el cliente pone estrellas, un comentario y elige aparecer con su nombre o anónimo. Las reseñas de la página propia se revisan en el panel y la web las puede leer en `/api/resenas`.

> WhatsApp con un clic mientras Xentech tramita el alta como Tech Provider de Meta. Con eso, el WhatsApp puede pasar a salir por la API desde el mismo número (coexistencia). El diseño completo, con el seguimiento de presupuestos, está en [`docs/seguimiento-resenas-diseno.md`](docs/seguimiento-resenas-diseno.md).

## Usuarios

Cada persona entra con su usuario y contraseña (guardada con scrypt, nunca en texto). La primera vez que se abre el panel, sin usuarios en la base, pide crear el **administrador**: para eso se usa `ADMIN_PASSWORD` como *clave de instalación*. Después el administrador crea los demás usuarios en **Usuarios** (el nombre arriba a la derecha). Los usuarios no se borran, se desactivan, así el historial sigue diciendo quién mandó cada pedido.

Permisos y casillas:

- El **administrador** ve todos los clientes y envíos, con quién cargó y quién mandó cada uno, y un resumen **Por usuario** en el Inicio. Solo él entra a Configuración, Reseñas web y la administración de usuarios.
- Un **usuario común** ve solo los clientes que cargó él, con sus envíos y sus cifras.
- Cada usuario tiene un **mail** (su casilla de siempre). Sus pedidos de reseña salen desde el subdominio de envío con su usuario (por ejemplo `IMAGEN VISUAL · Mikaela Olivar <mikaela@resenas.imagenvisual.com.uy>`), y las respuestas de los clientes le llegan a su casilla. El subdominio es el de `MAIL_FROM` (se puede forzar con `MAIL_DOMINIO_ENVIO`). Así, si un filtro de spam marca estos mails, no afecta al mail diario de imagenvisual.com.uy. En las plantillas, `{remitente}` es el nombre de quien manda.

Para no molestar dos veces al mismo cliente:

- Al cargar un cliente, si ya hay otro con el **mismo mail o celular**, avisa (y, si es de otro usuario, de quién es) y deja cargarlo igual.
- En la ficha, si ya se le pidió la reseña por ese canal (a él o a otro cliente con el mismo mail o celular), aparece un cartel con cuándo y quién, y el botón pregunta antes de volver a mandar.
- Si alguien mandó mientras otra persona tenía la ficha abierta, el servidor frena el segundo envío y lo explica.

## Stack

Next.js 15 (App Router) + TypeScript, Prisma con Postgres (Supabase) y Resend para los mails.

## Probar en la PC

Necesitás Node 20 o más nuevo y una base Postgres. La más simple: un proyecto gratis de Supabase (ver «Poner en marcha», pasos 1 y 2).

```bash
npm install
cp .env.example .env        # completar DATABASE_URL, DIRECT_URL, ADMIN_PASSWORD (clave de instalación) y SESSION_SECRET
npx prisma migrate deploy   # crea las tablas
npm run dev                 # http://localhost:3000 → la primera vez pide crear el usuario administrador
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
5. **En el panel → Configuración:** pegar el link de reseñas de Google (Perfil de Empresa → «Pedir reseñas») y revisar los textos.

## Cómo se usa

1. **+ Nuevo cliente:** datos y si aceptó WhatsApp (obligatorio).
2. **En su ficha:** elegir el link (Google o página propia) y tocar **Enviar por mail** o **Enviar por WhatsApp**.
3. **Reseñas web:** publicar u ocultar. Solo se ocultan spam o contenido ofensivo; una reseña negativa legítima se publica.
4. **Bajas:** cada mail trae su enlace de baja. Si alguien responde «BAJA» por WhatsApp, se lo da de baja desde su ficha.

## Reglas que respeta

- El link de reseña se manda igual a todos los clientes, sin filtrar por si quedaron conformes (Google no permite filtrar).
- WhatsApp solo a quien lo aceptó, y cada mensaje ofrece la baja.
- Un link de la página propia sirve para **una** reseña y vence (30 días por defecto).
- Un mail que falló se puede reintentar, y nunca sale dos veces aunque se toque dos veces.

## Seguridad

- **Login:** después de 5 intentos fallidos para un usuario desde una misma IP (o 20 desde una IP con cualquier usuario) en 15 minutos, esa IP queda bloqueada 15 minutos. El freno por usuario va atado a la IP, así nadie puede dejar afuera a un empleado desde otra conexión. Se guarda en la tabla `IntentoLogin`. La clave de instalación tiene el mismo freno.
- **Sesión:** la cookie lleva la versión de sesión del usuario (`Usuario.versionSesion`). Cambiar la contraseña o tocar "Salir" la sube y corta todas sus sesiones abiertas. Una sesión vence a los 30 minutos sin uso y, como máximo, a las 12 horas de haber entrado.
- **Redirección después de entrar:** solo rutas internas (`lib/destino.ts`).
- **Avisos** (`?ok=` / `?error=`): van firmados (`lib/aviso.ts`). Uno armado a mano en un link no se muestra.
- **Supabase:** todas las tablas tienen RLS activado y sin políticas, así que la API pública de Supabase (PostgREST) no puede leer ni escribir nada. La app entra como dueña de las tablas y no se ve afectada.
- **Encabezados** (`next.config.ts`): HSTS, prohibido meter el panel en un iframe (`frame-ancestors 'none'`), `nosniff`, `Referrer-Policy` y `Permissions-Policy`.
- **Dependencias:** `npm audit` marca alertas en `postcss` (dentro de Next) y en la configuración de Prisma. Se usan al compilar, no las toca un visitante. Se arreglan con Next 16 y Prisma 7 (cambios mayores, pendientes).
- **Dominio:** `APP_URL=https://resenas.imagenvisual.com.uy`. Los links viejos con fly.dev siguen andando.
