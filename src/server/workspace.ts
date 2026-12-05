import { formatInTimeZone } from 'date-fns-tz';
import { es } from 'date-fns/locale/es';
import { db } from '@/lib/db';
import { cashTotals, DAY_MS, dayBounds, localDay, membershipState } from '@/lib/domain';
import type { Context } from './context';
import { effectivePlan, planInfo } from '@/lib/saas-plans';
export async function workspace(c: Context, reportDay?: string) {
  const [tenantRecord, currentUser] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: c.tenantId } }),
    db.user.findUniqueOrThrow({
      where: { id: c.userId },
      select: {
        emailVerified: true,
        phoneNumberVerified: true,
        gymAccessPendingVerification: true,
      },
    }),
  ]);
  const activePlan = effectivePlan(tenantRecord.saasPlan, tenantRecord.subscriptionExpiresAt);
  const features = { availability: planInfo(activePlan).paidFeatures };
  const staff = c.role === 'OWNER' || c.role === 'RECEPTION';
  const memberWhere = {
    tenantId: c.tenantId,
    ...(c.role === 'CLIENT'
      ? { userId: c.userId }
      : c.role === 'TRAINER'
        ? { trainerId: c.userId }
        : {}),
  };
  const memberRows = await db.member.findMany({
    where: memberWhere,
    include: { memberships: { orderBy: { endsAt: 'desc' } } },
    orderBy: { createdAt: 'desc' },
  });
  const ids = memberRows.map((m) => m.id);
  const day =
      reportDay && /^\d{4}-\d{2}-\d{2}$/.test(reportDay)
        ? reportDay
        : localDay(new Date(), c.timezone),
    { start, end } = dayBounds(day, c.timezone);
  const [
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
  ] = await Promise.all([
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
            where: { tenantId: c.tenantId, memberId: { in: ids } },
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
        ...(!staff ? { memberId: { in: ids } } : {}),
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
        ...(!staff ? { memberId: { in: ids } } : {}),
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
        ...(!staff ? { memberId: { in: ids } } : {}),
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
    c.role === 'CLIENT' && features.availability
      ? db.notification.findMany({
          where: { tenantId: c.tenantId, memberId: { in: ids } },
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
      where: { userId: c.userId, active: true },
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
          { startsAt: { gte: new Date(Date.now() - DAY_MS) } },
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
  ]);
  const [daySales, dayRefunds, weekSales, weekRefunds, weekMovements] = staff
    ? await Promise.all([
        db.sale.findMany({
          where: {
            tenantId: c.tenantId,
            OR: [
              { offlineRecordedAt: null, createdAt: { gte: start, lte: end } },
              { offlineRecordedAt: { gte: start, lte: end } },
            ],
          },
          select: { totalCents: true, method: true },
        }),
        db.sale.findMany({
          where: { tenantId: c.tenantId, cancelledAt: { gte: start, lte: end } },
          select: { totalCents: true, refundMethod: true },
        }),
        db.sale.findMany({
          where: {
            tenantId: c.tenantId,
            createdAt: { gte: new Date(Date.now() - 7 * DAY_MS) },
          },
          select: { totalCents: true, createdAt: true, offlineRecordedAt: true },
        }),
        db.sale.findMany({
          where: {
            tenantId: c.tenantId,
            cancelledAt: { gte: new Date(Date.now() - 7 * DAY_MS) },
          },
          select: { totalCents: true, cancelledAt: true },
        }),
        db.cashMovement.findMany({
          where: {
            tenantId: c.tenantId,
            createdAt: { gte: new Date(Date.now() - 7 * DAY_MS) },
          },
          select: { amountCents: true, createdAt: true },
        }),
      ])
    : [[], [], [], [], []];

  const financialSeries = staff
    ? Array.from({ length: 7 }, (_, idx) => {
        const refDate = new Date(Date.now() - (6 - idx) * DAY_MS);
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
  const occupancy = await db.visit.groupBy({
    by: ['branchId'],
    where: { tenantId: c.tenantId, exitedAt: null },
    _count: { _all: true },
  });
  return {
    context: c,
    currentUserPublicId: accesses.find((access) => access.userId === c.userId)?.user.publicId ?? '',
    currentUserUsername: accesses.find((access) => access.userId === c.userId)?.user.username ?? null,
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
        displayStatus: membershipState(s),
        debtCents:
          s.status !== 'CANCELLED' && s.priceCents > s.paidCents
            ? s.priceCents - s.paidCents
            : 0,
      }));
      const totalDebtCents = enrichedMemberships.reduce((sum, s) => sum + s.debtCents, 0);
      return {
        ...m,
        totalDebtCents,
        personPublicId: m.userId
          ? (accesses.find((access) => access.userId === m.userId)?.user.publicId ?? null)
          : null,
        personUsername: m.userId
          ? (accesses.find((access) => access.userId === m.userId)?.user.username ?? null)
          : null,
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
    notifications,
    appNotifications,
    stockMovements,
    occupancy,
    reportDay: day,
  };
}
export type Workspace = Awaited<ReturnType<typeof workspace>>;
