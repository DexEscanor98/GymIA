import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db } from '@/lib/db';
import { DAY_MS, ensure } from '@/lib/domain';
import { isValidUsername, normalizeUsername } from '@/lib/access-codes';
import { errorResponse, json, readBody, sameOrigin } from '@/server/http';
import {
  loadSuperAdminDashboard,
  permanentlyDeleteTenant,
  permanentlyDeleteUser,
  purgeExpiredTrash,
  requireSuperAdmin,
} from '@/server/super-admin';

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

    // ==================== GYMS: EDIT / PLAN / TRASH / RESTORE / PURGE ====================
    if (body.action === 'gym.edit') {
      const d = z
        .object({
          tenantId: z.string().min(1),
          name: z.string().trim().min(2).max(80),
          slug: z
            .string()
            .trim()
            .toLowerCase()
            .regex(/^[a-z0-9][a-z0-9-]{2,39}$/, 'El slug solo permite letras minúsculas, números y guiones.'),
          color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
          timezone: z.string().trim().min(3).max(80),
          capacity: z.coerce.number().int().min(1).max(100000),
          comfortableCapacity: z.coerce.number().int().min(1).max(100000),
          saasPlan: z.enum(['FREE', 'LITE', 'BASIC', 'STANDARD', 'PREMIUM']),
          expiresMode: z.enum(['KEEP', 'NONE', 'DAYS']).default('KEEP'),
          days: z.coerce.number().int().min(1).max(3650).optional(),
          whatsappMode: z.enum(['FREE_LINK', 'API']).default('FREE_LINK'),
        })
        .parse(body);

      const tenant = await db.tenant.findUnique({ where: { id: d.tenantId } });
      ensure(tenant, 'Gimnasio no encontrado.', 404);
      ensure(
        d.comfortableCapacity <= d.capacity,
        'La capacidad cómoda no puede superar la capacidad máxima.',
      );

      if (d.slug !== tenant.slug) {
        const dup = await db.tenant.findUnique({ where: { slug: d.slug }, select: { id: true } });
        ensure(!dup, 'Ese identificador (slug) ya pertenece a otro gimnasio.', 409);
      }

      let nextExpires = tenant.subscriptionExpiresAt;
      if (d.saasPlan === 'FREE' || d.expiresMode === 'NONE') {
        nextExpires = null;
      } else if (d.expiresMode === 'DAYS' && d.days) {
        nextExpires = new Date(Date.now() + d.days * DAY_MS);
      }

      await db.$transaction(async (tx) => {
        await tx.tenant.update({
          where: { id: tenant.id },
          data: {
            name: d.name,
            slug: d.slug,
            color: d.color,
            timezone: d.timezone,
            capacity: d.capacity,
            comfortableCapacity: d.comfortableCapacity,
            saasPlan: d.saasPlan,
            subscriptionExpiresAt: nextExpires,
            whatsappMode: d.whatsappMode,
          },
        });
        await tx.auditLog.create({
          data: {
            tenantId: tenant.id,
            actorId: admin.id,
            action: 'superadmin.gym.edit',
            entityId: tenant.id,
            details: {
              name: d.name,
              slug: d.slug,
              saasPlan: d.saasPlan,
              expiresAt: nextExpires?.toISOString() ?? null,
              byEmail: admin.email,
            },
          },
        });
      });

      return json({ ok: true, message: `Gimnasio "${d.name}" actualizado.` });
    }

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

      return json({ ok: true, message: `Plan de ${tenant.name} actualizado a ${d.saasPlan}.` });
    }

    if (body.action === 'gym.trash') {
      const d = z
        .object({
          tenantId: z.string().min(1),
          reason: z.string().trim().max(300).optional(),
        })
        .parse(body);

      const tenant = await db.tenant.findUnique({ where: { id: d.tenantId } });
      ensure(tenant, 'Gimnasio no encontrado.', 404);

      await db.$transaction(async (tx) => {
        await tx.tenant.update({
          where: { id: tenant.id },
          data: {
            deletedAt: new Date(),
            deletedReason: d.reason || 'Enviado a papelera por Super Admin',
          },
        });
        await tx.access.updateMany({ where: { tenantId: tenant.id }, data: { active: false } });
        await tx.auditLog.create({
          data: {
            tenantId: tenant.id,
            actorId: admin.id,
            action: 'superadmin.gym.trash',
            entityId: tenant.id,
            details: { reason: d.reason || '', byEmail: admin.email },
          },
        });
      });

      return json({
        ok: true,
        message: `"${tenant.name}" fue enviado a la Papelera (se conservará 30 días antes de eliminarse).`,
      });
    }

    if (body.action === 'gym.restore') {
      const d = z.object({ tenantId: z.string().min(1) }).parse(body);
      const tenant = await db.tenant.findUnique({ where: { id: d.tenantId } });
      ensure(tenant, 'Gimnasio no encontrado.', 404);

      await db.$transaction(async (tx) => {
        await tx.tenant.update({
          where: { id: tenant.id },
          data: { deletedAt: null, deletedReason: null },
        });
        await tx.access.updateMany({
          where: { tenantId: tenant.id, user: { deletedAt: null } },
          data: { active: true },
        });
        await tx.auditLog.create({
          data: {
            tenantId: tenant.id,
            actorId: admin.id,
            action: 'superadmin.gym.restore',
            entityId: tenant.id,
            details: { byEmail: admin.email },
          },
        });
      });

      return json({ ok: true, message: `"${tenant.name}" fue restaurado desde la Papelera.` });
    }

    if (body.action === 'gym.purge') {
      const d = z.object({ tenantId: z.string().min(1) }).parse(body);
      const tenant = await db.tenant.findUnique({ where: { id: d.tenantId } });
      ensure(tenant, 'Gimnasio no encontrado.', 404);
      ensure(tenant.deletedAt, 'Primero envía el gimnasio a la Papelera antes de eliminarlo definitivamente.', 400);
      await permanentlyDeleteTenant(tenant.id);
      return json({ ok: true, message: `Gimnasio "${tenant.name}" eliminado permanentemente.` });
    }

    // ==================== USERS: EDIT / PLUS / ROLE / TRASH / RESTORE / PURGE ====================
    if (body.action === 'user.edit') {
      const d = z
        .object({
          userId: z.string().min(1),
          name: z.string().trim().min(2).max(100),
          email: z.string().trim().email().toLowerCase(),
          username: z.string().trim().max(30).optional().default(''),
          phoneNumber: z.string().trim().max(30).optional().default(''),
          emailVerified: z.boolean(),
          personalPlan: z.enum(['FREE', 'COACH']),
          plusDays: z.coerce.number().int().min(1).max(3650).optional().default(30),
          isSuperAdmin: z.boolean(),
        })
        .parse(body);

      const target = await db.user.findUnique({
        where: { id: d.userId },
        select: { id: true, publicId: true, email: true, username: true, isSuperAdmin: true },
      });
      ensure(target, 'Usuario no encontrado.', 404);
      ensure(
        target.id !== admin.id || d.isSuperAdmin,
        'No puedes quitarte tu propio permiso de Super Admin.',
        400,
      );

      if (d.email !== target.email) {
        const dupEmail = await db.user.findUnique({ where: { email: d.email }, select: { id: true } });
        ensure(!dupEmail, 'Ese correo ya está registrado por otro usuario.', 409);
      }

      let normalizedUsername: string | null = null;
      if (d.username) {
        normalizedUsername = normalizeUsername(d.username);
        ensure(
          isValidUsername(normalizedUsername),
          'El @usuario debe tener 3 a 24 caracteres (letras, números, punto o guion bajo).',
        );
        if (normalizedUsername !== target.username) {
          const dupUser = await db.user.findUnique({
            where: { username: normalizedUsername },
            select: { id: true },
          });
          ensure(!dupUser, 'Ese @usuario ya está en uso.', 409);
        }
      }

      const periodEnd = new Date(Date.now() + d.plusDays * DAY_MS);

      await db.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: target.id },
          data: {
            name: d.name,
            email: d.email,
            username: normalizedUsername,
            phoneNumber: d.phoneNumber || null,
            emailVerified: d.emailVerified,
            ...(d.emailVerified ? { gymAccessPendingVerification: false } : {}),
            isSuperAdmin: d.isSuperAdmin,
          },
        });

        const profile = await tx.athleteProfile.upsert({
          where: { userId: target.id },
          create: { userId: target.id, publicId: target.publicId, personalPlan: d.personalPlan },
          update: { personalPlan: d.personalPlan },
        });

        if (d.personalPlan === 'COACH') {
          const existingActive = await tx.athleteSubscription.findFirst({
            where: { profileId: profile.id, status: 'ACTIVE', currentPeriodEnd: { gt: new Date() } },
          });
          if (!existingActive) {
            await tx.athleteSubscription.create({
              data: {
                profileId: profile.id,
                status: 'ACTIVE',
                billingInterval: d.plusDays >= 360 ? 'ANNUAL' : 'MONTHLY',
                amountCents: 0,
                externalReference: `superadmin-edit-${randomUUID()}`,
                currentPeriodEnd: periodEnd,
              },
            });
          }
        } else {
          await tx.athleteSubscription.updateMany({
            where: { profileId: profile.id, status: { in: ['ACTIVE', 'PENDING'] } },
            data: { status: 'CANCELLED', currentPeriodEnd: new Date() },
          });
        }
      });

      return json({ ok: true, message: `Usuario "${d.name}" actualizado correctamente.` });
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
            where: { profileId: profile.id, status: { in: ['ACTIVE', 'PENDING'] } },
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

    if (body.action === 'user.trash') {
      const d = z
        .object({
          userId: z.string().min(1),
          reason: z.string().trim().max(300).optional(),
        })
        .parse(body);
      ensure(d.userId !== admin.id, 'No puedes enviarte a ti mismo a la Papelera.', 400);

      const target = await db.user.findUnique({
        where: { id: d.userId },
        select: { id: true, name: true },
      });
      ensure(target, 'Usuario no encontrado.', 404);

      await db.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: target.id },
          data: {
            deletedAt: new Date(),
            deletedReason: d.reason || 'Enviado a papelera por Super Admin',
          },
        });
        // Close active sessions immediately & suspend gym accesses
        await tx.session.deleteMany({ where: { userId: target.id } });
        await tx.access.updateMany({ where: { userId: target.id }, data: { active: false } });
      });

      return json({
        ok: true,
        message: `"${target.name}" fue enviado a la Papelera (30 días antes de eliminación definitiva).`,
      });
    }

    if (body.action === 'user.restore') {
      const d = z.object({ userId: z.string().min(1) }).parse(body);
      const target = await db.user.findUnique({
        where: { id: d.userId },
        select: { id: true, name: true },
      });
      ensure(target, 'Usuario no encontrado.', 404);

      await db.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: target.id },
          data: { deletedAt: null, deletedReason: null },
        });
        await tx.access.updateMany({
          where: { userId: target.id, tenant: { deletedAt: null } },
          data: { active: true },
        });
      });

      return json({ ok: true, message: `"${target.name}" fue restaurado desde la Papelera.` });
    }

    if (body.action === 'user.purge') {
      const d = z.object({ userId: z.string().min(1) }).parse(body);
      ensure(d.userId !== admin.id, 'No puedes eliminar tu propia cuenta.', 400);
      const target = await db.user.findUnique({
        where: { id: d.userId },
        select: { id: true, name: true, deletedAt: true },
      });
      ensure(target, 'Usuario no encontrado.', 404);
      ensure(target.deletedAt, 'Primero envía el usuario a la Papelera antes de eliminarlo definitivamente.', 400);
      await permanentlyDeleteUser(target.id);
      return json({ ok: true, message: `Usuario "${target.name}" eliminado permanentemente.` });
    }

    if (body.action === 'trash.purgeExpired') {
      const res = await purgeExpiredTrash();
      return json({
        ok: true,
        message:
          res.purgedGyms + res.purgedUsers > 0
            ? `Limpieza completada: ${res.purgedGyms} gimnasio(s) y ${res.purgedUsers} usuario(s) vencidos eliminados.`
            : 'No había elementos con más de 30 días en la Papelera.',
      });
    }

    // ==================== ROLES, SUBSCRIPTIONS, ANNOUNCEMENTS & LEADS ====================
    if (body.action === 'access.setRole') {
      const d = z
        .object({
          accessId: z.string().min(1),
          role: z.enum(['OWNER', 'RECEPTION', 'TRAINER', 'CLIENT']),
        })
        .parse(body);
      await db.access.update({ where: { id: d.accessId }, data: { role: d.role } });
      return json({ ok: true, message: 'Rol actualizado correctamente.' });
    }

    if (body.action === 'subscription.update') {
      const d = z
        .object({
          kind: z.enum(['SAAS', 'PLUS']),
          id: z.string().min(1),
          status: z.enum(['ACTIVE', 'PAUSED', 'PAST_DUE', 'CANCELLED']),
        })
        .parse(body);
      if (d.kind === 'SAAS') {
        const sub = await db.saasSubscription.update({
          where: { id: d.id },
          data: { status: d.status },
        });
        if (d.status === 'CANCELLED') {
          await db.tenant.update({
            where: { id: sub.tenantId },
            data: { saasPlan: 'FREE', subscriptionExpiresAt: null },
          });
        }
      } else {
        const sub = await db.athleteSubscription.update({
          where: { id: d.id },
          data: { status: d.status === 'PAUSED' ? 'PAST_DUE' : d.status },
        });
        if (d.status === 'CANCELLED') {
          await db.athleteProfile.update({
            where: { id: sub.profileId },
            data: { personalPlan: 'FREE' },
          });
        }
      }
      return json({ ok: true, message: 'Suscripción actualizada.' });
    }

    if (body.action === 'announcement.send') {
      const d = z
        .object({
          audience: z.enum(['OWNERS', 'ALL']),
          message: z.string().trim().min(5).max(500),
        })
        .parse(body);

      const batchKey = randomUUID().slice(0, 8);
      if (d.audience === 'OWNERS') {
        const owners = await db.access.findMany({
          where: { role: 'OWNER', active: true, tenant: { deletedAt: null }, user: { deletedAt: null } },
          select: { userId: true, tenantId: true },
        });
        if (owners.length) {
          await db.appNotification.createMany({
            data: owners.map((o) => ({
              userId: o.userId,
              tenantId: o.tenantId,
              kind: 'SUPER_ADMIN_NOTICE',
              message: d.message,
              dedupeKey: `sa-owner-${batchKey}-${o.tenantId}-${o.userId}`,
            })),
            skipDuplicates: true,
          });
        }
        return json({
          ok: true,
          message: `Aviso enviado a ${owners.length} dueño(s) de gimnasio.`,
        });
      }

      const activeUsers = await db.user.findMany({
        where: { deletedAt: null },
        select: { id: true },
        take: 1000,
      });
      if (activeUsers.length) {
        await db.appNotification.createMany({
          data: activeUsers.map((u) => ({
            userId: u.id,
            tenantId: null,
            kind: 'SUPER_ADMIN_NOTICE',
            message: d.message,
            dedupeKey: `sa-all-${batchKey}-${u.id}`,
          })),
          skipDuplicates: true,
        });
      }
      return json({ ok: true, message: `Aviso enviado a ${activeUsers.length} usuario(s).` });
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
