import { db } from '@/lib/db';
import { DAY_MS, memberCanJoinClass, membershipState, openStatus } from '@/lib/domain';
import { expiringWarning, membershipDaysLeft } from '@/lib/access-codes';
import { effectivePlan, planInfo } from '@/lib/saas-plans';

export async function loadPersonalPayload(userId: string) {
  // Fetch user & profile in parallel (read-first avoids unnecessary UPDATE write locks)
  const [user, existingProfile] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: userId },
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
    }),
    db.athleteProfile.findUnique({ where: { userId } }),
  ]);

  const profile =
    existingProfile ??
    (await db.athleteProfile.upsert({
      where: { userId },
      create: { userId, publicId: user.publicId },
      update: {},
    }));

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
    userMemberships,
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
      where: { userId, active: true, tenant: { deletedAt: null } },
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
      where: { userId, tenantId: null, readAt: null },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    db.member.findMany({
      where: { userId, tenant: { deletedAt: null } },
      include: {
        tenant: { select: { name: true } },
        memberships: { orderBy: { endsAt: 'desc' } },
      },
    }),
  ]);

  const now = new Date();
  const expiredCoach =
    profile.personalPlan === 'COACH' &&
    (!subscription ||
      !['ACTIVE', 'CANCELLED'].includes(subscription.status) ||
      (subscription.currentPeriodEnd && subscription.currentPeriodEnd <= now));

  const memberByTenant = new Map(userMemberships.map((m) => [m.tenantId, m]));

  const [linkedGymsRaw, rawGymVisits] = await Promise.all([
    gymLinks.length
      ? Promise.all(
          gymLinks.map(async (link) => {
            const tenant = link.tenant;
            const member = memberByTenant.get(tenant.id);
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
            ] = await Promise.all([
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
      : Promise.resolve([]),
    userMemberships.length
      ? db.visit.findMany({
          where: { memberId: { in: userMemberships.map((m) => m.id) } },
          orderBy: { enteredAt: 'desc' },
          take: 60,
        })
      : Promise.resolve([]),
    expiredCoach
      ? db.athleteProfile
          .update({ where: { id: profile.id }, data: { personalPlan: 'FREE' } })
          .catch(() => null)
      : Promise.resolve(null),
  ]);

  const linkedGyms = linkedGymsRaw.filter((g): g is NonNullable<typeof g> => Boolean(g));
  const branchNameById = new Map<string, string>();
  for (const g of linkedGyms) {
    for (const b of g.branches) branchNameById.set(b.id, b.name);
  }
  const missingBranchIds = Array.from(
    new Set(rawGymVisits.map((v) => v.branchId).filter((id) => !branchNameById.has(id))),
  );
  if (missingBranchIds.length) {
    const extraBranches = await db.branch.findMany({
      where: { id: { in: missingBranchIds } },
      select: { id: true, name: true },
    });
    for (const b of extraBranches) branchNameById.set(b.id, b.name);
  }

  const tenantNameByMember = new Map(userMemberships.map((m) => [m.id, m.tenant.name]));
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

  const freshProfile = expiredCoach ? { ...profile, personalPlan: 'FREE' as const } : profile;
  const todayStr = now.toISOString().slice(0, 10);
  const waterMlToday = profile.waterLoggedDay === todayStr ? profile.waterMlToday : 0;

  return {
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
    linkedGyms,
    appNotifications,
  };
}
