'use client';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { CleanupCounts } from '@portfolio/types';
import { adminApi } from '@/lib/admin-api';
import styles from './settings.module.css';

const categories = [
  ['sessions', 'Expired sessions'],
  ['blogPreviews', 'Blog preview links'],
  ['publisherRates', 'Publishing rate counters'],
  ['cronLog', 'Portfolio job logs'],
] as const;
const number = (n: number) => n.toLocaleString('en-US');
const total = (counts: CleanupCounts) =>
  categories.reduce((sum, [key]) => sum + counts[key], 0);
const date = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kathmandu',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function MaintenancePanel() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState('');
  const stats = useQuery({
    queryKey: ['admin', 'maintenance'],
    queryFn: adminApi.maintenance.stats,
    retry: false,
    staleTime: 0,
  });
  const run = useMutation({
    mutationFn: adminApi.maintenance.cleanup,
    retry: false,
    onSuccess: async (counts) => {
      setMessage(`Cleanup complete. Removed ${number(total(counts))} records.`);
      await stats.refetch();
    },
    onError: () => {
      void stats.refetch();
    },
  });
  const budget = useMutation({
    mutationFn: adminApi.maintenance.setBudget,
    retry: false,
    onSettled: async () => {
      await stats.refetch();
    },
  });
  const busy = stats.isFetching || run.isPending || budget.isPending;
  const data = stats.data;
  const expires = data?.reducedUntil;
  const refresh = stats.refetch;
  useEffect(() => {
    if (!expires) return;
    const timer = window.setTimeout(
      () => void refresh(),
      Math.max(1000, Date.parse(expires) - Date.now() + 1000),
    );
    return () => window.clearTimeout(timer);
  }, [expires, refresh]);
  const schedule = data?.schedule;
  const expected =
    schedule?.enabled &&
    schedule.expression === '30 20 * * 0,2,4' &&
    ['GMT', 'UTC', 'Etc/UTC', 'Etc/GMT'].includes(schedule.zone);
  const eligible = data ? total(data.eligible) : 0;
  const limit = data
    ? categories.reduce((n, [key]) => n + Math.min(5000, data.eligible[key]), 0)
    : 0;
  return (
    <div className={styles.root}>
      <div className={styles.toolbar}>
        <span role="status">
          {run.isPending
            ? 'Running cleanup…'
            : stats.isFetching
              ? 'Refreshing stats…'
              : message ||
                (stats.dataUpdatedAt
                  ? 'Updated ' + date.format(stats.dataUpdatedAt) + ' NPT'
                  : '')}
        </span>
        <button
          className="adm-btn"
          disabled={busy}
          onClick={() => {
            setMessage('');
            run.reset();
            budget.reset();
            void stats.refetch();
          }}
        >
          Refresh stats
        </button>
      </div>
      {stats.error && <p role="alert">{stats.error.message}</p>}
      {budget.error && <p role="alert">{budget.error.message}</p>}
      {run.error && <p role="alert">{run.error.message}</p>}
      {data && (
        <>
          <div className={styles.metrics}>
            <div>
              <span>Database size</span>
              <strong>{(data.databaseBytes / 1048576).toFixed(1)} MiB</strong>
            </div>
            <div>
              <span>Connections</span>
              <strong>{number(data.connections)}</strong>
            </div>
            <div>
              <span>Eligible records</span>
              <strong>{number(eligible)}</strong>
            </div>
          </div>
          <section className="adm-panel">
            <div className={styles.toolbar}>
              <h2>Analytics memory controls</h2>
              <button
                className="adm-btn"
                disabled={busy || stats.isError}
                onClick={() => {
                  setMessage('');
                  budget.mutate(!data.reducedUntil);
                }}
              >
                {budget.isPending
                  ? 'Updating…'
                  : data.reducedUntil
                    ? 'Restore normal mode'
                    : 'Reduce load for 1 hour'}
              </button>
            </div>
            <p role="status">
              {data.reducedUntil
                ? 'Reduced until ' +
                  date.format(new Date(data.reducedUntil)) +
                  ' NPT'
                : 'Normal mode'}{' '}
              · {number(data.activeClients)} other active database clients at
              last refresh
            </p>
            <p>
              Reduced mode runs the main aggregation queries one at a time
              instead of three at once for each new analytics report. Reports
              may take longer. Existing queries and visitor tracking continue.
            </p>
            <p>
              Check memory commitment in Supabase Observability. This control
              limits query bursts and cannot reset server memory.
            </p>
          </section>
          <div className={styles.panels}>
            <section className="adm-panel">
              <h2>Cleanup preview</h2>
              <p>
                Only records expired or completed more than seven days ago
                qualify.
              </p>
              <dl>
                {categories.map(([key, label]) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>{number(data.eligible[key])}</dd>
                  </div>
                ))}
              </dl>
              <button
                className="adm-btn primary"
                disabled={busy || !eligible || stats.isError}
                onClick={() => dialog.current?.showModal()}
              >
                Run cleanup
              </button>
              {!eligible && <p>Everything is up to date.</p>}
            </section>
            <section className="adm-panel">
              <h2>Automatic cleanup</h2>
              <p>Supabase Cron</p>
              <span className={styles.badge} data-active={!!expected}>
                {expected
                  ? 'Scheduled'
                  : schedule?.enabled
                    ? 'Check schedule'
                    : 'Inactive'}
              </span>
              {expected ? (
                <>
                  <h3>Mon · Wed · Fri</h3>
                  <p>2:15 AM Nepal time</p>
                </>
              ) : schedule?.enabled ? (
                <p>
                  {schedule.expression} ({schedule.zone})
                </p>
              ) : (
                <p>
                  Check pg_cron and the maintenance migration. Manual cleanup is
                  available.
                </p>
              )}
              {schedule?.lastStatus && (
                <p>Latest cron status — {schedule.lastStatus}</p>
              )}
              <p>
                Each run removes up to 5,000 records per category. Active
                sessions, content, media, analytics and audit history are
                preserved.
              </p>
            </section>
          </div>
          <section className="adm-panel">
            <h2>Recent cleanups</h2>
            <p>Last five completed runs · Nepal time</p>
            {data.history.length ? (
              <div className={styles.scroll}>
                <table>
                  <thead>
                    <tr>
                      <th>Completed</th>
                      <th>Trigger</th>
                      <th>Duration</th>
                      <th>Removed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.history.map((row) => (
                      <tr key={row.completedAt}>
                        <td>{date.format(new Date(row.completedAt))}</td>
                        <td>{row.source}</td>
                        <td>{number(row.durationMs)} ms</td>
                        <td>{number(total(row.removed))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No completed runs yet.</p>
            )}
          </section>
          <dialog
            ref={dialog}
            aria-labelledby="confirm-title"
            className={styles.dialog}
          >
            <h2 id="confirm-title">Remove expired records?</h2>
            <p>
              About {number(limit)} records qualify for this batch. The database
              checks eligibility again when cleanup starts. Deletion is
              permanent.
            </p>
            <div>
              <button
                className="adm-btn"
                onClick={() => dialog.current?.close()}
              >
                Cancel
              </button>
              <button
                className="adm-btn danger"
                disabled={busy}
                onClick={() => {
                  dialog.current?.close();
                  setMessage('');
                  run.mutate();
                }}
              >
                Confirm cleanup
              </button>
            </div>
          </dialog>
        </>
      )}
    </div>
  );
}
