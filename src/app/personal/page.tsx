import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { PersonalDashboard } from '@/components/personal-dashboard';
import { billingCheckoutIsConfigured } from '@/server/legal-acceptance';

export default async function PersonalPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/login');
  const staffAccess = await db.access.findFirst({
    where: {
      userId: session.user.id,
      active: true,
      role: { in: ['OWNER', 'RECEPTION', 'TRAINER'] },
    },
    select: { id: true },
  });
  if (staffAccess) redirect('/gym');
  return (
    <PersonalDashboard
      user={{ name: session.user.name, email: session.user.email }}
      legalCheckoutReady={billingCheckoutIsConfigured()}
    />
  );
}
