import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/server/super-admin';
import { SuperAdminLoginForm } from '@/components/super-admin-login-form';

export default async function SuperAdminLoginPage() {
  const admin = await getSuperAdminSession();
  if (admin) redirect('/admin');
  return <SuperAdminLoginForm />;
}
