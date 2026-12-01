import { redirect } from 'next/navigation';
import { getSignedInUser } from '@/lib/admin-server';
import { loginUrl } from '@/lib/auth';
import { AdminShell } from '../admin-shell';
import { AnalyticsClient } from './analytics-client';

export default async function AnalyticsPage() {
  const me = await getSignedInUser();
  if (!me.ok) redirect(loginUrl('/admin-252755/analytics'));

  return (
    <AdminShell user={me.data} current="/admin-252755/analytics">
      <div className="adm-head">
        <div>
          <span className="adm-eyebrow">Analytics</span>
          <h1>Traffic and readers</h1>
          <p>Visits, sources and article engagement across the public site.</p>
        </div>
      </div>
      <AnalyticsClient />
    </AdminShell>
  );
}
