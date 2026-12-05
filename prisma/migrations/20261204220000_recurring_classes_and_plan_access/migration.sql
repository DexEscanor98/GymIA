-- Plan & Membership: flag para indicar si incluye clases grupales
ALTER TABLE "Plan"
  ADD COLUMN IF NOT EXISTS "groupClasses" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Membership"
  ADD COLUMN IF NOT EXISTS "groupClasses" BOOLEAN NOT NULL DEFAULT false;

-- GroupClass: horario fijo recurrente + control de acceso por membresía/paquete
ALTER TABLE "GroupClass"
  ALTER COLUMN "startsAt" SET DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS "recurrenceDays" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "scheduleTime" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "accessMode" TEXT NOT NULL DEFAULT 'INCLUDED_IN_PLAN',
  ADD COLUMN IF NOT EXISTS "allowedPlanIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Actualizar vista en español de clases grupales (DROP previo requerido por PostgreSQL al cambiar orden/columnas)
DROP VIEW IF EXISTS vista_clases_grupales;
CREATE VIEW vista_clases_grupales AS
SELECT
  c."id" AS id_clase,
  t."name" AS gimnasio,
  c."title" AS titulo,
  c."room" AS salon,
  c."recurrenceDays" AS dias_fijos,
  c."scheduleTime" AS hora_fija,
  c."startsAt" AS inicia_en,
  c."durationMinutes" AS duracion_minutos,
  c."capacity" AS cupo_maximo,
  c."accessMode" AS modo_acceso,
  c."cancelledAt" AS cancelada_en,
  c."createdAt" AS creada_en
FROM "GroupClass" c
JOIN "Tenant" t ON t."id" = c."tenantId";
