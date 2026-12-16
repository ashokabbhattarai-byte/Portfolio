import { redirect } from 'next/navigation';
import { getSignedInUser } from '@/lib/admin-server';
import { loginUrl } from '@/lib/auth';
import { AdminShell } from '../admin-shell';
import { MaintenancePanel } from './maintenance-panel';

export default async function SettingsPage() {
  const me = await getSignedInUser();
  const path = '/admin-252755/settings';
  if (!me.ok) redirect(loginUrl(path));
  if (me.data.role !== 'ADMIN') redirect('/admin-252755');
  return (
    <AdminShell user={me.data} current={path}>
      <div className="adm-head">
        <div>
          <span className="adm-eyebrow">Settings · Supabase</span>
          <h1>Database maintenance</h1>
          <p>Review expired records and manage cleanup runs.</p>
        </div>
      </div>
      <MaintenancePanel />
    </AdminShell>
  );
}
