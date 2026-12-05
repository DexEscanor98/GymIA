import { redirect } from 'next/navigation';
import { getSuperAdminSession, loadSuperAdminDashboard } from '@/server/super-admin';
import { serializeForClient } from '@/server/http';
import {
  SuperAdminDashboard,
  type SuperAdminClientData,
} from '@/components/super-admin-dashboard';

export default async function SuperAdminPage() {
  const admin = await getSuperAdminSession();
  if (!admin) redirect('/admin/login');

  const raw = await loadSuperAdminDashboard();
  const initialData = serializeForClient<SuperAdminClientData>(raw);

  return (
    <SuperAdminDashboard
      admin={{ id: admin.id, name: admin.name, email: admin.email }}
      initialData={initialData}
    />
  );
}
