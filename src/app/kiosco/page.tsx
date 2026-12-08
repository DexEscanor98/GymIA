import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { loadKioskPayload } from '@/server/kiosk';
import { KioskScreen } from '@/components/kiosk-screen';

export default async function KioscoPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/gimnasio/login');

  const initialData = await loadKioskPayload(session.user.id);
  if (!initialData) redirect('/personal');

  return <KioskScreen initialData={initialData} />;
}
