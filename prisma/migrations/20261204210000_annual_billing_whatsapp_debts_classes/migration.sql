-- AlterTable Tenant: WhatsApp templates & future API configuration
ALTER TABLE "Tenant"
  ADD COLUMN IF NOT EXISTS "whatsappMode" TEXT NOT NULL DEFAULT 'FREE_LINK',
  ADD COLUMN IF NOT EXISTS "whatsappApiProvider" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "whatsappApiUrl" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "whatsappApiToken" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "whatsappTemplateExpiring" TEXT NOT NULL DEFAULT 'Hola {nombre}, te recordamos que tu membresía en {gym} vence en {dias} día(s) ({vence}). ¡Te esperamos para renovar!',
  ADD COLUMN IF NOT EXISTS "whatsappTemplateExpired" TEXT NOT NULL DEFAULT 'Hola {nombre}, tu membresía en {gym} venció el {vence}. Renueva en recepción y sigue entrenando con todo.',
  ADD COLUMN IF NOT EXISTS "whatsappTemplateWelcome" TEXT NOT NULL DEFAULT '¡Bienvenido a {gym}, {nombre}! Ya puedes entrar con tu código {codigo} o tu usuario @{usuario}.',
  ADD COLUMN IF NOT EXISTS "whatsappTemplateDebt" TEXT NOT NULL DEFAULT 'Hola {nombre}, tienes un saldo pendiente de {adeudo} en {gym}. Puedes abonarlo cuando gustes en recepción.';

-- AlterTable SaasSubscription & AthleteSubscription: billingInterval (MONTHLY / ANNUAL)
ALTER TABLE "SaasSubscription"
  ADD COLUMN IF NOT EXISTS "billingInterval" TEXT NOT NULL DEFAULT 'MONTHLY';

ALTER TABLE "AthleteSubscription"
  ADD COLUMN IF NOT EXISTS "billingInterval" TEXT NOT NULL DEFAULT 'MONTHLY';

-- AlterTable Member: last WhatsApp reminder timestamp
ALTER TABLE "Member"
  ADD COLUMN IF NOT EXISTS "lastWhatsappSentAt" TIMESTAMP(3);

-- AlterTable Membership: partial payments / debt tracking
ALTER TABLE "Membership"
  ADD COLUMN IF NOT EXISTS "priceCents" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "paidCents" INTEGER NOT NULL DEFAULT 0;

-- CreateTable GroupClass
CREATE TABLE IF NOT EXISTS "GroupClass" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "trainerId" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "room" TEXT,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "durationMinutes" INTEGER NOT NULL DEFAULT 60,
  "capacity" INTEGER NOT NULL DEFAULT 20,
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "GroupClass_pkey" PRIMARY KEY ("id")
);

-- CreateTable GroupClassBooking
CREATE TABLE IF NOT EXISTS "GroupClassBooking" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'BOOKED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "GroupClassBooking_pkey" PRIMARY KEY ("id")
);

-- Indexes & Foreign Keys
CREATE INDEX IF NOT EXISTS "GroupClass_tenantId_startsAt_idx" ON "GroupClass"("tenantId", "startsAt");
CREATE UNIQUE INDEX IF NOT EXISTS "GroupClassBooking_classId_memberId_key" ON "GroupClassBooking"("classId", "memberId");
CREATE INDEX IF NOT EXISTS "GroupClassBooking_tenantId_memberId_idx" ON "GroupClassBooking"("tenantId", "memberId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupClass_tenantId_fkey') THEN
    ALTER TABLE "GroupClass" ADD CONSTRAINT "GroupClass_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupClassBooking_classId_fkey') THEN
    ALTER TABLE "GroupClassBooking" ADD CONSTRAINT "GroupClassBooking_classId_fkey" FOREIGN KEY ("classId") REFERENCES "GroupClass"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupClassBooking_memberId_fkey') THEN
    ALTER TABLE "GroupClassBooking" ADD CONSTRAINT "GroupClassBooking_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Vistas en español para clases grupales y reservas
CREATE OR REPLACE VIEW vista_clases_grupales AS
SELECT
  c."id" AS id_clase,
  t."name" AS gimnasio,
  c."title" AS titulo,
  c."room" AS salon,
  c."startsAt" AS inicia_en,
  c."durationMinutes" AS duracion_minutos,
  c."capacity" AS cupo_maximo,
  c."cancelledAt" AS cancelada_en,
  c."createdAt" AS creada_en
FROM "GroupClass" c
JOIN "Tenant" t ON t."id" = c."tenantId";

CREATE OR REPLACE VIEW vista_reservas_clases AS
SELECT
  b."id" AS id_reserva,
  t."name" AS gimnasio,
  c."title" AS clase,
  m."name" AS cliente,
  b."status" AS estado,
  b."createdAt" AS reservada_en
FROM "GroupClassBooking" b
JOIN "GroupClass" c ON c."id" = b."classId"
JOIN "Member" m ON m."id" = b."memberId"
JOIN "Tenant" t ON t."id" = b."tenantId";
