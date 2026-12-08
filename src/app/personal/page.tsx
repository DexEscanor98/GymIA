import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { PersonalDashboard, type PersonalPayload } from '@/components/personal-dashboard';
import { billingCheckoutIsConfigured } from '@/server/legal-acceptance';
import { loadPersonalPayload } from '@/server/personal';
import { serializeForClient } from '@/server/http';

export default async function PersonalPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/login');
  const staffAccess = await db.access.findFirst({
    where: {
      userId: session.user.id,
      active: true,
      role: { in: ['OWNER', 'RECEPTION', 'TRAINER'] },
      user: { deletedAt: null },
      tenant: { deletedAt: null },
    },
    select: { id: true },
  });
  if (staffAccess) redirect('/gym');

  const initialData = await loadPersonalPayload(session.user.id)
    .then((raw) => serializeForClient<PersonalPayload>(raw))
    .catch(() => null);

  return (
    <PersonalDashboard
      user={{ name: session.user.name, email: session.user.email }}
      legalCheckoutReady={billingCheckoutIsConfigured()}
      initialData={initialData}
    />
  );
}
