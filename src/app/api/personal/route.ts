import { headers } from 'next/headers';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { Prisma } from '@/generated/prisma/client';
import { AppError, DAY_MS, ensure, memberCanJoinClass, membershipState, openStatus } from '@/lib/domain';
import {
  expiringWarning,
  isValidUsername,
  membershipDaysLeft,
  normalizeUsername,
} from '@/lib/access-codes';
import { effectivePlan, planInfo } from '@/lib/saas-plans';
import { errorResponse, json, readBody, sameOrigin } from '@/server/http';

const exerciseSchema = z.object({
  name: z.string().trim().min(1).max(80),
  sets: z.coerce.number().int().min(1).max(30),
  reps: z.string().trim().min(1).max(30),
  weightKg: z.preprocess(
    (v) => (v === '' || v == null ? null : Number(v)),
    z.number().min(0).max(1000).nullable().optional(),
  ),
  restSeconds: z.coerce.number().int().min(0).max(600).optional().default(90),
});

async function ownedProfile() {
  const session = await auth.api.getSession({ headers: await headers() });
  ensure(session, 'Inicia sesión para continuar.', 401);
  const user = await db.user.findUniqueOrThrow({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      phoneNumber: true,
      publicId: true,
      username: true,
      usernameChanges: true,
      image: true,
      emailVerified: true,
      phoneNumberVerified: true,
      createdAt: true,
    },
  });
  const profile = await db.athleteProfile.upsert({
    where: { userId: session.user.id },
    create: { userId: session.user.id, publicId: user.publicId },
    update: {},
  });
  return { session, user, profile };
}

function buildSmartCoachAnswer(params: {
  question: string;
  goal: string;
  weightKg: number | null;
  heightCm: number | null;
  dailyCalories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  todayTotals: { calories: number; protein: number; carbs: number; fat: number };
  routines: { title: string }[];
  weekWorkouts: number;
  weekCheckins: number;
}) {
  const q = params.question;
  if (/lesi[oó]n|dolor|m[eé]dic|enferm|embaraz|mareo|desmay/i.test(q)) {
    return 'No puedo valorar síntomas ni sustituir a un profesional de salud. Si sientes dolor agudo, mareo o lesión, detén el ejercicio y consulta a un médico o fisioterapeuta. Cuando estés listo para retomar, puedo ayudarte a organizar progresiones suaves.';
  }

  const remCal = Math.max(0, params.dailyCalories - params.todayTotals.calories);
  const remProt = Math.max(0, params.proteinGrams - params.todayTotals.protein);
  const remCarbs = Math.max(0, params.carbsGrams - params.todayTotals.carbs);
  const remFat = Math.max(0, params.fatGrams - params.todayTotals.fat);

  if (/falta|hoy|cu[aá]nto.*llevo|resumen|restante/i.test(q)) {
    return (
      `Hoy llevas ${params.todayTotals.calories} / ${params.dailyCalories} kcal (${params.todayTotals.protein}g P · ${params.todayTotals.carbs}g C · ${params.todayTotals.fat}g G).\n` +
      `Te faltan aprox. ${remCal} kcal, ${remProt}g de proteína, ${remCarbs}g de carbohidratos y ${remFat}g de grasas.\n` +
      `Esta semana llevas ${params.weekWorkouts} entrenamiento(s) completado(s) y ${params.weekCheckins} check-in(s) en gym.`
    );
  }

  if (/calcul|recomend|macro|prote[ií]na|calor[ií]a|dieta|comida|nutri|bajar|subir|volumen|defin/i.test(q)) {
    if (params.weightKg && params.heightCm) {
      const bmi = params.weightKg / ((params.heightCm / 100) * (params.heightCm / 100));
      const maintenance = Math.round(params.weightKg * 31);
      const isCut = /bajar|defin|perder|grasa|cortar/i.test(`${q} ${params.goal}`);
      const isBulk = /subir|volumen|masa|m[uú]sculo|ganar/i.test(`${q} ${params.goal}`);
      const suggestedCal = isCut
        ? Math.max(1300, maintenance - 400)
        : isBulk
          ? maintenance + 300
          : maintenance;
      const suggestedProt = Math.round(params.weightKg * (isCut ? 2.0 : 1.8));
      const suggestedFat = Math.round(params.weightKg * 0.85);
      const suggestedCarbs = Math.max(
        60,
        Math.round((suggestedCal - suggestedProt * 4 - suggestedFat * 9) / 4),
      );
      return (
        `Con tus medidas (${params.weightKg} kg, ${params.heightCm} cm · IMC orientativo ${bmi.toFixed(1)}) y objetivo "${params.goal}":\n` +
        `• Estimación sugerida: ~${suggestedCal} kcal/día · ${suggestedProt}g proteína · ${suggestedCarbs}g carbos · ${suggestedFat}g grasas.\n` +
        `• Tu meta guardada hoy es ${params.dailyCalories} kcal (${params.proteinGrams}g P) y te faltan ${remProt}g de proteína hoy.\n` +
        `Puedes ajustar estas metas en tu pestaña Perfil y validarlas con un nutriólogo.`
      );
    }
    return (
      `Tu meta actual es ${params.dailyCalories} kcal (${params.proteinGrams}g proteína, ${params.carbsGrams}g carbos, ${params.fatGrams}g grasas) y hoy llevas ${params.todayTotals.calories} kcal (${params.todayTotals.protein}g proteína).\n` +
      `Tip: guarda tu peso y estatura en Perfil para calcular tus calorías y proteína sugeridas automáticamente.`
    );
  }

  if (/rutina|ejercicio|entren|m[uú]sculo|serie|repetici|push|pull|pierna|pecho|espalda|semana/i.test(q)) {
    const routineSummary = params.routines.length
      ? `Tienes ${params.routines.length} rutina(s) guardada(s): ${params.routines
          .slice(0, 4)
          .map((r) => r.title)
          .join(', ')}.`
      : 'Todavía no tienes rutinas guardadas en la pestaña Entrenar.';
    return (
      `${routineSummary}\n` +
      `Estructura recomendada para progresar:\n` +
      `• 3 a 4 días: Torso / Pierna o Empuje / Jalón / Pierna.\n` +
      `• 3–4 series de 6–12 repeticiones por ejercicio principal, descansando 90–120 s (usa el cronómetro en Entrenar).\n` +
      `• Sube 2.5 kg o 1–2 repeticiones cuando completes todas tus series con buena técnica.\n` +
      `Esta semana llevas ${params.weekWorkouts} sesión(es) completada(s).`
    );
  }

  return (
    `Hola, aquí tienes tu pulso actual:\n` +
    `• Objetivo: ${params.goal}\n` +
    `• Hoy: ${params.todayTotals.calories}/${params.dailyCalories} kcal · ${params.todayTotals.protein}/${params.proteinGrams}g proteína\n` +
    `• Semana: ${params.weekWorkouts} entreno(s) y ${params.weekCheckins} visita(s) al gym\n` +
    `Pregúntame cuánto te falta de macros hoy, cómo calcular tus calorías recomendadas o cómo estructurar tu rutina.`
  );
}

export async function GET() {
  try {
    const { session, user, profile } = await ownedProfile();
    if (profile.personalPlan === 'COACH') {
      const active = await db.athleteSubscription.findFirst({
        where: {
          profileId: profile.id,
          status: { in: ['ACTIVE', 'CANCELLED'] },
          currentPeriodEnd: { gt: new Date() },
        },
      });
      if (!active)
        await db.athleteProfile.update({
          where: { id: profile.id },
          data: { personalPlan: 'FREE' },
        });
    }
    const [
      notes,
      routines,
      workouts,
      meals,
      checkins,
      weightLogs,
      messages,
      requests,
      subscription,
      gymLinks,
      appNotifications,
    ] = await Promise.all([
      db.athleteNote.findMany({
        where: { profileId: profile.id },
        orderBy: { updatedAt: 'desc' },
        take: 40,
      }),
      db.athleteRoutine.findMany({
        where: { profileId: profile.id },
        orderBy: { updatedAt: 'desc' },
      }),
      db.athleteWorkout.findMany({
        where: { profileId: profile.id },
        orderBy: { startsAt: 'desc' },
        take: profile.personalPlan === 'COACH' ? 300 : 40,
      }),
      db.athleteMeal.findMany({
        where: {
          profileId: profile.id,
          eatenAt: {
            gte: new Date(Date.now() - (profile.personalPlan === 'COACH' ? 90 : 14) * DAY_MS),
          },
        },
        orderBy: { eatenAt: 'desc' },
      }),
      db.athleteCheckin.findMany({
        where: { profileId: profile.id },
        orderBy: { checkedAt: 'desc' },
        take: 60,
      }),
      db.athleteWeightLog.findMany({
        where: { profileId: profile.id },
        orderBy: { loggedAt: 'desc' },
        take: 30,
      }),
      db.coachMessage.findMany({
        where: { profileId: profile.id },
        orderBy: { createdAt: 'asc' },
        take: 30,
      }),
      db.nutritionistRequest.findMany({
        where: { profileId: profile.id },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      db.athleteSubscription.findFirst({
        where: { profileId: profile.id },
        orderBy: { createdAt: 'desc' },
      }),
      db.access.findMany({
        where: { userId: session.user.id, active: true },
        select: {
          role: true,
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true,
              color: true,
              timezone: true,
              capacity: true,
              comfortableCapacity: true,
              saasPlan: true,
              subscriptionExpiresAt: true,
            },
          },
        },
      }),
      db.appNotification.findMany({
        where: { userId: session.user.id, tenantId: null, readAt: null },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    // Load linked gym details for gyms where this user is a registered member
    const linkedTenantIds = gymLinks.map((g) => g.tenant.id);
    const linkedGyms = linkedTenantIds.length
      ? await Promise.all(
          gymLinks.map(async (link) => {
            const tenant = link.tenant;
            const member = await db.member.findFirst({
              where: { tenantId: tenant.id, userId: session.user.id },
              include: { memberships: { orderBy: { endsAt: 'desc' } } },
            });
            if (!member) return null;
            const activePlan = effectivePlan(tenant.saasPlan, tenant.subscriptionExpiresAt);
            const hasAvailability = planInfo(activePlan).paidFeatures;
            const [
              branches,
              schedules,
              exceptions,
              occupancyCount,
              appointments,
              gymNotifications,
              groupClasses,
              gymPlans,
            ] =
              await Promise.all([
                db.branch.findMany({
                  where: { tenantId: tenant.id },
                  select: { id: true, name: true },
                }),
                db.schedule.findMany({
                  where: { tenantId: tenant.id },
                  orderBy: { weekday: 'asc' },
                }),
                db.scheduleException.findMany({
                  where: { tenantId: tenant.id },
                  orderBy: { date: 'desc' },
                  take: 30,
                }),
                hasAvailability
                  ? db.visit.count({ where: { tenantId: tenant.id, exitedAt: null } })
                  : Promise.resolve(null),
                db.appointment.findMany({
                  where: { tenantId: tenant.id, memberId: member.id },
                  orderBy: { startsAt: 'desc' },
                  take: 20,
                }),
                hasAvailability
                  ? db.notification.findMany({
                      where: { tenantId: tenant.id, memberId: member.id },
                      orderBy: { createdAt: 'desc' },
                      take: 15,
                    })
                  : Promise.resolve([]),
                db.groupClass.findMany({
                  where: {
                    tenantId: tenant.id,
                    cancelledAt: null,
                    OR: [
                      { recurrenceDays: { isEmpty: false } },
                      { startsAt: { gte: new Date(Date.now() - 2 * 3600_000) } },
                    ],
                  },
                  include: {
                    bookings: {
                      where: { status: { not: 'CANCELLED' } },
                      select: { id: true, memberId: true, status: true },
                    },
                  },
                  orderBy: [{ scheduleTime: 'asc' }, { startsAt: 'asc' }],
                  take: 40,
                }),
                db.plan.findMany({
                  where: { tenantId: tenant.id, active: true },
                  select: { id: true, name: true, groupClasses: true },
                }),
              ]);
            const firstBranchId = branches[0]?.id;
            const currentOpen = firstBranchId
              ? openStatus(
                  schedules.filter((s) => s.branchId === firstBranchId),
                  exceptions.filter((e) => e.branchId === firstBranchId),
                  tenant.timezone,
                )
              : { open: false, label: 'Horario sin configurar' };
            const now = new Date();
            return {
              tenantId: tenant.id,
              tenantName: tenant.name,
              tenantColor: tenant.color,
              timezone: tenant.timezone,
              role: link.role,
              memberId: member.id,
              memberName: member.name,
              accessCode: member.accessCode,
              qrToken: member.qrToken,
              branches,
              openStatus: currentOpen,
              occupancy: occupancyCount,
              capacity: tenant.capacity,
              comfortableCapacity: tenant.comfortableCapacity,
              memberships: member.memberships.map((m) => {
                const displayStatus = membershipState(m, now);
                const daysLeft = membershipDaysLeft(m.endsAt, now);
                return {
                  id: m.id,
                  planName: m.planName,
                  startsAt: m.startsAt,
                  endsAt: m.endsAt,
                  status: m.status,
                  displayStatus,
                  daysLeft,
                  debtCents:
                    m.status !== 'CANCELLED' && m.priceCents > m.paidCents
                      ? m.priceCents - m.paidCents
                      : 0,
                  warning: displayStatus === 'Activa' ? expiringWarning(daysLeft) : null,
                  remainingMs: m.remainingMs ? m.remainingMs.toString() : null,
                };
              }),
              groupClasses: groupClasses.map((gc) => {
                const eligibility = memberCanJoinClass(gc, member.memberships, now);
                const matchingPlanNames =
                  gc.accessMode === 'ANY_ACTIVE'
                    ? ['Cualquier membresía activa']
                    : gymPlans
                        .filter(
                          (p) =>
                            gc.allowedPlanIds.includes(p.id) ||
                            (gc.accessMode === 'INCLUDED_IN_PLAN' && p.groupClasses),
                        )
                        .map((p) => p.name);
                return {
                  id: gc.id,
                  title: gc.title,
                  description: gc.description,
                  room: gc.room,
                  startsAt: gc.startsAt,
                  recurrenceDays: gc.recurrenceDays,
                  scheduleTime: gc.scheduleTime,
                  durationMinutes: gc.durationMinutes,
                  capacity: gc.capacity,
                  accessMode: gc.accessMode,
                  includedInPlans: matchingPlanNames,
                  canJoin: eligibility.allowed,
                  blockReason: eligibility.reason || null,
                  bookedCount: gc.bookings.length,
                  myBooked: gc.bookings.some((b) => b.memberId === member.id),
                };
              }),
              appointments: appointments.map((a) => ({
                id: a.id,
                startsAt: a.startsAt,
                endsAt: a.endsAt,
                status: a.status,
                rating: a.rating,
              })),
              notifications: gymNotifications,
            };
          }),
        )
      : [];

    // Load real gym check-ins/outs (Visit records) across all gyms linked to this user
    const userMemberships = await db.member.findMany({
      where: { userId: session.user.id },
      select: { id: true, tenantId: true, tenant: { select: { name: true } } },
    });
    const rawGymVisits = userMemberships.length
      ? await db.visit.findMany({
          where: { memberId: { in: userMemberships.map((m) => m.id) } },
          orderBy: { enteredAt: 'desc' },
          take: 60,
        })
      : [];
    const visitBranchIds = Array.from(new Set(rawGymVisits.map((v) => v.branchId)));
    const visitBranches = visitBranchIds.length
      ? await db.branch.findMany({
          where: { id: { in: visitBranchIds } },
          select: { id: true, name: true },
        })
      : [];
    const tenantNameByMember = new Map(userMemberships.map((m) => [m.id, m.tenant.name]));
    const branchNameById = new Map(visitBranches.map((b) => [b.id, b.name]));
    const gymVisits = rawGymVisits.map((v) => ({
      id: v.id,
      gymName: tenantNameByMember.get(v.memberId) || 'Mi gimnasio',
      branchName: branchNameById.get(v.branchId) || '',
      enteredAt: v.enteredAt,
      exitedAt: v.exitedAt,
      durationMinutes: v.exitedAt
        ? Math.max(1, Math.round((v.exitedAt.getTime() - v.enteredAt.getTime()) / 60_000))
        : null,
    }));

    const freshProfile =
      profile.personalPlan === 'COACH' &&
      (!subscription ||
        !['ACTIVE', 'CANCELLED'].includes(subscription.status) ||
        (subscription.currentPeriodEnd && subscription.currentPeriodEnd <= new Date()))
        ? { ...profile, personalPlan: 'FREE' as const }
        : profile;

    const todayStr = new Date().toISOString().slice(0, 10);
    const waterMlToday = profile.waterLoggedDay === todayStr ? profile.waterMlToday : 0;

    return json({
      user: {
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        publicId: user.publicId,
        username: user.username,
        usernameChanges: user.usernameChanges,
        canChangeUsername: !user.username || user.usernameChanges < 1,
        image: user.image,
        emailVerified: user.emailVerified,
        phoneNumberVerified: user.phoneNumberVerified,
        createdAt: user.createdAt,
      },
      profile: { ...freshProfile, waterMlToday },
      notes,
      routines,
      workouts,
      meals,
      checkins,
      gymVisits,
      weightLogs,
      messages,
      requests,
      subscription,
      gymLinks: gymLinks.map((g) => ({
        role: g.role,
        tenant: { id: g.tenant.id, name: g.tenant.name, slug: g.tenant.slug },
      })),
      linkedGyms: linkedGyms.filter(Boolean),
      appNotifications,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const { session, user, profile } = await ownedProfile();
    const body = (await readBody(request)) as { action?: string; [key: string]: unknown };

    if (body.action === 'username.check') {
      const raw = String(body.username || '');
      const normalized = normalizeUsername(raw);
      if (!normalized || !isValidUsername(normalized)) {
        return json({
          available: false,
          isCurrent: false,
          normalized,
          reason: 'Usa 3 a 24 caracteres: letras minúsculas, números, punto, guion o guion bajo.',
        });
      }
      const existing = await db.user.findFirst({
        where: { username: { equals: normalized, mode: 'insensitive' } },
        select: { id: true },
      });
      const isCurrent = Boolean(existing && existing.id === user.id);
      const available = !existing || isCurrent;
      return json({
        available,
        isCurrent,
        normalized,
        reason: isCurrent
          ? 'Es tu @usuario actual.'
          : available
            ? `@${normalized} está disponible.`
            : `El usuario @${normalized} ya existe. Elige otro.`,
      });
    }

    if (body.action === 'username.set') {
      const raw = String(body.username || '');
      const normalized = normalizeUsername(raw);
      ensure(
        isValidUsername(normalized),
        'El @usuario debe tener entre 3 y 24 caracteres (letras, números, punto, guion o _).',
      );
      if (user.username && user.username.toLowerCase() === normalized) {
        return json({ username: user.username, message: `Tu usuario sigue siendo @${user.username}.` });
      }
      if (user.username && user.usernameChanges >= 1) {
        throw new AppError(
          'Ya utilizaste tu único cambio permitido de @usuario. Tu nombre de usuario es definitivo.',
          403,
        );
      }
      const existing = await db.user.findFirst({
        where: { username: { equals: normalized, mode: 'insensitive' } },
        select: { id: true },
      });
      ensure(
        !existing || existing.id === user.id,
        `El usuario @${normalized} ya está registrado por otra persona. Prueba otro.`,
        409,
      );
      const isModification = Boolean(user.username);
      try {
        const updated = await db.user.update({
          where: { id: user.id },
          data: {
            username: normalized,
            ...(isModification ? { usernameChanges: { increment: 1 } } : {}),
          },
          select: { username: true, usernameChanges: true },
        });
        return json({
          ...updated,
          message: isModification
            ? `Usuario actualizado a @${normalized}. Ya utilizaste tu cambio único.`
            : `Listo: tu usuario único es @${normalized}. Podrás modificarlo una sola vez si lo necesitas.`,
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new AppError(
            `El usuario @${normalized} ya está registrado por otra persona. Prueba otro.`,
            409,
          );
        }
        throw err;
      }
    }

    if (body.action === 'account.update') {
      const normalizeLevel = (raw?: string) => {
        if (!raw) return undefined;
        if (raw === 'BEGINNER' || raw === 'Principiante') return 'Principiante';
        if (raw === 'ADVANCED' || raw === 'Avanzado') return 'Avanzado';
        return 'Intermedio';
      };
      const d = z
        .object({
          name: z.string().trim().min(2).max(100),
          email: z.string().trim().email('Escribe un correo electrónico válido.').max(160).optional(),
          phoneNumber: z.string().trim().max(25).optional().default(''),
          birthDate: z
            .preprocess(
              (v) => (v === '' || v == null ? null : new Date(String(v))),
              z.date().nullable(),
            )
            .optional(),
          gender: z.string().trim().max(40).optional().default(''),
          bloodType: z.string().trim().max(10).optional().default(''),
          allergies: z.string().trim().max(500).optional().default(''),
          medicalConditions: z.string().trim().max(800).optional().default(''),
          emergencyContactName: z.string().trim().max(100).optional().default(''),
          emergencyContactPhone: z.string().trim().max(25).optional().default(''),
          experienceLevel: z.string().trim().max(30).optional(),
        })
        .parse(body);

      const cleanPhone = d.phoneNumber ? d.phoneNumber.replace(/[\s()-]/g, '') : null;
      if (cleanPhone && !/^\+?[0-9]{7,15}$/.test(cleanPhone)) {
        throw new AppError('Escribe un teléfono válido (ej. +52 55 1234 5678).');
      }

      const cleanEmail = d.email ? d.email.toLowerCase() : user.email;
      const emailChanged = cleanEmail !== user.email.toLowerCase();
      if (emailChanged) {
        const clash = await db.user.findFirst({
          where: { email: { equals: cleanEmail, mode: 'insensitive' }, id: { not: user.id } },
          select: { id: true },
        });
        ensure(!clash, 'Ese correo electrónico ya está registrado en otra cuenta.', 409);
      }

      try {
        await db.user.update({
          where: { id: user.id },
          data: {
            name: d.name,
            email: cleanEmail,
            ...(emailChanged ? { emailVerified: false } : {}),
            phoneNumber: cleanPhone,
          },
        });
        if (emailChanged || d.name !== user.name || cleanPhone !== user.phoneNumber) {
          await db.member.updateMany({
            where: { userId: user.id },
            data: {
              name: d.name,
              email: cleanEmail,
              ...(cleanPhone ? { phone: cleanPhone } : {}),
            },
          });
        }
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new AppError('Ese correo electrónico ya está registrado en otra cuenta.', 409);
        }
        throw err;
      }

      const normalizedLevel = normalizeLevel(d.experienceLevel);
      const updatedProfile = await db.athleteProfile.update({
        where: { id: profile.id },
        data: {
          ...(d.birthDate !== undefined ? { birthDate: d.birthDate } : {}),
          gender: d.gender,
          bloodType: d.bloodType,
          allergies: d.allergies,
          medicalConditions: d.medicalConditions,
          emergencyContactName: d.emergencyContactName,
          emergencyContactPhone: d.emergencyContactPhone,
          ...(normalizedLevel ? { experienceLevel: normalizedLevel } : {}),
        },
      });
      return json({
        profile: updatedProfile,
        message: emailChanged
          ? 'Datos y nuevo correo guardados. Usa tu nuevo correo en el próximo inicio de sesión.'
          : 'Datos personales y ficha médica guardados.',
      });
    }

    if (body.action === 'water.add') {
      const d = z
        .object({
          deltaMl: z.coerce.number().int().min(-2000).max(2000).optional().default(250),
          reset: z.boolean().optional().default(false),
        })
        .parse(body);
      const todayStr = new Date().toISOString().slice(0, 10);
      const currentMl = profile.waterLoggedDay === todayStr ? profile.waterMlToday : 0;
      const nextMl = d.reset ? 0 : Math.max(0, Math.min(12000, currentMl + d.deltaMl));
      const updated = await db.athleteProfile.update({
        where: { id: profile.id },
        data: { waterMlToday: nextMl, waterLoggedDay: todayStr },
        select: { waterMlToday: true, waterGoalMl: true },
      });
      return json(updated);
    }

    if (body.action === 'profile.update') {
      const optionalNumber = (min: number, max: number) =>
        z.preprocess(
          (v) => (v === '' || v == null ? null : Number(v)),
          z.number().min(min).max(max).nullable(),
        );
      const d = z
        .object({
          goal: z.string().trim().min(2).max(120),
          dietPlan: z.string().trim().max(5000).optional().default(profile.dietPlan),
          weightKg: optionalNumber(20, 400),
          heightCm: optionalNumber(80, 250),
          dailyCalories: z.coerce.number().int().min(500).max(10000),
          proteinGrams: z.coerce.number().int().min(0).max(1000),
          carbsGrams: z.coerce.number().int().min(0).max(1500),
          fatGrams: z.coerce.number().int().min(0).max(1000),
          waterGoalMl: z.coerce.number().int().min(500).max(10000).optional(),
        })
        .parse(body);

      const updated = await db.athleteProfile.update({
        where: { id: profile.id },
        data: {
          ...d,
          ...(d.waterGoalMl ? { waterGoalMl: d.waterGoalMl } : {}),
        },
      });
      if (d.weightKg != null && d.weightKg !== profile.weightKg) {
        await db.athleteWeightLog.create({
          data: { profileId: profile.id, weightKg: d.weightKg },
        });
      }
      return json(updated);
    }

    if (body.action === 'dietPlan.save') {
      const d = z.object({ dietPlan: z.string().trim().max(5000) }).parse(body);
      return json(
        await db.athleteProfile.update({
          where: { id: profile.id },
          data: { dietPlan: d.dietPlan },
        }),
      );
    }

    if (body.action === 'customGym.update') {
      const d = z
        .object({
          customGymName: z.string().trim().max(100).optional().default(''),
          customGymRenewalDate: z
            .preprocess(
              (v) => (v === '' || v == null ? null : new Date(String(v))),
              z.date().nullable(),
            )
            .optional()
            .default(null),
          customGymPassCode: z.string().trim().max(120).optional().default(''),
        })
        .parse(body);
      return json(
        await db.athleteProfile.update({
          where: { id: profile.id },
          data: d,
        }),
      );
    }

    if (body.action === 'checkin.add') {
      const d = z
        .object({
          gymName: z.string().trim().max(100).optional(),
          note: z.string().trim().max(240).optional(),
        })
        .parse(body);
      const gymName = d.gymName || profile.customGymName || 'Mi gimnasio';
      return json(
        await db.athleteCheckin.create({
          data: { profileId: profile.id, gymName, note: d.note || null },
        }),
      );
    }

    if (body.action === 'checkin.delete') {
      const d = z.object({ id: z.string() }).parse(body);
      return json(
        await db.athleteCheckin.deleteMany({ where: { id: d.id, profileId: profile.id } }),
      );
    }

    if (body.action === 'weight.add') {
      const d = z.object({ weightKg: z.coerce.number().min(20).max(400) }).parse(body);
      await db.athleteProfile.update({
        where: { id: profile.id },
        data: { weightKg: d.weightKg },
      });
      return json(
        await db.athleteWeightLog.create({
          data: { profileId: profile.id, weightKg: d.weightKg },
        }),
      );
    }

    if (body.action === 'weight.delete') {
      const d = z.object({ id: z.string() }).parse(body);
      return json(
        await db.athleteWeightLog.deleteMany({ where: { id: d.id, profileId: profile.id } }),
      );
    }

    if (body.action === 'note.save') {
      const d = z
        .object({
          id: z.string().optional(),
          title: z.string().trim().min(1).max(100),
          content: z.string().trim().min(1).max(5000),
        })
        .parse(body);
      return json(
        d.id
          ? await db.athleteNote.updateMany({
              where: { id: d.id, profileId: profile.id },
              data: { title: d.title, content: d.content },
            })
          : await db.athleteNote.create({
              data: { profileId: profile.id, title: d.title, content: d.content },
            }),
      );
    }

    if (body.action === 'note.delete') {
      const d = z.object({ id: z.string() }).parse(body);
      return json(await db.athleteNote.deleteMany({ where: { id: d.id, profileId: profile.id } }));
    }

    if (body.action === 'routine.save') {
      const d = z
        .object({
          id: z.string().optional(),
          title: z.string().trim().min(2).max(100),
          details: z.string().trim().max(8000).optional().default(''),
          exercises: z.array(exerciseSchema).max(40).optional(),
        })
        .parse(body);
      const formattedDetails =
        d.details ||
        (d.exercises && d.exercises.length
          ? d.exercises
              .map(
                (ex) =>
                  `${ex.name} · ${ex.sets}x${ex.reps}${ex.weightKg ? ` (${ex.weightKg} kg)` : ''}`,
              )
              .join('\n')
          : '');
      ensure(
        formattedDetails.length > 0 || (d.exercises && d.exercises.length > 0),
        'Agrega al menos un ejercicio o notas en tu rutina.',
      );
      if (d.id) {
        return json(
          await db.athleteRoutine.updateMany({
            where: { id: d.id, profileId: profile.id },
            data: {
              title: d.title,
              details: formattedDetails,
              ...(d.exercises !== undefined ? { exercises: d.exercises } : {}),
            },
          }),
        );
      }
      if (profile.personalPlan === 'FREE')
        ensure(
          (await db.athleteRoutine.count({ where: { profileId: profile.id } })) < 4,
          'El plan Gratis permite hasta 4 rutinas. Borra una o mejora a Gymia Plus para rutinas ilimitadas.',
        );
      return json(
        await db.athleteRoutine.create({
          data: {
            profileId: profile.id,
            title: d.title,
            details: formattedDetails,
            ...(d.exercises ? { exercises: d.exercises } : {}),
          },
        }),
      );
    }

    if (body.action === 'routine.delete') {
      const d = z.object({ id: z.string() }).parse(body);
      return json(
        await db.athleteRoutine.deleteMany({ where: { id: d.id, profileId: profile.id } }),
      );
    }

    if (body.action === 'workout.save') {
      const d = z
        .object({
          id: z.string().optional(),
          title: z.string().trim().min(2).max(100),
          startsAt: z.iso.datetime(),
          durationMinutes: z.coerce.number().int().min(5).max(360),
          notes: z.string().trim().max(1000).optional(),
          completed: z.boolean().optional(),
        })
        .parse(body);
      const startsAt = new Date(d.startsAt);
      ensure(
        startsAt.getTime() >= Date.now() - 366 * DAY_MS &&
          startsAt.getTime() < Date.now() + 366 * DAY_MS,
        'Elige una fecha válida dentro del último o próximo año.',
      );
      if (d.id) {
        return json(
          await db.athleteWorkout.updateMany({
            where: { id: d.id, profileId: profile.id },
            data: {
              title: d.title,
              startsAt,
              durationMinutes: d.durationMinutes,
              notes: d.notes || null,
              ...(d.completed !== undefined
                ? { completedAt: d.completed ? new Date() : null }
                : {}),
            },
          }),
        );
      }
      return json(
        await db.athleteWorkout.create({
          data: {
            profileId: profile.id,
            title: d.title,
            startsAt,
            durationMinutes: d.durationMinutes,
            notes: d.notes || null,
            completedAt: d.completed ? new Date() : null,
          },
        }),
      );
    }

    if (body.action === 'workout.complete') {
      const d = z
        .object({
          id: z.string(),
          completed: z.boolean().optional().default(true),
        })
        .parse(body);
      return json(
        await db.athleteWorkout.updateMany({
          where: { id: d.id, profileId: profile.id },
          data: { completedAt: d.completed ? new Date() : null },
        }),
      );
    }

    if (body.action === 'workout.delete') {
      const d = z.object({ id: z.string() }).parse(body);
      return json(
        await db.athleteWorkout.deleteMany({ where: { id: d.id, profileId: profile.id } }),
      );
    }

    if (body.action === 'meal.save') {
      const d = z
        .object({
          id: z.string().optional(),
          eatenAt: z.iso.datetime().optional(),
          mealName: z.string().trim().min(2).max(80),
          foods: z.string().trim().min(1).max(1000),
          calories: z.coerce.number().int().min(0).max(10000),
          proteinGrams: z.coerce.number().int().min(0).max(1000),
          carbsGrams: z.coerce.number().int().min(0).max(1500),
          fatGrams: z.coerce.number().int().min(0).max(1000),
        })
        .parse(body);
      if (d.id) {
        return json(
          await db.athleteMeal.updateMany({
            where: { id: d.id, profileId: profile.id },
            data: {
              mealName: d.mealName,
              foods: d.foods,
              calories: d.calories,
              proteinGrams: d.proteinGrams,
              carbsGrams: d.carbsGrams,
              fatGrams: d.fatGrams,
              ...(d.eatenAt ? { eatenAt: new Date(d.eatenAt) } : {}),
            },
          }),
        );
      }
      return json(
        await db.athleteMeal.create({
          data: {
            profileId: profile.id,
            mealName: d.mealName,
            foods: d.foods,
            calories: d.calories,
            proteinGrams: d.proteinGrams,
            carbsGrams: d.carbsGrams,
            fatGrams: d.fatGrams,
            ...(d.eatenAt ? { eatenAt: new Date(d.eatenAt) } : {}),
          },
        }),
      );
    }

    if (body.action === 'meal.delete') {
      const d = z.object({ id: z.string() }).parse(body);
      return json(await db.athleteMeal.deleteMany({ where: { id: d.id, profileId: profile.id } }));
    }

    if (body.action === 'notification.read') {
      const d = z.object({ id: z.string().optional() }).parse(body);
      return json(
        await db.appNotification.updateMany({
          where: {
            userId: session.user.id,
            tenantId: null,
            readAt: null,
            ...(d.id ? { id: d.id } : {}),
          },
          data: { readAt: new Date() },
        }),
      );
    }

    if (body.action === 'coach.ask') {
      const d = z.object({ question: z.string().trim().min(2).max(1000) }).parse(body);
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const weekAgo = new Date(Date.now() - 7 * DAY_MS);
      const [todayMeals, routines, weekWorkouts, weekCheckins] = await Promise.all([
        db.athleteMeal.findMany({
          where: { profileId: profile.id, eatenAt: { gte: startOfToday } },
        }),
        db.athleteRoutine.findMany({
          where: { profileId: profile.id },
          select: { title: true },
          take: 10,
        }),
        db.athleteWorkout.count({
          where: { profileId: profile.id, completedAt: { gte: weekAgo } },
        }),
        db.athleteCheckin.count({
          where: { profileId: profile.id, checkedAt: { gte: weekAgo } },
        }),
      ]);
      const todayTotals = todayMeals.reduce(
        (acc, m) => ({
          calories: acc.calories + m.calories,
          protein: acc.protein + m.proteinGrams,
          carbs: acc.carbs + m.carbsGrams,
          fat: acc.fat + m.fatGrams,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 },
      );
      const answer = buildSmartCoachAnswer({
        question: d.question,
        goal: profile.goal,
        weightKg: profile.weightKg,
        heightCm: profile.heightCm,
        dailyCalories: profile.dailyCalories,
        proteinGrams: profile.proteinGrams,
        carbsGrams: profile.carbsGrams,
        fatGrams: profile.fatGrams,
        todayTotals,
        routines,
        weekWorkouts,
        weekCheckins,
      });
      return json(
        await db.coachMessage.create({
          data: { profileId: profile.id, question: d.question, answer },
        }),
      );
    }

    if (body.action === 'coach.generateRoutine') {
      const d = z
        .object({
          focus: z.enum(['general', 'grasa', 'musculo', 'pierna', 'torso']).optional().default('general'),
        })
        .parse(body);

      if (profile.personalPlan === 'FREE') {
        ensure(
          (await db.athleteRoutine.count({ where: { profileId: profile.id } })) < 4,
          'El plan Gratis permite hasta 4 rutinas. Borra una en Mis rutinas o mejora a Gymia Plus.',
        );
      }

      const level = profile.experienceLevel || 'Intermedio';
      const baseSets = level === 'Principiante' ? 3 : level === 'Avanzado' ? 4 : 3;
      const healthNote = profile.medicalConditions
        ? `Nota de cuidado (${profile.medicalConditions}): prioriza técnica sin dolor y movimientos controlados.`
        : 'Calentamiento: 5 min de movilidad articular antes de iniciar.';

      const blueprints = {
        general: {
          title: `Coach GymIA · Cuerpo completo (${level})`,
          exercises: [
            { name: 'Sentadilla controlada', sets: baseSets, reps: '10-12', weightKg: null, restSeconds: 90 },
            { name: 'Press de pecho con mancuernas', sets: baseSets, reps: '10-12', weightKg: null, restSeconds: 90 },
            { name: 'Remo en polea o mancuerna', sets: baseSets, reps: '10-12', weightKg: null, restSeconds: 90 },
            { name: 'Press de hombro sentado', sets: baseSets, reps: '10', weightKg: null, restSeconds: 75 },
            { name: 'Plancha abdominal', sets: 3, reps: '40s', weightKg: null, restSeconds: 60 },
          ],
        },
        grasa: {
          title: `Coach GymIA · Quema de grasa y condición`,
          exercises: [
            { name: 'Sentadilla goblet', sets: baseSets, reps: '12-15', weightKg: null, restSeconds: 60 },
            { name: 'Remo con mancuerna', sets: baseSets, reps: '12-15', weightKg: null, restSeconds: 60 },
            { name: 'Zancadas alternas', sets: baseSets, reps: '12 c/u', weightKg: null, restSeconds: 60 },
            { name: 'Flexiones o press inclinado', sets: baseSets, reps: '12-15', weightKg: null, restSeconds: 60 },
            { name: 'Caminata inclinada o bici', sets: 1, reps: '20 min', weightKg: null, restSeconds: 0 },
          ],
        },
        musculo: {
          title: `Coach GymIA · Hipertrofia (${profile.goal})`,
          exercises: [
            { name: 'Press banca o máquina de pecho', sets: 4, reps: '8-10', weightKg: null, restSeconds: 120 },
            { name: 'Jalón al pecho', sets: 4, reps: '8-10', weightKg: null, restSeconds: 120 },
            { name: 'Prensa de pierna', sets: 4, reps: '10-12', weightKg: null, restSeconds: 120 },
            { name: 'Elevaciones laterales', sets: 3, reps: '12-15', weightKg: null, restSeconds: 60 },
            { name: 'Curl bíceps + tríceps polea', sets: 3, reps: '12', weightKg: null, restSeconds: 60 },
          ],
        },
        pierna: {
          title: 'Coach GymIA · Pierna y Glúteo',
          exercises: [
            { name: 'Hip thrust / puente glúteo', sets: 4, reps: '10-12', weightKg: null, restSeconds: 120 },
            { name: 'Peso muerto rumano', sets: baseSets, reps: '8-10', weightKg: null, restSeconds: 120 },
            { name: 'Prensa inclinada', sets: baseSets, reps: '12', weightKg: null, restSeconds: 90 },
            { name: 'Curl femoral sentado', sets: 3, reps: '12-15', weightKg: null, restSeconds: 75 },
            { name: 'Pantorrilla de pie', sets: 4, reps: '15', weightKg: null, restSeconds: 60 },
          ],
        },
        torso: {
          title: 'Coach GymIA · Torso Completo',
          exercises: [
            { name: 'Press inclinado mancuernas', sets: 4, reps: '8-10', weightKg: null, restSeconds: 90 },
            { name: 'Remo en máquina', sets: 4, reps: '10-12', weightKg: null, restSeconds: 90 },
            { name: 'Press militar hombro', sets: baseSets, reps: '8-10', weightKg: null, restSeconds: 90 },
            { name: 'Jalón agarre neutro', sets: baseSets, reps: '10-12', weightKg: null, restSeconds: 90 },
            { name: 'Face pull', sets: 3, reps: '15', weightKg: null, restSeconds: 60 },
          ],
        },
      };

      const picked = blueprints[d.focus];
      const details = `${healthNote}\n\n${picked.exercises
        .map((ex) => `• ${ex.name}: ${ex.sets} × ${ex.reps} (descanso ${ex.restSeconds}s)`)
        .join('\n')}`;

      const routine = await db.athleteRoutine.create({
        data: {
          profileId: profile.id,
          title: picked.title,
          details,
          exercises: picked.exercises,
        },
      });
      await db.coachMessage.create({
        data: {
          profileId: profile.id,
          question: `Generar rutina: ${picked.title}`,
          answer: `Listo, guardé "${picked.title}" directamente en Mis rutinas.\n${healthNote}`,
        },
      });
      return json({
        routine,
        message: `¡Rutina "${picked.title}" creada y guardada en Mis rutinas!`,
      });
    }

    if (body.action === 'coach.generateDiet') {
      const kg = profile.weightKg ?? 72;
      const isCut = /bajar|defin|perder|grasa|cortar/i.test(profile.goal);
      const isBulk = /subir|volumen|masa|m[uú]sculo|ganar/i.test(profile.goal);
      const maintenance = Math.round(kg * 31);
      const cal = isCut ? Math.max(1400, maintenance - 350) : isBulk ? maintenance + 300 : maintenance;
      const prot = Math.round(kg * (isCut ? 2.0 : 1.8));
      const fat = Math.round(kg * 0.85);
      const carbs = Math.max(80, Math.round((cal - prot * 4 - fat * 9) / 4));
      const allergyNote = profile.allergies
        ? `⚠️ Alergias registradas (${profile.allergies}): sustituye cualquier ingrediente relacionado.`
        : 'Tip: bebe agua suficiente durante todo el día y ajusta porciones según tu saciedad.';

      const dietPlanText = [
        `PLAN ESTIMADO GYMIA · Objetivo: ${profile.goal}`,
        `Meta orientativa: ~${cal} kcal · ${prot}g proteína · ${carbs}g carbos · ${fat}g grasas`,
        allergyNote,
        '',
        '• DESAYUNO: 2–3 huevos revueltos o yogur griego + 1/2 taza de avena o 2 tortillas de maíz + 1 fruta mediana.',
        '• COMIDA: 150 g de pechuga de pollo, pescado o res magra + 1 taza de arroz o frijoles + ensalada verde + 1/2 aguacate.',
        '• SNACK / PRE-ENTRENO: 1 plátano + 1 scoop de proteína o 1 puño de almendras.',
        '• CENA: 1 lata de atún en agua o queso panela / pollo a la plancha + 2 tostadas horneadas o verduras asadas.',
        '',
        '* Plan orientativo general. Para necesidades clínicas consulta a un nutriólogo.',
      ].join('\n');

      const updated = await db.athleteProfile.update({
        where: { id: profile.id },
        data: {
          dietPlan: dietPlanText,
          dailyCalories: cal,
          proteinGrams: prot,
          carbsGrams: carbs,
          fatGrams: fat,
        },
      });
      await db.coachMessage.create({
        data: {
          profileId: profile.id,
          question: 'Generar mi plan de alimentación',
          answer: `Guardé tu plan de alimentación estimado (${cal} kcal · ${prot}g proteína) directo en "Mi plan de alimentación" aquí en Nutrición.`,
        },
      });
      return json({
        profile: updated,
        message: '¡Plan de alimentación y metas estimadas guardados en Nutrición!',
      });
    }

    if (body.action === 'coach.clear') {
      return json(await db.coachMessage.deleteMany({ where: { profileId: profile.id } }));
    }

    if (body.action === 'nutritionist.request') {
      const d = z
        .object({
          goal: z.string().trim().min(3).max(100),
          message: z.string().trim().min(5).max(1000),
        })
        .parse(body);
      return json(await db.nutritionistRequest.create({ data: { profileId: profile.id, ...d } }));
    }

    if (body.action === 'class.book' || body.action === 'class.unbook') {
      const d = z.object({ classId: z.string().min(1) }).parse(body);
      const gc = await db.groupClass.findFirst({
        where: { id: d.classId, cancelledAt: null },
        include: { bookings: { where: { status: { not: 'CANCELLED' } } } },
      });
      ensure(gc, 'Clase no disponible.', 404);
      const member = await db.member.findFirst({
        where: { tenantId: gc.tenantId, userId: session.user.id },
        include: { memberships: true },
      });
      ensure(member, 'No estás vinculado a este gimnasio.', 403);
      if (body.action === 'class.unbook') {
        await db.groupClassBooking.updateMany({
          where: { classId: gc.id, memberId: member.id },
          data: { status: 'CANCELLED' },
        });
        return json({ ok: true, booked: false });
      }
      const already = gc.bookings.some((b) => b.memberId === member.id);
      if (!already) {
        const eligibility = memberCanJoinClass(gc, member.memberships);
        ensure(
          eligibility.allowed,
          eligibility.reason ||
            'Esta clase requiere una membresía o paquete del gimnasio que la incluya.',
          403,
        );
        ensure(gc.bookings.length < gc.capacity, 'Esta clase ya no tiene lugares disponibles.');
        await db.groupClassBooking.upsert({
          where: { classId_memberId: { classId: gc.id, memberId: member.id } },
          create: {
            tenantId: gc.tenantId,
            classId: gc.id,
            memberId: member.id,
            status: 'BOOKED',
          },
          update: { status: 'BOOKED' },
        });
      }
      return json({ ok: true, booked: true });
    }

    return json({ error: 'Acción no reconocida.' }, 404);
  } catch (error) {
    return errorResponse(error);
  }
}
