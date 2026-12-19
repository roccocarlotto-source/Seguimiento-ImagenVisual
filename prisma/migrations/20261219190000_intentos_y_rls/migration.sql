-- CreateTable
CREATE TABLE "IntentoLogin" (
    "clave" TEXT NOT NULL,
    "fallidos" INTEGER NOT NULL DEFAULT 0,
    "primeroEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "bloqueadoHasta" TIMESTAMP(3),

    CONSTRAINT "IntentoLogin_pkey" PRIMARY KEY ("clave")
);


-- Seguridad: Supabase expone las tablas del esquema "public" por su API
-- (PostgREST). Con RLS activado y sin políticas, esa API no puede leer ni
-- escribir nada. La app entra como dueña de las tablas, así que no la afecta.
ALTER TABLE "Cliente" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Envio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TokenResena" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Resena" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Config" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Usuario" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "IntentoLogin" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
