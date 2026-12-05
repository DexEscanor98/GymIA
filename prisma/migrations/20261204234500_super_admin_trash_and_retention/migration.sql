-- Papelera de 30 días para Usuarios y Gimnasios (soft delete)
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deletedReason" TEXT;

ALTER TABLE "Tenant"
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deletedReason" TEXT;

CREATE INDEX IF NOT EXISTS "User_deletedAt_idx" ON "User"("deletedAt");
CREATE INDEX IF NOT EXISTS "Tenant_deletedAt_idx" ON "Tenant"("deletedAt");

-- Vista en español para revisar la papelera de 30 días
DROP VIEW IF EXISTS vista_papelera;
CREATE VIEW vista_papelera AS
SELECT
  'USUARIO' AS tipo,
  u."id" AS id_registro,
  u."publicId" AS id_publico,
  u."name" AS nombre,
  u."email" AS detalle,
  u."deletedAt" AS enviado_a_papelera_en,
  u."deletedAt" + INTERVAL '30 days' AS eliminacion_definitiva_en,
  u."deletedReason" AS motivo
FROM "User" u
WHERE u."deletedAt" IS NOT NULL
UNION ALL
SELECT
  'GIMNASIO' AS tipo,
  t."id" AS id_registro,
  t."publicId" AS id_publico,
  t."name" AS nombre,
  t."slug" AS detalle,
  t."deletedAt" AS enviado_a_papelera_en,
  t."deletedAt" + INTERVAL '30 days' AS eliminacion_definitiva_en,
  t."deletedReason" AS motivo
FROM "Tenant" t
WHERE t."deletedAt" IS NOT NULL;
