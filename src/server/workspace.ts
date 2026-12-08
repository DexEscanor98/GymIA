import { formatInTimeZone } from 'date-fns-tz';
import { es } from 'date-fns/locale/es';
import { db } from '@/lib/db';
import { cashTotals, DAY_MS, dayBounds, localDay, membershipState } from '@/lib/domain';
import type { Context } from './context';
import { effectivePlan, planInfo } from '@/lib/saas-plans';

export async function workspace(c: Context, reportDay?: string) {
  const staff = c.role === 'OWNER' || c.role === 'RECEPTION';
  const memberWhere = {
    tenantId: c.tenantId,
    ...(c.role === 'CLIENT'
      ? { userId: c.userId }
      : c.role === 'TRAINER'
        ? { trainerId: c.userId }
        : {}),
  };

  const now = new Date();
  const day =
    reportDay && /^\d{4}-\d{2}-\d{2}$/.test(reportDay) ? reportDay : localDay(now, c.timezone);
  const { start, end } = dayBounds(day, c.timezone);
  const weekCutoff = new Date(now.getTime() - 7 * DAY_MS);

  // For non-staff (CLIENT / TRAINER) we need memberIds first to scope visits/appointments/notifications.
  // For staff (OWNER / RECEPTION) nothing depends on memberIds, so EVERYTHING executes in ONE parallel round-trip!
  const preloadedNonStaffMembers = !staff
    ? await db.member.findMany({
        where: memberWhere,
        include: { memberships: { orderBy: { endsAt: 'desc' } } },
        orderBy: { createdAt: 'desc' },
      })
    : null;
  const nonStaffIds = preloadedNonStaffMembers?.map((m) => m.id) ?? [];

  const [
    tenantRecord,
    currentUser,
    staffMemberRows,
    branches,
    accesses,
    products,
    plans,
    sales,
    shifts,
    visits,
    attendance,
    appointments,
    schedules,
    exceptions,
    freezeRequests,
    logs,
    notifications,
    appNotifications,
    stockMovements,
    tenants,
    saasSubscriptions,
    groupClasses,
    daySales,
    dayRefunds,
    weekSales,
    weekRefunds,
    weekMovements,
    occupancy,
  ] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: c.tenantId } }),
    db.user.findUniqueOrThrow({
      where: { id: c.userId },
      select: {
        emailVerified: true,
        phoneNumberVerified: true,
        gymAccessPendingVerification: true,
      },
    }),
    staff
      ? db.member.findMany({
          where: memberWhere,
          include: { memberships: { orderBy: { endsAt: 'desc' } } },
          orderBy: { createdAt: 'desc' },
        })
      : Promise.resolve(null),
    db.branch.findMany({ where: { tenantId: c.tenantId } }),
    db.access.findMany({
      where: {
        tenantId: c.tenantId,
        ...(!staff ? { OR: [{ role: 'TRAINER' }, { userId: c.userId }] } : {}),
      },
      include: { user: { select: { id: true, publicId: true, username: true, name: true } } },
    }),
    staff ? db.product.findMany({ where: { tenantId: c.tenantId }, orderBy: { name: 'asc' } }) : [],
    db.plan.findMany({
      where: { tenantId: c.tenantId, active: true },
      orderBy: { priceCents: 'asc' },
    }),
    staff
      ? db.sale.findMany({
          where: { tenantId: c.tenantId },
          orderBy: { createdAt: 'desc' },
          take: 200,
        })
      : c.role === 'CLIENT'
        ? db.sale.findMany({
            where: { tenantId: c.tenantId, memberId: { in: nonStaffIds } },
            orderBy: { createdAt: 'desc' },
            take: 50,
          })
        : [],
    staff
      ? db.shift.findMany({
          where: {
            tenantId: c.tenantId,
            OR: [{ openedAt: { gte: start, lte: end } }, { closedAt: null }],
          },
          include: { sales: true, refunds: true, movements: true },
          orderBy: { openedAt: 'desc' },
        })
      : [],
    db.visit.findMany({
      where: {
        tenantId: c.tenantId,
        ...(!staff ? { memberId: { in: nonStaffIds } } : {}),
        OR: [{ enteredAt: { gte: start, lte: end } }, { exitedAt: null }],
      },
      orderBy: { enteredAt: 'desc' },
      take: 1000,
    }),
    db.staffAttendance.findMany({
      where: {
        tenantId: c.tenantId,
        ...(c.role !== 'OWNER' ? { userId: c.userId } : {}),
        OR: [{ enteredAt: { gte: start, lte: end } }, { exitedAt: null }],
      },
      orderBy: { enteredAt: 'desc' },
    }),
    db.appointment.findMany({
      where: {
        tenantId: c.tenantId,
        ...(!staff ? { memberId: { in: nonStaffIds } } : {}),
        ...(c.role === 'TRAINER' ? { trainerId: c.userId } : {}),
      },
      orderBy: { startsAt: 'desc' },
      take: 200,
    }),
    db.schedule.findMany({ where: { tenantId: c.tenantId }, orderBy: { weekday: 'asc' } }),
    db.scheduleException.findMany({
      where: { tenantId: c.tenantId },
      orderBy: { date: 'desc' },
      take: 100,
    }),
    db.freezeRequest.findMany({
      where: {
        tenantId: c.tenantId,
        ...(!staff ? { memberId: { in: nonStaffIds } } : {}),
        status: 'PENDING',
      },
      orderBy: { createdAt: 'desc' },
    }),
    c.role === 'OWNER'
      ? db.auditLog.findMany({
          where: { tenantId: c.tenantId },
          orderBy: { createdAt: 'desc' },
          take: 100,
        })
      : [],
    c.role === 'CLIENT'
      ? db.notification.findMany({
          where: { tenantId: c.tenantId, memberId: { in: nonStaffIds } },
          orderBy: { createdAt: 'desc' },
          take: 50,
        })
      : [],
    c.role === 'OWNER'
      ? db.appNotification.findMany({
          where: { userId: c.userId, tenantId: c.tenantId, readAt: null },
          orderBy: { createdAt: 'desc' },
          take: 10,
        })
      : [],
    staff
      ? db.stockMovement.findMany({
          where: { tenantId: c.tenantId },
          orderBy: { createdAt: 'desc' },
          take: 100,
        })
      : [],
    db.access.findMany({
      where: { userId: c.userId, active: true, tenant: { deletedAt: null } },
      include: { tenant: { select: { id: true, publicId: true, name: true } } },
    }),
    c.role === 'OWNER'
      ? db.saasSubscription.findMany({
          where: { tenantId: c.tenantId },
          include: { payments: { orderBy: { createdAt: 'desc' }, take: 5 } },
          orderBy: { createdAt: 'desc' },
          take: 5,
        })
      : [],
    db.groupClass.findMany({
      where: {
        tenantId: c.tenantId,
        cancelledAt: null,
        OR: [
          { recurrenceDays: { isEmpty: false } },
          { startsAt: { gte: new Date(now.getTime() - DAY_MS) } },
        ],
      },
      include: {
        bookings: {
          where: { status: { not: 'CANCELLED' } },
          include: { member: { select: { id: true, name: true, accessCode: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: [{ scheduleTime: 'asc' }, { startsAt: 'asc' }],
      take: 80,
    }),
    staff
      ? db.sale.findMany({
          where: {
            tenantId: c.tenantId,
            OR: [
              { offlineRecordedAt: null, createdAt: { gte: start, lte: end } },
              { offlineRecordedAt: { gte: start, lte: end } },
            ],
          },
          select: { totalCents: true, method: true },
        })
      : [],
    staff
      ? db.sale.findMany({
          where: { tenantId: c.tenantId, cancelledAt: { gte: start, lte: end } },
          select: { totalCents: true, refundMethod: true },
        })
      : [],
    staff
      ? db.sale.findMany({
          where: { tenantId: c.tenantId, createdAt: { gte: weekCutoff } },
          select: { totalCents: true, createdAt: true, offlineRecordedAt: true },
        })
      : [],
    staff
      ? db.sale.findMany({
          where: { tenantId: c.tenantId, cancelledAt: { gte: weekCutoff } },
          select: { totalCents: true, cancelledAt: true },
        })
      : [],
    staff
      ? db.cashMovement.findMany({
          where: { tenantId: c.tenantId, createdAt: { gte: weekCutoff } },
          select: { amountCents: true, createdAt: true },
        })
      : [],
    db.visit.groupBy({
      by: ['branchId'],
      where: { tenantId: c.tenantId, exitedAt: null },
      _count: { _all: true },
    }),
  ]);

  const memberRows = staff ? (staffMemberRows ?? []) : (preloadedNonStaffMembers ?? []);
  const activePlan = effectivePlan(tenantRecord.saasPlan, tenantRecord.subscriptionExpiresAt);
  const features = { availability: planInfo(activePlan).paidFeatures };
  const visibleNotifications = features.availability ? notifications : [];

  // O(1) user lookup map instead of repeated accesses.find() inside memberRows.map()
  const accessByUserId = new Map(accesses.map((a) => [a.userId, a]));

  const financialSeries = staff
    ? Array.from({ length: 7 }, (_, idx) => {
        const refDate = new Date(now.getTime() - (6 - idx) * DAY_MS);
        const dayStr = localDay(refDate, c.timezone);
        const label = formatInTimeZone(refDate, c.timezone, 'EEE dd', { locale: es });
        const incomeCents = weekSales
          .filter((s) => localDay(s.offlineRecordedAt ?? s.createdAt, c.timezone) === dayStr)
          .reduce((sum, s) => sum + s.totalCents, 0);
        const refundCents = weekRefunds
          .filter((r) => r.cancelledAt && localDay(r.cancelledAt, c.timezone) === dayStr)
          .reduce((sum, r) => sum + r.totalCents, 0);
        const withdrawalCents = weekMovements
          .filter((m) => m.amountCents < 0 && localDay(m.createdAt, c.timezone) === dayStr)
          .reduce((sum, m) => sum + Math.abs(m.amountCents), 0);
        const outflowCents = refundCents + withdrawalCents;
        return {
          day: dayStr,
          label,
          incomeCents,
          outflowCents,
          netCents: incomeCents - outflowCents,
        };
      })
    : [];

  const dailyTotals = cashTotals({
    openingCents: 0,
    sales: daySales,
    refunds: dayRefunds,
    movements: [],
  });

  const currentUserAccess = accessByUserId.get(c.userId);

  return {
    context: c,
    currentUserPublicId: currentUserAccess?.user.publicId ?? '',
    currentUserUsername: currentUserAccess?.user.username ?? null,
    currentUserNeedsEmailVerification:
      !currentUser.emailVerified && !currentUser.phoneNumberVerified,
    dailyTotals,
    financialSeries,
    tenant: {
      ...tenantRecord,
      saasPlan: activePlan,
      whatsappApiToken: c.role === 'OWNER' ? tenantRecord.whatsappApiToken : '',
    },
    features,
    branches,
    tenants: tenants.map((t) => t.tenant),
    saasSubscriptions,
    groupClasses,
    members: memberRows.map((m) => {
      const enrichedMemberships = m.memberships.map((s) => ({
        ...s,
        displayStatus: membershipState(s, now),
        debtCents:
          s.status !== 'CANCELLED' && s.priceCents > s.paidCents
            ? s.priceCents - s.paidCents
            : 0,
      }));
      const totalDebtCents = enrichedMemberships.reduce((sum, s) => sum + s.debtCents, 0);
      const userAccess = m.userId ? accessByUserId.get(m.userId) : undefined;
      return {
        ...m,
        totalDebtCents,
        personPublicId: userAccess?.user.publicId ?? null,
        personUsername: userAccess?.user.username ?? null,
        ...(c.role === 'TRAINER' ? { email: null, phone: null, qrToken: '' } : {}),
        memberships: enrichedMemberships,
      };
    }),
    accesses,
    products,
    plans,
    sales,
    shifts: shifts.map((s) => ({ ...s, totals: cashTotals(s) })),
    visits,
    attendance,
    appointments,
    schedules,
    exceptions,
    freezeRequests,
    logs,
    notifications: visibleNotifications,
    appNotifications,
    stockMovements,
    occupancy,
    reportDay: day,
  };
}
export type Workspace = Awaited<ReturnType<typeof workspace>>;
