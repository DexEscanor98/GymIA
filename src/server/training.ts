import { z } from 'zod';
import { allow, ensure, localDay, memberCanJoinClass, membershipState } from '@/lib/domain';
import { transaction, audit, memberFor } from './common';
import type { Context } from './context';
export async function training(c: Context, action: string, input: unknown) {
  return transaction(async (tx) => {
    if (action === 'class.save') {
      allow(c.role, ['OWNER', 'RECEPTION', 'TRAINER']);
      const d = z
        .object({
          id: z.string().optional(),
          branchId: z.string().min(1),
          trainerId: z.string().optional().nullable(),
          title: z.string().trim().min(2).max(90),
          description: z.string().trim().max(300).optional(),
          room: z.string().trim().max(60).optional(),
          startsAt: z.iso.datetime().optional(),
          recurrenceDays: z
            .array(z.enum(['LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB', 'DOM']))
            .max(7)
            .default([]),
          scheduleTime: z
            .string()
            .regex(/^([01]\d|2[0-3]):[0-5]\d$|^$/)
            .default(''),
          durationMinutes: z.number().int().min(15).max(240).default(60),
          capacity: z.number().int().min(1).max(200).default(20),
          accessMode: z
            .enum(['INCLUDED_IN_PLAN', 'SPECIFIC_PLANS', 'ANY_ACTIVE'])
            .default('INCLUDED_IN_PLAN'),
          allowedPlanIds: z.array(z.string()).max(40).default([]),
        })
        .parse(input);
      ensure(
        await tx.branch.findFirst({ where: { id: d.branchId, tenantId: c.tenantId } }),
        'Sucursal inválida.',
      );
      ensure(
        d.recurrenceDays.length > 0 || Boolean(d.startsAt),
        'Selecciona los días fijos de la clase o una fecha específica.',
      );
      if (d.recurrenceDays.length > 0) {
        ensure(Boolean(d.scheduleTime), 'Indica el horario de la clase fija (ej. 07:00).');
      }
      if (d.accessMode === 'SPECIFIC_PLANS') {
        ensure(
          d.allowedPlanIds.length > 0,
          'Selecciona al menos un paquete o membresía que incluya esta clase.',
        );
      }
      if (d.allowedPlanIds.length > 0) {
        const validPlans = await tx.plan.count({
          where: { tenantId: c.tenantId, id: { in: d.allowedPlanIds } },
        });
        ensure(validPlans === new Set(d.allowedPlanIds).size, 'Uno de los paquetes seleccionados es inválido.');
      }
      const startsAt = d.startsAt ? new Date(d.startsAt) : new Date();
      ensure(!Number.isNaN(startsAt.getTime()), 'Fecha u hora inválida.');
      const trainerId = d.trainerId?.trim() || (c.role === 'TRAINER' ? c.userId : null);
      const payload = {
        branchId: d.branchId,
        trainerId,
        title: d.title,
        description: d.description?.trim() || null,
        room: d.room?.trim() || null,
        startsAt,
        recurrenceDays: Array.from(new Set(d.recurrenceDays)),
        scheduleTime: d.scheduleTime,
        durationMinutes: d.durationMinutes,
        capacity: d.capacity,
        accessMode: d.accessMode,
        allowedPlanIds: Array.from(new Set(d.allowedPlanIds)),
      };
      if (d.id) {
        const existing = await tx.groupClass.findFirst({
          where: { id: d.id, tenantId: c.tenantId },
        });
        ensure(existing, 'Clase no encontrada.', 404);
        const updated = await tx.groupClass.update({ where: { id: existing.id }, data: payload });
        await audit(tx, c, action, updated.id, payload);
        return updated;
      }
      const created = await tx.groupClass.create({
        data: { tenantId: c.tenantId, ...payload },
      });
      await audit(tx, c, action, created.id, payload);
      return created;
    }
    if (action === 'class.cancel') {
      allow(c.role, ['OWNER', 'RECEPTION', 'TRAINER']);
      const d = z.object({ id: z.string().min(1) }).parse(input);
      const existing = await tx.groupClass.findFirst({
        where: { id: d.id, tenantId: c.tenantId },
      });
      ensure(existing, 'Clase no encontrada.', 404);
      const updated = await tx.groupClass.update({
        where: { id: existing.id },
        data: { cancelledAt: new Date() },
      });
      await audit(tx, c, action, updated.id);
      return updated;
    }
    if (action === 'class.book') {
      const d = z
        .object({
          classId: z.string().min(1),
          memberId: z.string().min(1),
          overridePackage: z.boolean().optional().default(false),
        })
        .parse(input);
      await memberFor(tx, c, d.memberId);
      const gc = await tx.groupClass.findFirst({
        where: { id: d.classId, tenantId: c.tenantId },
        include: { bookings: { where: { status: { not: 'CANCELLED' } } } },
      });
      ensure(gc && !gc.cancelledAt, 'Esta clase no está disponible.', 404);
      const already = gc.bookings.find((b) => b.memberId === d.memberId);
      if (already) return already;
      const canOverride = d.overridePackage && ['OWNER', 'RECEPTION'].includes(c.role);
      if (!canOverride) {
        const memberMemberships = await tx.membership.findMany({
          where: { tenantId: c.tenantId, memberId: d.memberId },
        });
        const check = memberCanJoinClass(gc, memberMemberships);
        ensure(check.allowed, check.reason || 'El socio no tiene un paquete válido para esta clase.', 403);
      }
      ensure(gc.bookings.length < gc.capacity, 'La clase alcanzó su cupo máximo.');
      const booking = await tx.groupClassBooking.upsert({
        where: { classId_memberId: { classId: gc.id, memberId: d.memberId } },
        create: { tenantId: c.tenantId, classId: gc.id, memberId: d.memberId, status: 'BOOKED' },
        update: { status: 'BOOKED' },
      });
      await audit(tx, c, action, booking.id, { classId: gc.id, memberId: d.memberId });
      return booking;
    }
    if (action === 'class.unbook') {
      const d = z.object({ classId: z.string().min(1), memberId: z.string().min(1) }).parse(input);
      await memberFor(tx, c, d.memberId);
      const existing = await tx.groupClassBooking.findUnique({
        where: { classId_memberId: { classId: d.classId, memberId: d.memberId } },
      });
      ensure(existing && existing.tenantId === c.tenantId, 'Reserva no encontrada.', 404);
      const updated = await tx.groupClassBooking.update({
        where: { id: existing.id },
        data: { status: 'CANCELLED' },
      });
      await audit(tx, c, action, updated.id, { classId: d.classId, memberId: d.memberId });
      return updated;
    }
    if (action === 'class.attend') {
      allow(c.role, ['OWNER', 'RECEPTION', 'TRAINER']);
      const d = z
        .object({ bookingId: z.string().min(1), attended: z.boolean() })
        .parse(input);
      const existing = await tx.groupClassBooking.findFirst({
        where: { id: d.bookingId, tenantId: c.tenantId },
      });
      ensure(existing, 'Reserva no encontrada.', 404);
      const updated = await tx.groupClassBooking.update({
        where: { id: existing.id },
        data: { status: d.attended ? 'ATTENDED' : 'BOOKED' },
      });
      await audit(tx, c, action, updated.id, d);
      return updated;
    }
    if (action === 'appointment.create') {
      const d = z
        .object({ memberId: z.string(), startsAt: z.iso.datetime(), walkIn: z.boolean() })
        .parse(input);
      if (d.walkIn) allow(c.role, ['OWNER', 'RECEPTION', 'TRAINER']);
      const member = await memberFor(tx, c, d.memberId);
      ensure(member.trainerId, 'Primero asigna un entrenador al cliente.');
      ensure(
        await tx.access.findFirst({
          where: { tenantId: c.tenantId, userId: member.trainerId, role: 'TRAINER', active: true },
        }),
        'El entrenador no está disponible.',
      );
      const start = d.walkIn ? new Date() : new Date(d.startsAt),
        end = new Date(start.getTime() + 3600000),
        serviceDay = localDay(start, c.timezone);
      ensure(!Number.isNaN(start.getTime()), 'Fecha de sesión inválida.');
      ensure(
        d.walkIn || start.getTime() >= Date.now() - 60_000,
        'No se puede reservar en el pasado.',
      );
      ensure(
        d.walkIn || start.getTime() <= Date.now() + 180 * 24 * 60 * 60 * 1000,
        'Agenda la sesión dentro de los próximos 180 días.',
      );
      const memberships = await tx.membership.findMany({
        where: { tenantId: c.tenantId, memberId: member.id, personalTraining: true },
      });
      ensure(
        memberships.some((m) => membershipState(m, start) === 'Activa'),
        'No hay asesoría pagada y vigente para esa fecha.',
      );
      ensure(
        !(await tx.appointment.findFirst({
          where: {
            tenantId: c.tenantId,
            memberId: member.id,
            serviceDay,
            status: { not: 'CANCELLED' },
          },
        })),
        'Ya hay una sesión reservada o realizada ese día.',
      );
      ensure(
        !(await tx.appointment.findFirst({
          where: {
            tenantId: c.tenantId,
            trainerId: member.trainerId,
            status: { not: 'CANCELLED' },
            startsAt: { lt: end },
            endsAt: { gt: start },
          },
        })),
        'El entrenador tiene otra sesión a esa hora.',
      );
      const result = await tx.appointment.create({
        data: {
          tenantId: c.tenantId,
          memberId: member.id,
          trainerId: member.trainerId,
          startsAt: start,
          endsAt: end,
          serviceDay,
          status: d.walkIn ? 'COMPLETED' : 'BOOKED',
          completedAt: d.walkIn ? new Date() : null,
        },
      });
      await audit(tx, c, action, result.id, { walkIn: d.walkIn });
      return result;
    }
    const d = z
      .object({
        id: z.string(),
        rating: z.number().int().min(1).max(5).optional(),
        comment: z.string().trim().max(1000).optional(),
      })
      .parse(input);
    const appointment = await tx.appointment.findFirst({
      where: { id: d.id, tenantId: c.tenantId },
    });
    ensure(appointment, 'Sesión no encontrada.', 404);
    await memberFor(tx, c, appointment.memberId);
    if (c.role === 'TRAINER')
      ensure(appointment.trainerId === c.userId, 'La sesión pertenece a otro entrenador.', 403);
    if (action === 'appointment.rate') {
      allow(c.role, ['CLIENT']);
      ensure(appointment.status === 'COMPLETED', 'Solo puedes calificar sesiones realizadas.');
      ensure(d.rating, 'Selecciona de 1 a 5 estrellas.');
      const result = await tx.appointment.update({
        where: { id: d.id },
        data: { rating: d.rating, comment: d.comment },
      });
      await audit(tx, c, action, d.id, { rating: d.rating });
      return result;
    }
    if (action === 'appointment.complete') {
      allow(c.role, ['OWNER', 'RECEPTION', 'TRAINER']);
      ensure(appointment.status === 'BOOKED', 'La sesión ya fue registrada o cancelada.');
      ensure(
        appointment.serviceDay === localDay(new Date(), c.timezone),
        'Registra la sesión el día de la cita.',
      );
      const memberships = await tx.membership.findMany({
        where: { tenantId: c.tenantId, memberId: appointment.memberId, personalTraining: true },
      });
      ensure(
        memberships.some((m) => membershipState(m) === 'Activa'),
        'La asesoría no está vigente o está congelada.',
      );
      const result = await tx.appointment.update({
        where: { id: d.id },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });
      await audit(tx, c, action, d.id);
      return result;
    }
    if (action === 'appointment.cancel') {
      ensure(appointment.status === 'BOOKED', 'Solo puedes cancelar una reserva pendiente.');
      const result = await tx.appointment.update({
        where: { id: d.id },
        data: { status: 'CANCELLED' },
      });
      await audit(tx, c, action, d.id);
      return result;
    }
    throw new Error('Operación de asesoría desconocida');
  });
}
