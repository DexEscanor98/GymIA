import { z } from 'zod';
import { formatInTimeZone } from 'date-fns-tz';
import { es } from 'date-fns/locale/es';
import { allow, ensure, freezeRemaining, membershipAllows, membershipState } from '@/lib/domain';
import {
  expiringWarning,
  isValidAccessCode,
  isValidUsername,
  membershipDaysLeft,
  nextNumericAccessCode,
  normalizeAccessCode,
  normalizeUsername,
} from '@/lib/access-codes';
import { transaction, audit, memberFor, type Tx } from './common';
import type { Context } from './context';
import { provisionUser } from './accounts';
import { effectivePlan, planInfo } from '@/lib/saas-plans';
import { db } from '@/lib/db';

async function findMemberByIdentifier(tx: Tx, tenantId: string, rawToken: string) {
  const trimmed = rawToken.trim();
  if (!trimmed) return null;
  const code = normalizeAccessCode(trimmed);
  const direct = await tx.member.findFirst({
    where: {
      tenantId,
      OR: [
        { accessCode: code },
        { qrToken: trimmed },
        { id: trimmed },
      ],
    },
    include: { memberships: { orderBy: { endsAt: 'desc' } } },
  });
  if (direct) return direct;

  const normalizedHandle = normalizeUsername(trimmed);
  const matchedUser = await tx.user.findFirst({
    where: {
      OR: [{ publicId: trimmed.toUpperCase() }, { username: normalizedHandle }],
    },
    select: { id: true },
  });
  if (!matchedUser) return null;
  return tx.member.findFirst({
    where: { tenantId, userId: matchedUser.id },
    include: { memberships: { orderBy: { endsAt: 'desc' } } },
  });
}
export async function members(c: Context, action: string, input: unknown) {
  if (action === 'member.save') {
    allow(c.role, ['OWNER', 'RECEPTION']);
    const d = z
      .object({
        id: z.string().optional(),
        name: z.string().trim().min(2).max(100),
        email: z.union([z.email(), z.literal('')]),
        phone: z.string().trim().max(25),
        preference: z.enum(['ANY', 'WOMAN', 'MAN']),
        accessCode: z.string().trim().max(24).optional(),
      })
      .parse(input);
    const cleanAccessCode = d.accessCode ? normalizeAccessCode(d.accessCode) : '';
    if (cleanAccessCode) {
      ensure(
        isValidAccessCode(cleanAccessCode),
        'El código corto solo puede usar letras, números, guion o guion bajo (máx. 24).',
      );
    }
    if (!d.id) {
      const tenant = await db.tenant.findUniqueOrThrow({ where: { id: c.tenantId } });
      const memberLimit = planInfo(
        effectivePlan(tenant.saasPlan, tenant.subscriptionExpiresAt),
      ).maxMembers;
      if (memberLimit !== null)
        ensure(
          (await db.member.count({ where: { tenantId: c.tenantId } })) < memberLimit,
          `El plan Gratis permite hasta ${memberLimit} clientes. Cambia de plan para registrar más.`,
        );
    }
    let userId: string | undefined;
    if (!d.id && d.email) {
      ensure(
        !(await db.user.findUnique({ where: { email: d.email }, select: { id: true } })),
        'Ese correo ya tiene una cuenta Gymia. Pide a la persona su ID y usa “Vincular por ID”.',
        409,
      );
      const user = await provisionUser({ name: d.name, email: d.email });
      userId = user.id;
    }
    return transaction(async (tx) => {
      if (d.id) await memberFor(tx, c, d.id);
      else {
        const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: c.tenantId } });
        const memberLimit = planInfo(
          effectivePlan(tenant.saasPlan, tenant.subscriptionExpiresAt),
        ).maxMembers;
        if (memberLimit !== null) {
          ensure(
            (await tx.member.count({ where: { tenantId: c.tenantId } })) < memberLimit,
            `El plan Gratis permite hasta ${memberLimit} clientes. Cambia de plan para registrar más.`,
          );
        }
      }
      if (userId) {
        ensure(
          !(await tx.member.findFirst({ where: { tenantId: c.tenantId, userId } })),
          'La cuenta ya está vinculada a otro cliente.',
        );
        await tx.access.upsert({
          where: { tenantId_userId: { tenantId: c.tenantId, userId } },
          create: { tenantId: c.tenantId, userId, role: 'CLIENT' },
          update: { active: true },
        });
      }
      let accessCodeToSave: string | undefined;
      if (cleanAccessCode) {
        const collision = await tx.member.findFirst({
          where: {
            tenantId: c.tenantId,
            accessCode: cleanAccessCode,
            ...(d.id ? { id: { not: d.id } } : {}),
          },
          select: { name: true },
        });
        ensure(
          !collision,
          `El código corto "${cleanAccessCode}" ya está asignado a ${collision?.name}.`,
          409,
        );
        accessCodeToSave = cleanAccessCode;
      } else if (!d.id) {
        const existingCodes = await tx.member.findMany({
          where: { tenantId: c.tenantId, accessCode: { not: null } },
          select: { accessCode: true },
        });
        accessCodeToSave = nextNumericAccessCode(existingCodes.map((e) => e.accessCode));
      }
      const { id, accessCode: _ignoredAccessCode, ...fields } = d;
      const data = {
        ...fields,
        email: d.email || null,
        phone: d.phone || null,
        userId,
        ...(accessCodeToSave ? { accessCode: accessCodeToSave } : {}),
      };
      const result = id
        ? await tx.member.update({ where: { id }, data: { ...data, userId: undefined } })
        : await tx.member.create({ data: { ...data, tenantId: c.tenantId } });
      await audit(tx, c, action, result.id, {
        name: d.name,
        accountCreated: Boolean(userId),
      });
      return result;
    });
  }
  return transaction(async (tx) => {
    if (action === 'member.save') {
      throw new Error('Operación de clientes desconocida');
    }
    if (action === 'member.link') {
      allow(c.role, ['OWNER', 'RECEPTION']);
      const d = z
        .object({
          id: z.string().optional(),
          publicId: z.string().trim().min(3).max(40),
        })
        .parse(input);
      if (d.id) await memberFor(tx, c, d.id);
      const isPublicId = /^(?:PER|GYM)-[A-F0-9]{20}$/i.test(d.publicId);
      const handle = normalizeUsername(d.publicId);
      ensure(
        isPublicId || isValidUsername(handle),
        'Ingresa un ID Gymia (PER-...) o un @usuario válido (3 a 24 caracteres).',
      );
      const user = isPublicId
        ? await tx.user.findUnique({ where: { publicId: d.publicId.toUpperCase() } })
        : await tx.user.findUnique({ where: { username: handle } });
      ensure(
        user,
        'No encontramos una cuenta Gymia con ese ID o @usuario. Verifica el dato con la persona.',
        404,
      );
      ensure(
        user.emailVerified || user.phoneNumberVerified,
        'Pide al cliente que confirme su correo o teléfono antes de vincular su cuenta.',
        403,
      );
      const access = await tx.access.findUnique({
        where: { tenantId_userId: { tenantId: c.tenantId, userId: user.id } },
      });
      ensure(
        !access || access.role === 'CLIENT',
        'Esta cuenta es de un empleado de este gimnasio.',
      );
      ensure(
        !d.id ||
          !(await tx.member.findFirst({
            where: { tenantId: c.tenantId, userId: user.id, id: { not: d.id } },
          })),
        'La cuenta ya está vinculada a otro cliente.',
      );
      if (!d.id) {
        const linked = await tx.member.findFirst({
          where: { tenantId: c.tenantId, userId: user.id },
        });
        if (linked) return linked;
        const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: c.tenantId } });
        const memberLimit = planInfo(
          effectivePlan(tenant.saasPlan, tenant.subscriptionExpiresAt),
        ).maxMembers;
        if (memberLimit !== null)
          ensure(
            (await tx.member.count({ where: { tenantId: c.tenantId } })) < memberLimit,
            `El plan Gratis permite hasta ${memberLimit} clientes. Cambia de plan para registrar más.`,
          );
      }
      await tx.access.upsert({
        where: { tenantId_userId: { tenantId: c.tenantId, userId: user.id } },
        create: { tenantId: c.tenantId, userId: user.id, role: 'CLIENT' },
        update: { active: true },
      });
      const existingCodes = await tx.member.findMany({
        where: { tenantId: c.tenantId, accessCode: { not: null } },
        select: { accessCode: true },
      });
      const autoCode = nextNumericAccessCode(existingCodes.map((e) => e.accessCode));
      const result = d.id
        ? await tx.member.update({
            where: { id: d.id },
            data: { userId: user.id, name: user.name, email: user.email },
          })
        : await tx.member.create({
            data: {
              tenantId: c.tenantId,
              userId: user.id,
              name: user.name,
              email: user.email,
              phone: null,
              accessCode: autoCode,
            },
          });
      await audit(tx, c, action, result.id, { userId: user.id, publicId: user.publicId });
      return result;
    }
    if (action === 'member.assign') {
      allow(c.role, ['OWNER', 'RECEPTION']);
      const d = z
        .object({ id: z.string(), trainerId: z.string(), accepted: z.literal(true) })
        .parse(input);
      await memberFor(tx, c, d.id);
      ensure(
        await tx.access.findFirst({
          where: { tenantId: c.tenantId, userId: d.trainerId, role: 'TRAINER', active: true },
        }),
        'Entrenador no disponible.',
      );
      ensure(
        await tx.membership.findFirst({
          where: {
            tenantId: c.tenantId,
            memberId: d.id,
            personalTraining: true,
            paid: true,
            status: 'ACTIVE',
            startsAt: { lte: new Date() },
            endsAt: { gt: new Date() },
          },
        }),
        'El cliente necesita una asesoría vigente y pagada.',
      );
      const result = await tx.member.update({
        where: { id: d.id },
        data: { trainerId: d.trainerId },
      });
      await audit(tx, c, action, d.id, { trainerId: d.trainerId, accepted: true });
      return result;
    }
    if (action === 'membership.request') {
      allow(c.role, ['CLIENT']);
      const d = z
        .object({ id: z.string(), reason: z.string().trim().min(5).max(500) })
        .parse(input);
      const m = await tx.membership.findFirst({ where: { id: d.id, tenantId: c.tenantId } });
      ensure(m, 'Membresía no encontrada.', 404);
      await memberFor(tx, c, m.memberId);
      ensure(
        m.status === 'ACTIVE' && m.endsAt > new Date(),
        'Solo puedes solicitar congelar una membresía vigente.',
      );
      ensure(
        !(await tx.freezeRequest.findFirst({
          where: { membershipId: m.id, tenantId: c.tenantId, status: 'PENDING' },
        })),
        'Ya hay una solicitud pendiente.',
      );
      const result = await tx.freezeRequest.create({
        data: { tenantId: c.tenantId, memberId: m.memberId, membershipId: m.id, reason: d.reason },
      });
      await audit(tx, c, action, m.id, { reason: d.reason });
      return result;
    }
    if (
      action === 'membership.freeze' ||
      action === 'membership.resume' ||
      action === 'membership.cancel'
    ) {
      allow(c.role, ['OWNER', 'RECEPTION']);
      const d = z
        .object({ id: z.string(), reason: z.string().trim().min(3).max(500) })
        .parse(input);
      const m = await tx.membership.findFirst({ where: { id: d.id, tenantId: c.tenantId } });
      ensure(m, 'Membresía no encontrada.', 404);
      const now = new Date();
      if (action === 'membership.freeze') {
        ensure(
          m.status === 'ACTIVE' && m.startsAt <= now,
          'Solo se pueden congelar membresías iniciadas y activas.',
        );
        await tx.membership.update({
          where: { id: m.id },
          data: {
            status: 'FROZEN',
            frozenAt: now,
            remainingMs: BigInt(freezeRemaining(m.endsAt, now)),
            freezeReason: d.reason,
          },
        });
        await tx.freezeRequest.updateMany({
          where: { tenantId: c.tenantId, membershipId: m.id, status: 'PENDING' },
          data: { status: 'APPROVED', resolvedAt: now },
        });
      } else if (action === 'membership.resume') {
        ensure(m.status === 'FROZEN' && m.remainingMs !== null, 'La membresía no está congelada.');
        const endsAt = new Date(now.getTime() + Number(m.remainingMs));
        ensure(
          !(await tx.membership.findFirst({
            where: {
              tenantId: c.tenantId,
              memberId: m.memberId,
              id: { not: m.id },
              status: 'ACTIVE',
              startsAt: { lt: endsAt },
              endsAt: { gt: now },
            },
          })),
          'La reactivación se empalma con otra membresía; ajusta o cancela la renovación primero.',
        );
        await tx.membership.update({
          where: { id: m.id },
          data: { status: 'ACTIVE', endsAt, remainingMs: null, frozenAt: null },
        });
      } else {
        ensure(m.status !== 'CANCELLED', 'La membresía ya está cancelada.');
        await tx.membership.update({ where: { id: m.id }, data: { status: 'CANCELLED' } });
      }
      await audit(tx, c, action, m.id, { reason: d.reason });
      return { ok: true };
    }
    if (action === 'membership.reject') {
      allow(c.role, ['OWNER', 'RECEPTION']);
      const d = z
        .object({ id: z.string(), reason: z.string().trim().min(3).max(500) })
        .parse(input);
      const request = await tx.freezeRequest.findFirst({
        where: { id: d.id, tenantId: c.tenantId, status: 'PENDING' },
      });
      ensure(request, 'Solicitud no encontrada.');
      await tx.freezeRequest.update({
        where: { id: d.id },
        data: { status: 'REJECTED', resolvedAt: new Date() },
      });
      await audit(tx, c, action, d.id, { reason: d.reason });
      return { ok: true };
    }
    if (action === 'visit.kiosk') {
      allow(c.role, ['OWNER', 'RECEPTION']);
      const d = z
        .object({
          code: z.string().trim().min(1).max(200),
          branchId: z.string(),
          mode: z.enum(['AUTO', 'ENTER', 'EXIT']).optional().default('AUTO'),
        })
        .parse(input);
      ensure(
        await tx.branch.findFirst({ where: { id: d.branchId, tenantId: c.tenantId } }),
        'Sucursal inválida.',
      );
      const member = await findMemberByIdentifier(tx, c.tenantId, d.code);
      if (!member) {
        return {
          ok: false,
          outcome: 'NOT_FOUND',
          title: 'ID o usuario no encontrado',
          message: 'Verifica tu número de ID corto o tu @usuario en recepción.',
        };
      }
      const now = new Date();
      const firstName = member.name.split(' ')[0] || member.name;
      const linkedUser = member.userId
        ? await tx.user.findUnique({
            where: { id: member.userId },
            select: { image: true, username: true, athleteProfile: { select: { gender: true } } },
          })
        : null;
      const avatarUrl = linkedUser?.image ?? null;
      const gender = linkedUser?.athleteProfile?.gender || '';
      const welcomeWord =
        gender === 'Mujer' ? '¡Bienvenida' : gender === 'Hombre' ? '¡Bienvenido' : '¡Hola';
      const welcomePhrases = [
        'Que tengas un excelente día, hoy se entrena con todo.',
        'Cada repetición suma, ¡a darle con toda la energía!',
        'Tu constancia se nota, ¡hoy superas tu mejor versión!',
        'Qué gusto verte hoy, que tengas una sesión increíble.',
        'Llegaste al lugar correcto, ¡a romperla hoy!',
      ];
      const goodbyePhrases = [
        '¡Excelente trabajo hoy! Descansa e hidrátate bien.',
        '¡Misión cumplida! Un paso más cerca de tu meta.',
        '¡Gran entrenamiento! Nos vemos en tu próxima sesión.',
      ];
      const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];
      const openVisit = await tx.visit.findFirst({
        where: { tenantId: c.tenantId, memberId: member.id, exitedAt: null },
      });

      const shouldExit = d.mode === 'EXIT' || (d.mode === 'AUTO' && Boolean(openVisit));
      if (shouldExit) {
        if (!openVisit) {
          return {
            ok: false,
            outcome: 'NO_OPEN_VISIT',
            direction: 'EXIT',
            memberName: member.name,
            accessCode: member.accessCode,
            title: 'Sin entrada abierta',
            message: `${firstName}, no hay una entrada activa para registrar tu salida.`,
          };
        }
        if (openVisit.branchId !== d.branchId) {
          return {
            ok: false,
            outcome: 'WRONG_BRANCH',
            direction: 'EXIT',
            memberName: member.name,
            accessCode: member.accessCode,
            title: 'Entrada en otra sucursal',
            message: 'Tu entrada abierta corresponde a otra sucursal.',
          };
        }
        await tx.visit.update({ where: { id: openVisit.id }, data: { exitedAt: now } });
        const [, branchOccupancy] = await Promise.all([
          audit(tx, c, 'visit.exit', openVisit.id, { memberId: member.id, kiosk: true }),
          tx.visit.count({
            where: { tenantId: c.tenantId, branchId: d.branchId, exitedAt: null },
          }),
        ]);
        const durationMinutes = Math.max(
          1,
          Math.round((now.getTime() - openVisit.enteredAt.getTime()) / 60_000),
        );
        return {
          ok: true,
          outcome: 'EXIT_OK',
          direction: 'EXIT',
          branchOccupancy,
          memberName: member.name,
          accessCode: member.accessCode,
          avatarUrl,
          durationMinutes,
          title: `¡Hasta pronto, ${firstName}!`,
          motivation: pick(goodbyePhrases),
          message: `Salida registrada (${durationMinutes} min entrenando).`,
        };
      }

      if (openVisit) {
        return {
          ok: false,
          outcome: 'ALREADY_INSIDE',
          direction: 'ENTER',
          memberName: member.name,
          accessCode: member.accessCode,
          title: 'Ya estás dentro',
          message: `${firstName}, ya tienes una entrada abierta. Registra tu salida al terminar.`,
        };
      }

      const allowing = member.memberships
        .filter((m) => membershipAllows(m, d.branchId, now))
        .sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime());

      if (allowing.length > 0) {
        const activeMembership = allowing[0];
        const visit = await tx.visit.create({
          data: {
            tenantId: c.tenantId,
            memberId: member.id,
            branchId: d.branchId,
            actorId: c.userId,
          },
        });
        const [, branchOccupancy] = await Promise.all([
          audit(tx, c, 'visit.enter', visit.id, { memberId: member.id, kiosk: true }),
          tx.visit.count({
            where: { tenantId: c.tenantId, branchId: d.branchId, exitedAt: null },
          }),
        ]);
        const daysLeft = membershipDaysLeft(activeMembership.endsAt, now);
        const expWarn = expiringWarning(daysLeft);
        const debtCents =
          activeMembership.priceCents > activeMembership.paidCents
            ? activeMembership.priceCents - activeMembership.paidCents
            : 0;
        const debtWarn =
          debtCents > 0
            ? `Tienes un saldo pendiente de $${(debtCents / 100).toFixed(0)} MXN en recepción.`
            : null;
        const warning = [expWarn, debtWarn].filter(Boolean).join(' · ') || null;
        const endsFormatted = formatInTimeZone(
          activeMembership.endsAt,
          c.timezone,
          'dd MMM yyyy',
          { locale: es },
        );
        return {
          ok: true,
          outcome: warning ? 'ENTER_WARNING' : 'ENTER_OK',
          direction: 'ENTER',
          branchOccupancy,
          memberName: member.name,
          accessCode: member.accessCode,
          avatarUrl,
          planName: activeMembership.planName,
          endsAt: activeMembership.endsAt.toISOString(),
          endsFormatted,
          daysLeft,
          expiringSoon: Boolean(warning),
          warning,
          title: `${welcomeWord}, ${firstName}!`,
          motivation: pick(welcomePhrases),
          message: warning
            ? `Entrada registrada · ${warning}`
            : `Entrada registrada · Vigente hasta ${endsFormatted}.`,
        };
      }

      const latest = member.memberships[0];
      let reason = 'No tienes una membresía activa. Pasa a recepción para activarla.';
      let membershipStatus = 'Sin membresía';
      if (latest) {
        membershipStatus = membershipState(latest, now);
        const endsFormatted = formatInTimeZone(latest.endsAt, c.timezone, 'dd MMM yyyy', {
          locale: es,
        });
        const startsFormatted = formatInTimeZone(latest.startsAt, c.timezone, 'dd MMM yyyy', {
          locale: es,
        });
        if (membershipStatus === 'Vencida') {
          reason = `Tu membresía venció el ${endsFormatted}. Pasa a recepción para renovarla.`;
        } else if (membershipStatus === 'Congelada') {
          reason = 'Tu membresía está congelada. Pasa a recepción para reactivarla.';
        } else if (membershipStatus === 'Pago pendiente') {
          reason = 'Tu membresía tiene un pago pendiente. Pasa a recepción.';
        } else if (membershipStatus === 'Por iniciar') {
          reason = `Tu membresía inicia el ${startsFormatted}.`;
        } else if (membershipStatus === 'Cancelada') {
          reason = 'Tu membresía fue cancelada. Pasa a recepción para renovar.';
        } else if (!latest.allBranches && !latest.branchIds.includes(d.branchId)) {
          reason = 'Tu membresía no incluye acceso a esta sucursal.';
        }
      }
      return {
        ok: false,
        outcome: 'DENIED',
        direction: 'ENTER',
        memberName: member.name,
        accessCode: member.accessCode,
        avatarUrl,
        planName: latest?.planName ?? null,
        endsAt: latest?.endsAt.toISOString() ?? null,
        membershipStatus,
        title: `Acceso denegado`,
        message: reason,
      };
    }
    if (action === 'visit.enter' || action === 'visit.exit') {
      allow(c.role, ['OWNER', 'RECEPTION']);
      const d = z.object({ token: z.string().min(1).max(200), branchId: z.string() }).parse(input);
      ensure(
        await tx.branch.findFirst({ where: { id: d.branchId, tenantId: c.tenantId } }),
        'Sucursal inválida.',
      );
      const member = await findMemberByIdentifier(tx, c.tenantId, d.token);
      ensure(member, 'QR, código o cliente no encontrado en este gimnasio.', 404);
      const visit = await tx.visit.findFirst({
        where: { tenantId: c.tenantId, memberId: member.id, exitedAt: null },
      });
      if (action === 'visit.enter') {
        ensure(!visit, 'El cliente ya tiene una entrada abierta. Registra su salida primero.');
        const allowing = member.memberships
          .filter((m) => membershipAllows(m, d.branchId))
          .sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime());
        ensure(
          allowing.length > 0,
          'Acceso denegado: revisa vigencia, pago, congelación y sucursal de la membresía.',
        );
        const result = await tx.visit.create({
          data: {
            tenantId: c.tenantId,
            memberId: member.id,
            branchId: d.branchId,
            actorId: c.userId,
          },
        });
        await audit(tx, c, action, result.id, { memberId: member.id });
        const daysLeft = membershipDaysLeft(allowing[0].endsAt);
        const warning = expiringWarning(daysLeft);
        return {
          name: member.name,
          daysLeft,
          warning,
          message: warning
            ? `Entrada registrada: ${member.name}. ${warning}`
            : `Entrada registrada: ${member.name}`,
        };
      }
      ensure(visit, 'No hay una entrada abierta para este cliente.');
      ensure(visit.branchId === d.branchId, 'La entrada pertenece a otra sucursal.');
      await tx.visit.update({ where: { id: visit.id }, data: { exitedAt: new Date() } });
      await audit(tx, c, action, visit.id, { memberId: member.id });
      return { name: member.name, message: `Salida registrada: ${member.name}` };
    }
    if (action === 'visit.closeStale') {
      allow(c.role, ['OWNER', 'RECEPTION']);
      const d = z.object({ branchId: z.string(), reason: z.string().trim().min(3) }).parse(input);
      const result = await tx.visit.updateMany({
        where: { tenantId: c.tenantId, branchId: d.branchId, exitedAt: null },
        data: { exitedAt: new Date(), automaticExit: true },
      });
      await audit(tx, c, action, d.branchId, { count: result.count, reason: d.reason });
      return result;
    }
    if (action === 'member.whatsappSent') {
      allow(c.role, ['OWNER', 'RECEPTION']);
      const d = z
        .object({ memberId: z.string().min(1), kind: z.string().trim().max(40).optional() })
        .parse(input);
      await memberFor(tx, c, d.memberId);
      const updated = await tx.member.update({
        where: { id: d.memberId },
        data: { lastWhatsappSentAt: new Date() },
      });
      await audit(tx, c, action, d.memberId, { kind: d.kind || 'MANUAL' });
      return updated;
    }
    if (action === 'staff.clock') {
      allow(c.role, ['OWNER', 'RECEPTION', 'TRAINER']);
      const d = z.object({ direction: z.enum(['IN', 'OUT']) }).parse(input);
      const current = await tx.staffAttendance.findFirst({
        where: { tenantId: c.tenantId, userId: c.userId, exitedAt: null },
      });
      if (d.direction === 'IN') {
        ensure(!current, 'Ya registraste tu entrada.');
        const result = await tx.staffAttendance.create({
          data: { tenantId: c.tenantId, userId: c.userId },
        });
        await audit(tx, c, action, result.id, d);
        return result;
      }
      ensure(current, 'Primero registra tu entrada.');
      const result = await tx.staffAttendance.update({
        where: { id: current.id },
        data: { exitedAt: new Date() },
      });
      await audit(tx, c, action, result.id, d);
      return result;
    }
    throw new Error('Operación de clientes desconocida');
  });
}
