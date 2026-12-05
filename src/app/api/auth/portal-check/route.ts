import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { ensure } from '@/lib/domain';
import { errorResponse, json } from '@/server/http';
import { isSuperAdminRecord } from '@/server/super-admin';

export async function GET(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    ensure(session, 'Inicia sesión para continuar.', 401);

    const portal = new URL(request.url).searchParams.get('portal');
    ensure(portal === 'user' || portal === 'gym' || portal === 'admin', 'Portal no válido.', 400);

    const account = await db.user.findUnique({
      where: { id: session.user.id },
      select: { email: true, isSuperAdmin: true, deletedAt: true },
    });
    if (!account || account.deletedAt) {
      return json({
        allowed: false,
        redirectTo: '/login',
        error: 'Esta cuenta está suspendida o en papelera. Contacta al administrador de GymIA.',
      });
    }

    if (portal === 'admin') {
      if (!isSuperAdminRecord(account)) {
        return json({
          allowed: false,
          redirectTo: '/login',
          error: 'Esta cuenta no tiene permisos de Super Admin del sistema GymIA.',
        });
      }
      return json({ allowed: true, destination: '/admin', role: 'SUPER_ADMIN' });
    }

    const staffAccess = await db.access.findFirst({
      where: {
        userId: session.user.id,
        active: true,
        tenant: { deletedAt: null },
        role: { in: ['OWNER', 'RECEPTION', 'TRAINER'] },
      },
      select: { role: true },
    });

    const isStaff = Boolean(staffAccess);

    if (portal === 'user' && isStaff) {
      return json({
        allowed: false,
        redirectTo: '/gimnasio/login',
        error:
          'Esta cuenta pertenece al equipo de un gimnasio (Dueño, Recepción o Entrenador). Inicia sesión desde el portal de Gimnasios.',
      });
    }

    if (portal === 'gym' && !isStaff) {
      return json({
        allowed: false,
        redirectTo: '/login',
        error:
          'Esta cuenta no tiene acceso de dueño o personal de gimnasio. Si eres usuario/atleta, inicia sesión desde Acceso Usuarios.',
      });
    }

    return json({
      allowed: true,
      destination: isStaff ? '/gym' : '/personal',
      role: staffAccess?.role ?? 'USER',
    });
  } catch (error) {
    return errorResponse(error);
  }
}
