import { redirect } from 'next/navigation';
import { hashRouteSlug } from '@/lib/url-hash';

const ROUTES: Record<string, string> = {
  personal: '/personal',
  gym: '/gym',
  kiosco: '/kiosco',
  'setup-gym': '/setup-gym',
  login: '/login',
  register: '/register',
};

export default async function HashedRoutePage({
  params,
}: {
  params: Promise<{ hash: string }>;
}) {
  const { hash } = await params;
  for (const [key, target] of Object.entries(ROUTES)) {
    if (hashRouteSlug(key) === hash) {
      redirect(target);
    }
  }
  redirect('/');
}
