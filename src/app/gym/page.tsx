import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { Dashboard } from '@/components/dashboard';
import { billingCheckoutIsConfigured } from '@/server/legal-acceptance';
import { workspace } from '@/server/workspace';
import { serializeForClient } from '@/server/http';
import type { WorkspaceData } from '@/lib/workspace-types';

export default async function GymPortalPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/gimnasio/login');
  const staffAccess = await db.access.findFirst({
    where: {
      userId: session.user.id,
      active: true,
      role: { in: ['OWNER', 'RECEPTION', 'TRAINER'] },
      user: { deletedAt: null },
      tenant: { deletedAt: null },
    },
    include: { tenant: { select: { timezone: true } } },
    orderBy: { id: 'asc' },
  });
  if (!staffAccess) redirect('/personal');

  const initialData = await workspace({
    tenantId: staffAccess.tenantId,
    userId: session.user.id,
    role: staffAccess.role,
    timezone: staffAccess.tenant.timezone,
  })
    .then((raw) => serializeForClient<WorkspaceData>(raw))
    .catch(() => null);

  return (
    <Dashboard
      user={{ name: session.user.name, email: session.user.email }}
      legalCheckoutReady={billingCheckoutIsConfigured()}
      initialData={initialData}
    />
  );
}
