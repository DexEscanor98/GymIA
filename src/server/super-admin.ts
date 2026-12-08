import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { AppError, DAY_MS, dayBounds, ensure, localDay } from '@/lib/domain';
import { effectivePlan, personalPlusPricing, saasPlans } from '@/lib/saas-plans';
import { billingCheckoutIsConfigured } from './legal-acceptance';

const DEFAULT_SUPER_ADMIN_EMAILS = ['bytecservissoluciones@gmail.com'];
const TRASH_RETENTION_DAYS = 30;

function getSuperAdminEmailList(): string[] {
  const raw = process.env.SUPER_ADMIN_EMAILS?.trim();
  const parsed = raw
    ? raw
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : [];
  return Array.from(new Set([...DEFAULT_SUPER_ADMIN_EMAILS, ...parsed]));
}

export function isSuperAdminRecord(user: {
  email: string;
  isSuperAdmin?: boolean | null;
  deletedAt?: Date | null;
}): boolean {
  if (user.deletedAt) return false;
  if (user.isSuperAdmin) return true;
  return getSuperAdminEmailList().includes(user.email.trim().toLowerCase());
}

export async function getSuperAdminSession() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      publicId: true,
      isSuperAdmin: true,
      deletedAt: true,
    },
  });
  if (!user || !isSuperAdminRecord(user)) return null;
  return user;
}

export async function requireSuperAdmin() {
  const session = await auth.api.getSession({ headers: await headers() });
  ensure(session, 'Inicia sesión para continuar.', 401);
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      publicId: true,
      isSuperAdmin: true,
      deletedAt: true,
    },
  });
  if (!user || !isSuperAdminRecord(user)) {
    throw new AppError('Acceso exclusivo para el Super Admin dueño del sistema GymIA.', 403);
  }
  return user;
}

export async function permanentlyDeleteTenant(tenantId: string) {
  await db.$transaction(async (tx) => {
    await tx.groupClassBooking.deleteMany({ where: { tenantId } });
    await tx.groupClass.deleteMany({ where: { tenantId } });
    await tx.sale.deleteMany({ where: { tenantId } });
    await tx.cashMovement.deleteMany({ where: { tenantId } });
    await tx.shift.deleteMany({ where: { tenantId } });
    await tx.stockMovement.deleteMany({ where: { tenantId } });
    await tx.visit.deleteMany({ where: { tenantId } });
    await tx.staffAttendance.deleteMany({ where: { tenantId } });
    await tx.appointment.deleteMany({ where: { tenantId } });
    await tx.schedule.deleteMany({ where: { tenantId } });
    await tx.scheduleException.deleteMany({ where: { tenantId } });
    await tx.freezeRequest.deleteMany({ where: { tenantId } });
    await tx.notification.deleteMany({ where: { tenantId } });
    await tx.appNotification.deleteMany({ where: { tenantId } });
    await tx.auditLog.deleteMany({ where: { tenantId } });
    await tx.membership.deleteMany({ where: { tenantId } });
    await tx.member.deleteMany({ where: { tenantId } });
    await tx.plan.deleteMany({ where: { tenantId } });
    await tx.product.deleteMany({ where: { tenantId } });
    await tx.branch.deleteMany({ where: { tenantId } });
    await tx.access.deleteMany({ where: { tenantId } });
    await tx.tenant.delete({ where: { id: tenantId } });
  });
}

export async function permanentlyDeleteUser(userId: string) {
  await db.$transaction(async (tx) => {
    await tx.member.updateMany({ where: { userId }, data: { userId: null } });
    await tx.member.updateMany({ where: { trainerId: userId }, data: { trainerId: null } });
    await tx.groupClass.updateMany({ where: { trainerId: userId }, data: { trainerId: null } });
    await tx.staffAttendance.deleteMany({ where: { userId } });
    await tx.appNotification.deleteMany({ where: { userId } });
    await tx.access.deleteMany({ where: { userId } });
    await tx.user.delete({ where: { id: userId } });
  });
}

export async function purgeExpiredTrash(now = new Date()) {
  const cutoff = new Date(now.getTime() - TRASH_RETENTION_DAYS * DAY_MS);
  const [expiredTenants, expiredUsers] = await Promise.all([
    db.tenant.findMany({ where: { deletedAt: { lte: cutoff } }, select: { id: true } }),
    db.user.findMany({
      where: { deletedAt: { lte: cutoff }, isSuperAdmin: false },
      select: { id: true },
    }),
  ]);

  let purgedGyms = 0;
  for (const t of expiredTenants) {
    await permanentlyDeleteTenant(t.id);
    purgedGyms += 1;
  }

  let purgedUsers = 0;
  for (const u of expiredUsers) {
    await permanentlyDeleteUser(u.id);
    purgedUsers += 1;
  }

  return { purgedGyms, purgedUsers };
}

export async function loadSuperAdminDashboard() {
  const now = new Date();
  const { start: startOfToday } = dayBounds(
    localDay(now, 'America/Mexico_City'),
    'America/Mexico_City',
  );
  const last30Days = new Date(now.getTime() - 30 * DAY_MS);

  const [
    totalUsers,
    totalGyms,
    totalMembers,
    visitsToday,
    activeGroupClasses,
    tenants,
    trashedTenants,
    users,
    trashedUsers,
    saasSubscriptions,
    athleteSubscriptions,
    nutritionistRequests,
    recentAuditLogs,
    recentLegalAcceptances,
    sales30dAgg,
  ] = await Promise.all([
    db.user.count({ where: { deletedAt: null } }),
    db.tenant.count({ where: { deletedAt: null } }),
    db.member.count({ where: { tenant: { deletedAt: null } } }),
    db.visit.count({ where: { enteredAt: { gte: startOfToday } } }),
    db.groupClass.count({ where: { cancelledAt: null, tenant: { deletedAt: null } } }),
    db.tenant.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 250,
      include: {
        accesses: {
          where: { active: true },
          include: {
            user: {
              select: { id: true, name: true, email: true, phoneNumber: true, publicId: true },
            },
          },
        },
        _count: {
          select: {
            branches: true,
            members: true,
            products: true,
            groupClasses: true,
          },
        },
        saasSubscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 2,
          include: {
            payments: { orderBy: { createdAt: 'desc' }, take: 3 },
          },
        },
      },
    }),
    db.tenant.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: 'desc' },
      take: 100,
      include: {
        _count: { select: { branches: true, members: true } },
      },
    }),
    db.user.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 350,
      select: {
        id: true,
        publicId: true,
        name: true,
        email: true,
        username: true,
        phoneNumber: true,
        emailVerified: true,
        phoneNumberVerified: true,
        isSuperAdmin: true,
        createdAt: true,
        athleteProfile: {
          select: {
            id: true,
            personalPlan: true,
            goal: true,
            customGymName: true,
            subscriptions: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: {
                status: true,
                billingInterval: true,
                amountCents: true,
                currentPeriodEnd: true,
              },
            },
          },
        },
        accesses: {
          where: { active: true, tenant: { deletedAt: null } },
          select: {
            id: true,
            role: true,
            tenant: { select: { id: true, name: true, slug: true } },
          },
        },
      },
    }),
    db.user.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: 'desc' },
      take: 150,
      select: {
        id: true,
        publicId: true,
        name: true,
        email: true,
        username: true,
        deletedAt: true,
        deletedReason: true,
        createdAt: true,
      },
    }),
    db.saasSubscription.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        tenant: { select: { id: true, name: true, slug: true, publicId: true } },
        payments: { orderBy: { createdAt: 'desc' }, take: 3 },
      },
    }),
    db.athleteSubscription.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        profile: {
          select: {
            user: { select: { id: true, name: true, email: true, username: true, publicId: true } },
          },
        },
        payments: { orderBy: { createdAt: 'desc' }, take: 3 },
      },
    }),
    db.nutritionistRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        profile: {
          select: {
            user: { select: { id: true, name: true, email: true, phoneNumber: true } },
          },
        },
      },
    }),
    db.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 60,
    }),
    db.legalAcceptance.findMany({
      orderBy: { acceptedAt: 'desc' },
      take: 40,
    }),
    db.sale.aggregate({
      where: {
        createdAt: { gte: last30Days },
        cancelledAt: null,
        shift: { tenant: { deletedAt: null } },
      },
      _sum: { totalCents: true },
      _count: { _all: true },
    }),
  ]);

  const planDistribution: Record<keyof typeof saasPlans, number> = {
    FREE: 0,
    LITE: 0,
    BASIC: 0,
    STANDARD: 0,
    PREMIUM: 0,
  };

  let estimatedGymMrrCents = 0;
  let paidGymsCount = 0;

  const enrichedGyms = tenants.map((t) => {
    const activePlan = effectivePlan(t.saasPlan, t.subscriptionExpiresAt, now);
    planDistribution[activePlan] += 1;
    if (activePlan !== 'FREE') {
      paidGymsCount += 1;
      estimatedGymMrrCents += saasPlans[activePlan].priceCents;
    }
    const ownerAccess = t.accesses.find((a) => a.role === 'OWNER');
    const staffCount = t.accesses.filter((a) =>
      ['OWNER', 'RECEPTION', 'TRAINER'].includes(a.role),
    ).length;
    const latestSub = t.saasSubscriptions[0] || null;
    return {
      id: t.id,
      publicId: t.publicId,
      name: t.name,
      slug: t.slug,
      color: t.color,
      timezone: t.timezone,
      capacity: t.capacity,
      comfortableCapacity: t.comfortableCapacity,
      saasPlan: t.saasPlan,
      effectivePlan: activePlan,
      subscriptionExpiresAt: t.subscriptionExpiresAt,
      createdAt: t.createdAt,
      whatsappMode: t.whatsappMode,
      owner: ownerAccess?.user || null,
      counts: {
        branches: t._count.branches,
        members: t._count.members,
        products: t._count.products,
        groupClasses: t._count.groupClasses,
        staff: staffCount,
      },
      latestSubscription: latestSub
        ? {
            id: latestSub.id,
            plan: latestSub.plan,
            status: latestSub.status,
            billingInterval: latestSub.billingInterval,
            amountCents: latestSub.amountCents,
            currentPeriodEnd: latestSub.currentPeriodEnd,
          }
        : null,
    };
  });

  let activePlusCount = 0;
  let estimatedPlusMrrCents = 0;
  let staffUsersCount = 0;

  const enrichedUsers = users.map((u) => {
    const hasStaff = u.accesses.some((a) => ['OWNER', 'RECEPTION', 'TRAINER'].includes(a.role));
    if (hasStaff) staffUsersCount += 1;
    const isPlus = u.athleteProfile?.personalPlan === 'COACH';
    if (isPlus) {
      activePlusCount += 1;
      estimatedPlusMrrCents += personalPlusPricing.monthlyCents;
    }
    return {
      id: u.id,
      publicId: u.publicId,
      name: u.name,
      email: u.email,
      username: u.username,
      phoneNumber: u.phoneNumber,
      emailVerified: u.emailVerified,
      phoneNumberVerified: u.phoneNumberVerified,
      isSuperAdmin: isSuperAdminRecord(u),
      dbSuperAdmin: u.isSuperAdmin,
      createdAt: u.createdAt,
      personalPlan: u.athleteProfile?.personalPlan || 'FREE',
      goal: u.athleteProfile?.goal || '',
      customGymName: u.athleteProfile?.customGymName || '',
      latestPlusSub: u.athleteProfile?.subscriptions[0] || null,
      roles: u.accesses.map((a) => ({
        accessId: a.id,
        role: a.role,
        tenantId: a.tenant.id,
        tenantName: a.tenant.name,
      })),
    };
  });

  const daysUntilPurge = (deletedAt: Date | null) => {
    if (!deletedAt) return TRASH_RETENTION_DAYS;
    const purgeTime = deletedAt.getTime() + TRASH_RETENTION_DAYS * DAY_MS;
    return Math.max(0, Math.ceil((purgeTime - now.getTime()) / DAY_MS));
  };

  const tenantNameMap = new Map([
    ...tenants.map((t) => [t.id, t.name] as const),
    ...trashedTenants.map((t) => [t.id, `${t.name} (Papelera)`] as const),
  ]);

  return {
    generatedAt: now.toISOString(),
    kpis: {
      totalUsers,
      staffUsersCount,
      athletesCount: Math.max(0, totalUsers - staffUsersCount),
      totalGyms,
      paidGymsCount,
      activePlusCount,
      totalMembers,
      visitsToday,
      activeGroupClasses,
      estimatedGymMrrCents,
      estimatedPlusMrrCents,
      estimatedTotalMrrCents: estimatedGymMrrCents + estimatedPlusMrrCents,
      gymSales30dCents: sales30dAgg._sum.totalCents || 0,
      gymSales30dCount: sales30dAgg._count._all || 0,
      trashCount: trashedTenants.length + trashedUsers.length,
    },
    planDistribution,
    systemHealth: {
      mercadoPagoConfigured: billingCheckoutIsConfigured(),
      paymentMode: process.env.GYMIA_PAYMENT_MODE || 'production',
      emailConfigured: Boolean(
        process.env.BREVO_API_KEY?.trim() || process.env.RESEND_API_KEY?.trim(),
      ),
      smsConfigured: Boolean(
        process.env.TWILIO_ACCOUNT_SID?.trim() &&
          process.env.TWILIO_AUTH_TOKEN?.trim() &&
          process.env.TWILIO_VERIFY_SERVICE_SID?.trim(),
      ),
      configuredSuperAdminEmails: getSuperAdminEmailList(),
    },
    gyms: enrichedGyms,
    users: enrichedUsers,
    trash: {
      retentionDays: TRASH_RETENTION_DAYS,
      gyms: trashedTenants.map((t) => ({
        id: t.id,
        publicId: t.publicId,
        name: t.name,
        slug: t.slug,
        saasPlan: t.saasPlan,
        membersCount: t._count.members,
        branchesCount: t._count.branches,
        deletedAt: t.deletedAt,
        deletedReason: t.deletedReason,
        daysRemaining: daysUntilPurge(t.deletedAt),
        purgeAt: t.deletedAt
          ? new Date(t.deletedAt.getTime() + TRASH_RETENTION_DAYS * DAY_MS)
          : null,
      })),
      users: trashedUsers.map((u) => ({
        id: u.id,
        publicId: u.publicId,
        name: u.name,
        email: u.email,
        username: u.username,
        deletedAt: u.deletedAt,
        deletedReason: u.deletedReason,
        daysRemaining: daysUntilPurge(u.deletedAt),
        purgeAt: u.deletedAt
          ? new Date(u.deletedAt.getTime() + TRASH_RETENTION_DAYS * DAY_MS)
          : null,
      })),
    },
    saasSubscriptions: saasSubscriptions.map((s) => ({
      id: s.id,
      tenantId: s.tenantId,
      tenantName: s.tenant.name,
      tenantPublicId: s.tenant.publicId,
      plan: s.plan,
      status: s.status,
      billingInterval: s.billingInterval,
      amountCents: s.amountCents,
      currentPeriodEnd: s.currentPeriodEnd,
      createdAt: s.createdAt,
      paymentsCount: s.payments.length,
    })),
    athleteSubscriptions: athleteSubscriptions.map((s) => ({
      id: s.id,
      userId: s.profile.user.id,
      userName: s.profile.user.name,
      userEmail: s.profile.user.email,
      username: s.profile.user.username,
      status: s.status,
      billingInterval: s.billingInterval,
      amountCents: s.amountCents,
      currentPeriodEnd: s.currentPeriodEnd,
      createdAt: s.createdAt,
      paymentsCount: s.payments.length,
    })),
    nutritionistRequests: nutritionistRequests.map((r) => ({
      id: r.id,
      goal: r.goal,
      message: r.message,
      status: r.status,
      createdAt: r.createdAt,
      userName: r.profile.user.name,
      userEmail: r.profile.user.email,
      userPhone: r.profile.user.phoneNumber,
    })),
    recentAuditLogs: recentAuditLogs.map((l) => ({
      id: l.id,
      tenantName: tenantNameMap.get(l.tenantId) || l.tenantId,
      action: l.action,
      entityId: l.entityId,
      createdAt: l.createdAt,
    })),
    recentLegalAcceptances: recentLegalAcceptances.map((a) => ({
      id: a.id,
      flow: a.flow,
      plan: a.plan,
      amountCents: a.amountCents,
      billingInterval: a.billingInterval,
      documentType: a.documentType,
      documentVersion: a.documentVersion,
      acceptedAt: a.acceptedAt,
    })),
  };
}
