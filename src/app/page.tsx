import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { LandingPage } from '@/components/landing-page';

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return <LandingPage />;
  }
  const staffAccess = await db.access.findFirst({
    where: {
      userId: session.user.id,
      active: true,
      role: { in: ['OWNER', 'RECEPTION', 'TRAINER'] },
    },
    select: { id: true },
  });
  if (staffAccess) redirect('/gym');
  redirect('/personal');
}
