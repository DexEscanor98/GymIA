UPDATE "AthleteProfile"
SET "experienceLevel" = CASE "experienceLevel"
  WHEN 'BEGINNER' THEN 'Principiante'
  WHEN 'INTERMEDIATE' THEN 'Intermedio'
  WHEN 'ADVANCED' THEN 'Avanzado'
  ELSE "experienceLevel"
END;

ALTER TABLE "AthleteProfile"
  ALTER COLUMN "experienceLevel" SET DEFAULT 'Intermedio';

CREATE OR REPLACE VIEW "vista_usuarios" AS
SELECT
  u."id",
  u."publicId" AS "id_permanente",
  u."username" AS "usuario",
  u."usernameChanges" AS "cambios_usuario",
  u."name" AS "nombre",
  u."email" AS "correo",
  u."emailVerified" AS "correo_verificado",
  u."phoneNumber" AS "telefono",
  u."phoneNumberVerified" AS "telefono_verificado",
  u."createdAt" AS "creado_el"
FROM "User" u;

CREATE OR REPLACE VIEW "vista_perfiles_atletas" AS
SELECT
  p."id",
  u."name" AS "nombre",
  u."username" AS "usuario",
  u."email" AS "correo",
  p."publicId" AS "id_permanente",
  p."goal" AS "objetivo",
  p."experienceLevel" AS "nivel_experiencia",
  p."weightKg" AS "peso_kg",
  p."heightCm" AS "estatura_cm",
  p."dailyCalories" AS "calorias_diarias",
  p."proteinGrams" AS "proteina_g",
  p."carbsGrams" AS "carbohidratos_g",
  p."fatGrams" AS "grasas_g",
  p."waterGoalMl" AS "meta_agua_ml",
  p."waterMlToday" AS "agua_hoy_ml",
  p."birthDate" AS "fecha_nacimiento",
  p."gender" AS "genero",
  p."bloodType" AS "tipo_sangre",
  p."allergies" AS "alergias",
  p."medicalConditions" AS "condiciones_medicas_discapacidad",
  p."emergencyContactName" AS "contacto_emergencia",
  p."emergencyContactPhone" AS "telefono_emergencia",
  p."dietPlan" AS "plan_alimentacion",
  p."customGymName" AS "gimnasio_propio",
  p."customGymRenewalDate" AS "fecha_pago_gimnasio_propio",
  p."personalPlan" AS "plan_personal",
  p."createdAt" AS "creado_el"
FROM "AthleteProfile" p
JOIN "User" u ON u."id" = p."userId";

CREATE OR REPLACE VIEW "vista_gimnasios" AS
SELECT
  t."id",
  t."publicId" AS "id_gimnasio",
  t."name" AS "nombre",
  t."slug" AS "identificador",
  t."timezone" AS "zona_horaria",
  t."saasPlan" AS "plan_saas",
  t."capacity" AS "capacidad_maxima",
  t."comfortableCapacity" AS "capacidad_comoda",
  t."createdAt" AS "creado_el"
FROM "Tenant" t;

CREATE OR REPLACE VIEW "vista_clientes" AS
SELECT
  m."id",
  t."name" AS "gimnasio",
  m."accessCode" AS "codigo_corto",
  m."name" AS "nombre",
  m."email" AS "correo",
  m."phone" AS "telefono",
  u."username" AS "usuario",
  u."publicId" AS "id_permanente",
  m."createdAt" AS "creado_el"
FROM "Member" m
JOIN "Tenant" t ON t."id" = m."tenantId"
LEFT JOIN "User" u ON u."id" = m."userId";

CREATE OR REPLACE VIEW "vista_membresias" AS
SELECT
  ms."id",
  t."name" AS "gimnasio",
  m."name" AS "cliente",
  m."accessCode" AS "codigo_corto",
  ms."planName" AS "plan",
  ms."status" AS "estado",
  ms."paid" AS "pagada",
  ms."startsAt" AS "inicio",
  ms."endsAt" AS "vencimiento"
FROM "Membership" ms
JOIN "Member" m ON m."id" = ms."memberId"
JOIN "Tenant" t ON t."id" = ms."tenantId";

CREATE OR REPLACE VIEW "vista_visitas" AS
SELECT
  v."id",
  t."name" AS "gimnasio",
  b."name" AS "sucursal",
  m."name" AS "cliente",
  m."accessCode" AS "codigo_corto",
  v."enteredAt" AS "entrada",
  v."exitedAt" AS "salida",
  v."automaticExit" AS "salida_automatica"
FROM "Visit" v
JOIN "Member" m ON m."id" = v."memberId"
JOIN "Tenant" t ON t."id" = v."tenantId"
JOIN "Branch" b ON b."id" = v."branchId";

CREATE OR REPLACE VIEW "vista_rutinas" AS
SELECT
  r."id",
  u."name" AS "usuario_nombre",
  u."username" AS "usuario",
  r."title" AS "titulo",
  r."details" AS "detalles",
  r."exercises" AS "ejercicios",
  r."updatedAt" AS "actualizado_el"
FROM "AthleteRoutine" r
JOIN "AthleteProfile" p ON p."id" = r."profileId"
JOIN "User" u ON u."id" = p."userId";

CREATE OR REPLACE VIEW "vista_entrenamientos" AS
SELECT
  w."id",
  u."name" AS "usuario_nombre",
  w."title" AS "titulo",
  w."startsAt" AS "fecha_hora",
  w."durationMinutes" AS "duracion_min",
  w."notes" AS "notas",
  w."completedAt" AS "completado_el"
FROM "AthleteWorkout" w
JOIN "AthleteProfile" p ON p."id" = w."profileId"
JOIN "User" u ON u."id" = p."userId";

CREATE OR REPLACE VIEW "vista_comidas" AS
SELECT
  c."id",
  u."name" AS "usuario_nombre",
  c."eatenAt" AS "fecha_hora",
  c."mealName" AS "comida",
  c."foods" AS "alimentos",
  c."calories" AS "calorias",
  c."proteinGrams" AS "proteina_g",
  c."carbsGrams" AS "carbohidratos_g",
  c."fatGrams" AS "grasas_g"
FROM "AthleteMeal" c
JOIN "AthleteProfile" p ON p."id" = c."profileId"
JOIN "User" u ON u."id" = p."userId";

CREATE OR REPLACE VIEW "vista_asistencias_personales" AS
SELECT
  ck."id",
  u."name" AS "usuario_nombre",
  ck."gymName" AS "gimnasio",
  ck."note" AS "nota",
  ck."checkedAt" AS "fecha_visita"
FROM "AthleteCheckin" ck
JOIN "AthleteProfile" p ON p."id" = ck."profileId"
JOIN "User" u ON u."id" = p."userId";
