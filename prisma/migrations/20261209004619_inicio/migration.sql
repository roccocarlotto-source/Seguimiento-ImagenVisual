-- CreateEnum
CREATE TYPE "Canal" AS ENUM ('EMAIL', 'WHATSAPP');

-- CreateEnum
CREATE TYPE "Destino" AS ENUM ('GOOGLE', 'WEB');

-- CreateEnum
CREATE TYPE "EstadoEnvio" AS ENUM ('PROGRAMADO', 'ENVIANDO', 'PENDIENTE_CLIC', 'ENVIADO', 'FALLIDO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "EstadoResena" AS ENUM ('PENDIENTE', 'APROBADA', 'RECHAZADA');

-- CreateTable
CREATE TABLE "Cliente" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "apellido" TEXT NOT NULL,
    "telefono" TEXT,
    "email" TEXT,
    "aceptaWhatsapp" BOOLEAN NOT NULL,
    "tokenBaja" TEXT NOT NULL,
    "bajaEmailEn" TIMESTAMP(3),
    "bajaWhatsappEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Envio" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "canal" "Canal" NOT NULL,
    "destino" "Destino" NOT NULL,
    "estado" "EstadoEnvio" NOT NULL,
    "link" TEXT NOT NULL,
    "asunto" TEXT,
    "mensaje" TEXT NOT NULL,
    "programadoPara" TIMESTAMP(3) NOT NULL,
    "enviadoEn" TIMESTAMP(3),
    "error" TEXT,
    "idExterno" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Envio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TokenResena" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "venceEn" TIMESTAMP(3) NOT NULL,
    "usadoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TokenResena_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Resena" (
    "id" TEXT NOT NULL,
    "tokenId" TEXT NOT NULL,
    "nombreVisible" TEXT,
    "estrellas" INTEGER NOT NULL,
    "comentario" TEXT,
    "estado" "EstadoResena" NOT NULL DEFAULT 'PENDIENTE',
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Resena_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Config" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "empresa" TEXT NOT NULL DEFAULT 'Imagen Visual',
    "linkGoogle" TEXT NOT NULL DEFAULT '',
    "plantillaWhatsapp" TEXT NOT NULL DEFAULT 'Hola {nombre}, ¿cómo estás? Queríamos saber si quedaste satisfecho con nuestro servicio. Si es así, dejanos una reseña en {link}

Si no querés recibir más mensajes, respondé BAJA.',
    "asuntoEmail" TEXT NOT NULL DEFAULT '¿Cómo te fue con {empresa}?',
    "plantillaEmail" TEXT NOT NULL DEFAULT 'Hola {nombre}, ¿cómo estás?

Queríamos saber si quedaste satisfecho con nuestro servicio. Si es así, dejanos una reseña en {link}

¡Gracias!
{empresa}',
    "diasDemora" INTEGER NOT NULL DEFAULT 0,
    "horaDesde" INTEGER NOT NULL DEFAULT 9,
    "horaHasta" INTEGER NOT NULL DEFAULT 20,
    "diasVenceToken" INTEGER NOT NULL DEFAULT 30,

    CONSTRAINT "Config_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Cliente_tokenBaja_key" ON "Cliente"("tokenBaja");

-- CreateIndex
CREATE INDEX "Envio_estado_programadoPara_idx" ON "Envio"("estado", "programadoPara");

-- CreateIndex
CREATE UNIQUE INDEX "TokenResena_token_key" ON "TokenResena"("token");

-- CreateIndex
CREATE UNIQUE INDEX "Resena_tokenId_key" ON "Resena"("tokenId");

-- AddForeignKey
ALTER TABLE "Envio" ADD CONSTRAINT "Envio_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TokenResena" ADD CONSTRAINT "TokenResena_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resena" ADD CONSTRAINT "Resena_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "TokenResena"("id") ON DELETE CASCADE ON UPDATE CASCADE;
