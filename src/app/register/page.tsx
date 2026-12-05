import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth-form';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ gym?: string }>;
}) {
  const { gym } = await searchParams;
  if (gym === '1') redirect('/gimnasio/registro');
  return <AuthForm register portal="user" />;
}
