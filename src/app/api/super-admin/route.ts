import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db } from '@/lib/db';
import { DAY_MS, ensure } from '@/lib/domain';
import { errorResponse, json, readBody, sameOrigin } from '@/server/http';
import { loadSuperAdminDashboard, requireSuperAdmin } from '@/server/super-admin';

export async function GET() {
  try {
    await requireSuperAdmin();
    return json(await loadSuperAdminDashboard());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const admin = await requireSuperAdmin();
    const body = (await readBody(request)) as { action?: string; [key: string]: unknown };

    if (body.action === 'gym.setPlan') {
      const d = z
        .object({
          tenantId: z.string().min(1),
          saasPlan: z.enum(['FREE', 'LITE', 'BASIC', 'STANDARD', 'PREMIUM']),
          days: z.coerce.number().int().min(0).max(3650).nullable().optional(),
        })
        .parse(body);

      const tenant = await db.tenant.findUnique({ where: { id: d.tenantId } });
      ensure(tenant, 'Gimnasio no encontrado.', 404);

      const expiresAt =
        d.saasPlan === 'FREE'
          ? null
          : d.days && d.days > 0
            ? new Date(Date.now() + d.days * DAY_MS)
            : null;

      await db.$transaction(async (tx) => {
        await tx.tenant.update({
          where: { id: tenant.id },
          data: { saasPlan: d.saasPlan, subscriptionExpiresAt: expiresAt },
        });
        await tx.auditLog.create({
          data: {
            tenantId: tenant.id,
            actorId: admin.id,
            action: 'superadmin.gym.setPlan',
            entityId: tenant.id,
            details: {
              fromPlan: tenant.saasPlan,
              toPlan: d.saasPlan,
              expiresAt: expiresAt?.toISOString() ?? null,
              byEmail: admin.email,
            },
          },
        });
      });

      return json({
        ok: true,
        message: `Plan de ${tenant.name} actualizado a ${d.saasPlan}.`,
      });
    }

    if (body.action === 'user.setPlus') {
      const d = z
        .object({
          userId: z.string().min(1),
          personalPlan: z.enum(['FREE', 'COACH']),
          days: z.coerce.number().int().min(1).max(3650).optional().default(30),
        })
        .parse(body);

      const targetUser = await db.user.findUnique({
        where: { id: d.userId },
        select: { id: true, name: true, publicId: true },
      });
      ensure(targetUser, 'Usuario no encontrado.', 404);

      const profile = await db.athleteProfile.upsert({
        where: { userId: targetUser.id },
        create: { userId: targetUser.id, publicId: targetUser.publicId },
        update: {},
      });

      const periodEnd = new Date(Date.now() + d.days * DAY_MS);

      await db.$transaction(async (tx) => {
        await tx.athleteProfile.update({
          where: { id: profile.id },
          data: { personalPlan: d.personalPlan },
        });
        if (d.personalPlan === 'COACH') {
          await tx.athleteSubscription.create({
            data: {
              profileId: profile.id,
              status: 'ACTIVE',
              billingInterval: d.days >= 360 ? 'ANNUAL' : 'MONTHLY',
              amountCents: 0,
              externalReference: `superadmin-grant-${randomUUID()}`,
              currentPeriodEnd: periodEnd,
            },
          });
        } else {
          await tx.athleteSubscription.updateMany({
            where: {
              profileId: profile.id,
              status: { in: ['ACTIVE', 'PENDING'] },
            },
            data: { status: 'CANCELLED', currentPeriodEnd: new Date() },
          });
        }
      });

      return json({
        ok: true,
        message:
          d.personalPlan === 'COACH'
            ? `Gymia Plus activado para ${targetUser.name} por ${d.days} días.`
            : `Gymia Plus desactivado para ${targetUser.name}.`,
      });
    }

    if (body.action === 'user.verifyEmail') {
      const d = z.object({ userId: z.string().min(1) }).parse(body);
      const updated = await db.user.update({
        where: { id: d.userId },
        data: { emailVerified: true, gymAccessPendingVerification: false },
        select: { name: true },
      });
      return json({ ok: true, message: `Correo verificado manualmente para ${updated.name}.` });
    }

    if (body.action === 'user.toggleSuperAdmin') {
      const d = z
        .object({ userId: z.string().min(1), isSuperAdmin: z.boolean() })
        .parse(body);
      ensure(
        d.userId !== admin.id || d.isSuperAdmin,
        'No puedes quitarte tu propio permiso de Super Admin.',
        400,
      );
      const updated = await db.user.update({
        where: { id: d.userId },
        data: { isSuperAdmin: d.isSuperAdmin },
        select: { name: true, isSuperAdmin: true },
      });
      return json({
        ok: true,
        message: updated.isSuperAdmin
          ? `${updated.name} ahora tiene permiso de Super Admin.`
          : `Se revocó el permiso de Super Admin a ${updated.name}.`,
      });
    }

    if (body.action === 'nutritionist.setStatus') {
      const d = z
        .object({ id: z.string().min(1), status: z.enum(['PENDING', 'CONTACTED', 'CLOSED']) })
        .parse(body);
      await db.nutritionistRequest.update({ where: { id: d.id }, data: { status: d.status } });
      return json({ ok: true, message: 'Estado de solicitud actualizado.' });
    }

    return json({ error: 'Acción no reconocida.' }, 404);
  } catch (error) {
    return errorResponse(error);
  }
}
