-- Ya no se pregunta si el cliente aceptó WhatsApp: todos quedan habilitados.
-- Para no escribirle a alguien se usa "Bajas" en su ficha.
ALTER TABLE "Cliente" ALTER COLUMN "aceptaWhatsapp" SET DEFAULT true;
UPDATE "Cliente" SET "aceptaWhatsapp" = true WHERE "aceptaWhatsapp" = false;
