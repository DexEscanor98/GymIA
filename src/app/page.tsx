import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { LandingPage } from '@/components/landing-page';

export default async function Home() {
  const reqHeaders = await headers();
  const cookieHeader = reqHeaders.get('cookie') || '';
  if (!cookieHeader.includes('better-auth.')) {
    return <LandingPage />;
  }
  const session = await auth.api.getSession({ headers: reqHeaders });
  if (!session) {
    return <LandingPage />;
  }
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
  redirect('/personal');
}
