'use client';

import { useState } from 'react';
import type { RouteAnalytics } from '@portfolio/types';
import type { AnalyticsDays } from '@/lib/query/hooks';
import {
  BarCard,
  channelRows,
  duration,
  fmt,
  Heatmap,
  KpiStrip,
  pct,
  referrerRows,
  sourceName,
  StatusPanel,
  Toolbar,
  TrendChart,
  type Kpi,
  type TrendMetric,
} from '@/components/admin/analytics/ui';

const routeHref = (path: string) =>
  `/admin-252755/analytics/route?path=${encodeURIComponent(path)}`;

/** Report for a single page or article. */
export function AnalyticsDetail({
  data,
  days,
  onRange,
  refresh,
  busy,
  error,
  loading = false,
  updatedAt,
}: {
  data?: Omit<RouteAnalytics, 'path'> | null;
  days: AnalyticsDays;
  onRange: (days: AnalyticsDays) => void;
  refresh: () => void;
  busy: boolean;
  error: unknown;
  loading?: boolean;
  updatedAt?: number;
}) {
  const [metric, setMetric] = useState<TrendMetric>('views');
  const c = data?.comparison;
  const series = (key: TrendMetric) =>
    (data?.daily ?? []).map((d) => Number(d[key] ?? 0));

  const kpis: Kpi[] = data
    ? [
        {
          key: 'views',
          label: 'Page views',
          value: fmt(data.views),
          hint: 'Every recorded view of this page',
          delta: c?.pageViewsDelta,
          series: series('views'),
        },
        {
          key: 'visitors',
          label: 'Visitors',
          value: fmt(data.uniqueViews),
          hint: 'Estimated distinct browsers that viewed this page',
          delta: c?.visitorsDelta,
          series: series('visitors'),
        },
        {
          key: 'visits',
          label: 'Entries',
          value: fmt(data.visits),
          hint: 'Visits that started on this page',
          delta: c?.visitsDelta,
          series: series('visits'),
        },
        {
          key: 'bounceRate',
          label: 'Bounce rate',
          value: data.visits ? pct(data.bounceRate ?? 0) : '—',
          hint: 'Visits starting here that saw no other page',
          delta: data.visits ? c?.bounceRateDelta : null,
          inverse: true,
          unit: ' pts',
          series: series('bounceRate'),
        },
        {
          key: 'duration',
          label: 'Visit duration',
          value: data.visits ? duration(data.avgVisitDuration ?? 0) : '—',
          hint: 'Mean length of visits that started here',
        },
        ...(data.likes != null
          ? [
              {
                key: 'likes',
                label: 'Likes',
                value: fmt(data.likes),
                hint: 'Likes added in the period',
              },
            ]
          : []),
        {
          key: 'last7',
          label: 'Last 7 days',
          value: fmt(data.viewsLast7Days),
          hint: 'Page views in the last 7 days, whatever the period',
        },
      ]
    : [];

  return (
    <div className="an">
      <Toolbar
        days={days}
        onDays={onRange}
        updatedAt={updatedAt}
        busy={busy}
        onRefresh={refresh}
      />

      <StatusPanel error={error} loading={loading || busy} hasData={!!data} />
      {!data && !busy && !loading && !error ? (
        <div className="an-notice">No report is available for this page.</div>
      ) : null}

      {data ? (
        <>
          <KpiStrip
            items={kpis}
            selected={metric}
            onSelect={(key) => setMetric(key as TrendMetric)}
          />
          <TrendChart daily={data.daily} metric={metric} />

          <div className="an-grid">
            <BarCard
              title="Sources"
              tabs={[
                {
                  key: 'channels',
                  label: 'Channels',
                  valueLabel: 'Entries',
                  rows: channelRows(data.sources ?? []),
                  empty: 'No visits started on this page.',
                },
                {
                  key: 'referrers',
                  label: 'Referrers',
                  valueLabel: 'Entries',
                  rows: referrerRows(data.sources ?? []),
                  empty: 'No visits arrived here from another site.',
                },
                {
                  key: 'views',
                  label: 'All referrers',
                  valueLabel: 'Views',
                  rows: data.topReferers.map((r) => ({
                    key: r.referer,
                    label: sourceName(r.referer),
                    value: r.count,
                  })),
                },
              ]}
            />

            <BarCard
              title="Where visits went"
              tabs={[
                {
                  key: 'exit',
                  label: 'Exit pages',
                  valueLabel: 'Visits',
                  rows: (data.exitPages ?? []).map((r) => ({
                    key: r.path,
                    label: r.path,
                    href: routeHref(r.path),
                    value: r.visits,
                  })),
                  empty: 'No visits started on this page.',
                },
              ]}
            />

            <BarCard
              title="Devices"
              tabs={(['devices', 'browsers', 'os'] as const).map((key) => ({
                key,
                label:
                  key === 'devices'
                    ? 'Device'
                    : key === 'browsers'
                      ? 'Browser'
                      : 'OS',
                valueLabel: 'Views',
                rows: (data.breakdown?.[key] ?? []).map((r) => ({
                  key: r.name,
                  label: r.name,
                  value: r.count,
                })),
              }))}
            />
          </div>

          <Heatmap cells={data.heatmap ?? []} timeZone={data.timeZone} />
        </>
      ) : null}
    </div>
  );
}
