import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { KioskScreen } from '@/components/kiosk-screen';

export default async function KioscoPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/gimnasio/login');
  const staffAccess = await db.access.findFirst({
    where: {
      userId: session.user.id,
      active: true,
      role: { in: ['OWNER', 'RECEPTION'] },
    },
    select: { id: true },
  });
  if (!staffAccess) redirect('/personal');
  return <KioskScreen />;
}
