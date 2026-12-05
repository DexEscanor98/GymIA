-- Agregar bandera isSuperAdmin en User (dueños del sistema GymIA)
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false;

-- Vista en español para listar Super Admins registrados en base de datos
DROP VIEW IF EXISTS vista_super_admins;
CREATE VIEW vista_super_admins AS
SELECT
  u."id" AS id_usuario,
  u."publicId" AS id_publico,
  u."name" AS nombre,
  u."email" AS correo,
  u."username" AS usuario,
  u."createdAt" AS creado_en
FROM "User" u
WHERE u."isSuperAdmin" = true;
