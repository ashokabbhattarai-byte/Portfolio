'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ContentPerformance,
  PortfolioAnalytics,
  RoutesAnalytics,
} from '@portfolio/types';
import {
  useAnalyticsContent,
  useAnalyticsOverview,
  useAnalyticsRoutes,
  type AnalyticsDays,
} from '@/lib/query/hooks';
import {
  BarCard,
  channelRows,
  downloadCsv,
  duration,
  fmt,
  Heatmap,
  KpiStrip,
  pct,
  relativeTime,
  referrerRows,
  SortableTable,
  StatusPanel,
  Toolbar,
  TrendChart,
  type Column,
  type TrendMetric,
} from '@/components/admin/analytics/ui';

const routeHref = (path: string) =>
  `/admin-252755/analytics/route?path=${encodeURIComponent(path)}`;
const blogHref = (id: string) => `/admin-252755/analytics/blogs/${id}`;

const corePages = new Set(['/', '/about', '/contact', '/projects', '/blog']);
type PageFilter = 'all' | 'blog' | 'projects' | 'core';
const pageFilters: [PageFilter, string][] = [
  ['all', 'All'],
  ['blog', 'Articles'],
  ['projects', 'Projects'],
  ['core', 'Core pages'],
];

// Fetch the first page of data just before it scrolls into view. Keep cached
// results when off screen, but stop polling until the panel is needed again.
function usePanelVisibility() {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const ref = useCallback((el: HTMLDivElement | null) => {
    setNode(el);
  }, []);
  useEffect(() => {
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: '320px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return {
    ref,
    active: !!node && (visible || typeof IntersectionObserver === 'undefined'),
  };
}

export function AnalyticsClient() {
  const [days, setDays] = useState<AnalyticsDays>('30');
  const [metric, setMetric] = useState<TrendMetric>('visitors');

  const overview = useAnalyticsOverview(days);
  const topPages = usePanelVisibility();
  const bottomPages = usePanelVisibility();
  const articles = usePanelVisibility();
  const routes = useAnalyticsRoutes(
    days,
    topPages.active || bottomPages.active,
  );
  const content = useAnalyticsContent(days, articles.active);
  const data = overview.data;
  const busy = overview.isFetching || routes.isFetching || content.isFetching;

  return (
    <div className="an">
      <Toolbar
        days={days}
        onDays={setDays}
        updatedAt={overview.dataUpdatedAt}
        busy={busy}
        onRefresh={() => {
          void overview.refetch();
          void routes.refetch();
          void content.refetch();
        }}
      >
        {data?.realtime ? (
          <span
            className="an-live"
            title={`${data.realtime.activeLast30Min} visitors and ${data.realtime.viewsLast30Min} page views in the last 30 minutes`}
          >
            <span className="an-live-dot" aria-hidden="true" />
            {data.realtime.activeLast5Min} online now
          </span>
        ) : null}
      </Toolbar>

      <StatusPanel
        error={overview.error}
        loading={overview.isLoading}
        hasData={!!data}
      />

      {data ? (
        <>
          <OverviewKpis data={data} metric={metric} onMetric={setMetric} />
          <TrendChart daily={data.daily} metric={metric} />

          <div className="an-grid" ref={topPages.ref}>
            <BarCard
              title="Pages"
              tabs={[
                {
                  key: 'top',
                  label: 'Top pages',
                  valueLabel: 'Visitors',
                  rows: (routes.data ?? [])
                    .filter((r) => r.views > 0)
                    .map((r) => ({
                      key: r.path,
                      label: r.path,
                      href: routeHref(r.path),
                      value: r.unique,
                    }))
                    .sort((a, b) => b.value - a.value),
                  empty: routes.isPending
                    ? 'Loading…'
                    : 'No page views in this period.',
                },
                {
                  key: 'entry',
                  label: 'Entry pages',
                  valueLabel: 'Visits',
                  extraLabel: 'Bounce',
                  rows: (data.entryPages ?? []).map((r) => ({
                    key: r.path,
                    label: r.path,
                    href: routeHref(r.path),
                    value: r.visits,
                    extra: pct(r.bounceRate),
                  })),
                },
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
                },
              ]}
            />

            <BarCard
              title="Sources"
              tabs={[
                {
                  key: 'channels',
                  label: 'Channels',
                  valueLabel: 'Visits',
                  rows: channelRows(data.sources ?? []),
                },
                {
                  key: 'referrers',
                  label: 'Referrers',
                  valueLabel: 'Visits',
                  rows: referrerRows(data.sources ?? []),
                  empty: 'No visits arrived from another site.',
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

            <BarCard
              title="Right now"
              tabs={[
                {
                  key: 'live',
                  label: 'Last 30 minutes',
                  valueLabel: 'Views',
                  extraLabel: 'Visitors',
                  rows: (data.livePages ?? []).map((r) => ({
                    key: r.path,
                    label: r.path,
                    href: routeHref(r.path),
                    value: r.views,
                    extra: fmt(r.visitors),
                  })),
                  empty: 'Nobody has opened a page in the last 30 minutes.',
                },
              ]}
            />

            <BarCard
              title="Articles"
              tabs={[
                {
                  key: 'read',
                  label: 'Most read',
                  valueLabel: 'Views',
                  rows: data.topBlogs.map(({ blog, views }) => ({
                    key: blog.id,
                    label: blog.title,
                    href: blogHref(blog.id),
                    value: views,
                  })),
                  empty: 'No article views in this period.',
                },
                {
                  key: 'liked',
                  label: 'Most liked',
                  valueLabel: 'Likes',
                  rows: data.mostLiked.map(({ blog, likes }) => ({
                    key: blog.id,
                    label: blog.title,
                    href: blogHref(blog.id),
                    value: likes,
                  })),
                  empty: 'No likes added in this period.',
                },
                {
                  key: 'topics',
                  label: 'Topics',
                  valueLabel: 'Views',
                  rows: data.byTag.map((t) => ({
                    key: t.tag,
                    label: t.tag,
                    value: t.views,
                  })),
                  empty: 'No topic views in this period.',
                },
              ]}
            />

            <BarCard
              title="Projects"
              tabs={[
                {
                  key: 'projects',
                  label: 'Most viewed',
                  valueLabel: 'Views',
                  rows: data.topProjects.map(({ project, views }) => ({
                    key: project.id,
                    label: project.title,
                    href: routeHref(`/projects/${project.slug}`),
                    value: views,
                  })),
                  empty: 'No project views in this period.',
                },
              ]}
            />
          </div>

          <Heatmap cells={data.heatmap ?? []} timeZone={data.timeZone} />

          <div ref={articles.ref}>
            <ContentTable
              rows={content.data}
              loading={content.isPending}
              error={content.error}
              days={days}
            />
          </div>
          <div ref={bottomPages.ref}>
            <PagesTable
              routes={routes.data}
              entries={data.entryPages ?? []}
              loading={routes.isPending}
              error={routes.error}
              days={days}
            />
          </div>
        </>
      ) : null}

      <details className="an-card an-method">
        <summary>How these numbers are measured</summary>
        <p>
          A page view is a visible public-page visit. Reloads and return visits
          count again; tracking retries, hash links and filter-only changes do
          not. Known bots and signed-in editors are excluded.
        </p>
        <p>
          Visitors are estimated from a random identifier stored in the browser.
          Clearing storage or switching device counts as a new visitor, and
          privacy settings that block tracking reduce coverage. Legacy IP-based
          records count toward page views only.
        </p>
        <p>
          A visit is a run of page views from one browser with gaps under 30
          minutes, assigned to the day it starts. Its source is the referrer of
          its first page view; its entry and exit pages are its first and last.
          A bounce is a one-page visit. Visit duration runs from the first to
          the last page view, so a bounce counts as zero.
        </p>
        <p>
          Daily figures use UTC calendar days. The hour-of-week chart uses your
          browser&rsquo;s time zone. The previous period is the same number of
          days immediately before the selected one.
        </p>
      </details>
    </div>
  );
}

function OverviewKpis({
  data,
  metric,
  onMetric,
}: {
  data: PortfolioAnalytics;
  metric: TrendMetric;
  onMetric: (metric: TrendMetric) => void;
}) {
  const c = data.comparison;
  const series = (key: TrendMetric) =>
    data.daily.map((d) => Number(d[key] ?? 0));
  return (
    <KpiStrip
      selected={metric}
      onSelect={(key) => onMetric(key as TrendMetric)}
      items={[
        {
          key: 'visitors',
          label: 'Visitors',
          value: fmt(data.totals.uniqueVisitors),
          hint: 'Estimated distinct browsers',
          delta: c?.visitorsDelta,
          series: series('visitors'),
        },
        {
          key: 'visits',
          label: 'Visits',
          value: fmt(data.totals.visits),
          hint: 'Sessions starting in the period',
          delta: c?.visitsDelta,
          series: series('visits'),
        },
        {
          key: 'views',
          label: 'Page views',
          value: fmt(data.totals.pageViews),
          hint: 'All recorded public page views',
          delta: c?.pageViewsDelta,
          series: series('views'),
        },
        {
          key: 'depth',
          label: 'Views / visit',
          value: String(data.totals.viewsPerVisit ?? 0),
          hint: 'Average pages per visit',
          delta: c?.viewsPerVisitDelta,
          unit: '',
        },
        {
          key: 'bounceRate',
          label: 'Bounce rate',
          value: data.totals.visits ? pct(data.totals.bounceRate ?? 0) : '—',
          hint: 'Visits that saw one page',
          delta: c?.bounceRateDelta,
          inverse: true,
          unit: ' pts',
          series: series('bounceRate'),
        },
        {
          key: 'duration',
          label: 'Visit duration',
          value: duration(data.avgVisitDuration ?? 0),
          hint: 'Mean time from first to last page view',
        },
        {
          key: 'likes',
          label: 'Likes',
          value: fmt(data.totals.likes),
          hint: 'Article likes added in the period',
        },
      ]}
    />
  );
}

function ContentTable({
  rows,
  loading,
  error,
  days,
}: {
  rows?: ContentPerformance[];
  loading: boolean;
  error: unknown;
  days: AnalyticsDays;
}) {
  const [query, setQuery] = useState('');
  const visible = useMemo(
    () =>
      (rows ?? []).filter((r) =>
        `${r.blog.title} ${r.blog.tags.join(' ')}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [rows, query],
  );

  const columns: Column<ContentPerformance>[] = [
    {
      key: 'title',
      label: 'Article',
      sort: (r) => r.blog.title,
      render: (r) => (
        <span className="an-cell-title">
          <Link href={blogHref(r.blog.id)}>{r.blog.title}</Link>
          {r.blog.status !== 'PUBLISHED' ? (
            <span className="an-tag">{r.blog.status.toLowerCase()}</span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'views',
      label: 'Views',
      numeric: true,
      sort: (r) => r.views,
      render: (r) => r.views.toLocaleString(),
    },
    {
      key: 'readers',
      label: 'Readers',
      numeric: true,
      sort: (r) => r.readers,
      render: (r) => r.readers.toLocaleString(),
    },
    {
      key: 'likes',
      label: 'Likes',
      numeric: true,
      sort: (r) => r.likes,
      render: (r) => r.likes.toLocaleString(),
    },
    {
      key: 'likeRate',
      label: 'Like rate',
      numeric: true,
      sort: (r) => r.likeRate,
      render: (r) => (r.readers ? pct(r.likeRate) : '—'),
    },
    {
      key: 'lifetimeReaders',
      label: 'All-time readers',
      numeric: true,
      sort: (r) => r.lifetimeReaders,
      render: (r) => r.lifetimeReaders.toLocaleString(),
    },
    {
      key: 'lifetimeLikes',
      label: 'All-time likes',
      numeric: true,
      sort: (r) => r.lifetimeLikes,
      render: (r) => r.lifetimeLikes.toLocaleString(),
    },
    {
      key: 'lastViewed',
      label: 'Last read',
      numeric: true,
      sort: (r) => (r.lastViewed ? Date.parse(r.lastViewed) : 0),
      render: (r) => relativeTime(r.lastViewed),
    },
  ];

  return (
    <section className="an-card">
      <header className="an-card-head">
        <h2>
          Article performance
          <span className="an-muted">
            {' '}
            · period figures, plus all-time readers and likes
          </span>
        </h2>
        <div className="an-head-actions">
          <input
            type="search"
            className="an-search"
            placeholder="Filter articles"
            aria-label="Filter articles"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            className="adm-btn tiny"
            disabled={!rows?.length}
            onClick={() =>
              downloadCsv(`articles-${days}d.csv`, [
                [
                  'Article',
                  'Slug',
                  'Status',
                  'Views',
                  'Readers',
                  'Likes',
                  'Like rate %',
                  'All-time readers',
                  'All-time likes',
                  'Last read (UTC)',
                ],
                ...visible.map((r) => [
                  r.blog.title,
                  r.blog.slug,
                  r.blog.status,
                  r.views,
                  r.readers,
                  r.likes,
                  r.likeRate,
                  r.lifetimeReaders,
                  r.lifetimeLikes,
                  r.lastViewed,
                ]),
              ])
            }
          >
            Export CSV
          </button>
        </div>
      </header>
      {error ? (
        <p className="an-empty" role="alert">
          Article report unavailable. Refresh to retry.
        </p>
      ) : loading ? (
        <p className="an-empty">Loading…</p>
      ) : (
        <SortableTable
          rows={visible}
          columns={columns}
          rowKey={(r) => r.blog.id}
          initialSort="views"
          empty="No articles match."
        />
      )}
    </section>
  );
}

type PageRow = RoutesAnalytics[number] & {
  entries: number;
  entryBounce: number | null;
};

function PagesTable({
  routes,
  entries,
  loading,
  error,
  days,
}: {
  routes?: RoutesAnalytics;
  entries: NonNullable<PortfolioAnalytics['entryPages']>;
  loading: boolean;
  error: unknown;
  days: AnalyticsDays;
}) {
  const [filter, setFilter] = useState<PageFilter>('all');
  const [query, setQuery] = useState('');

  const rows = useMemo<PageRow[]>(() => {
    const byPath = new Map(entries.map((e) => [e.path, e]));
    return (routes ?? [])
      .filter((r) => {
        if (filter === 'blog') return r.path.startsWith('/blog/');
        if (filter === 'projects') return r.path.startsWith('/projects/');
        if (filter === 'core') return corePages.has(r.path);
        return true;
      })
      .filter((r) => r.path.toLowerCase().includes(query.toLowerCase()))
      .map((r) => {
        const entry = byPath.get(r.path);
        return {
          ...r,
          entries: entry?.visits ?? 0,
          entryBounce: entry ? entry.bounceRate : null,
        };
      });
  }, [routes, entries, filter, query]);

  const columns: Column<PageRow>[] = [
    {
      key: 'path',
      label: 'Page',
      sort: (r) => r.path,
      render: (r) => <Link href={routeHref(r.path)}>{r.path}</Link>,
    },
    {
      key: 'unique',
      label: 'Visitors',
      numeric: true,
      sort: (r) => r.unique,
      render: (r) => r.unique.toLocaleString(),
    },
    {
      key: 'views',
      label: 'Views',
      numeric: true,
      sort: (r) => r.views,
      render: (r) => r.views.toLocaleString(),
    },
    {
      key: 'entries',
      label: 'Entries',
      numeric: true,
      sort: (r) => r.entries,
      render: (r) => r.entries.toLocaleString(),
    },
    {
      key: 'bounce',
      label: 'Bounce',
      numeric: true,
      sort: (r) => r.entryBounce ?? -1,
      render: (r) => (r.entryBounce == null ? '—' : pct(r.entryBounce)),
    },
    {
      key: 'last',
      label: 'Last view',
      numeric: true,
      sort: (r) => (r.lastViewed ? Date.parse(r.lastViewed) : 0),
      render: (r) => relativeTime(r.lastViewed),
    },
  ];

  return (
    <section className="an-card">
      <header className="an-card-head">
        <h2>All pages</h2>
        <div className="an-head-actions">
          <div className="an-tabs" role="group" aria-label="Page type">
            {pageFilters.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            type="search"
            className="an-search"
            placeholder="Filter by path"
            aria-label="Filter pages by path"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            className="adm-btn tiny"
            disabled={!routes?.length}
            onClick={() =>
              downloadCsv(`pages-${days}d.csv`, [
                [
                  'Page',
                  'Visitors',
                  'Views',
                  'Entries',
                  'Bounce rate %',
                  'Last view (UTC)',
                ],
                ...rows.map((r) => [
                  r.path,
                  r.unique,
                  r.views,
                  r.entries,
                  r.entryBounce,
                  r.lastViewed,
                ]),
              ])
            }
          >
            Export CSV
          </button>
        </div>
      </header>
      {error ? (
        <p className="an-empty" role="alert">
          Page report unavailable. Refresh to retry.
        </p>
      ) : loading ? (
        <p className="an-empty">Loading…</p>
      ) : (
        <SortableTable
          rows={rows}
          columns={columns}
          rowKey={(r) => r.path}
          initialSort="views"
          empty="No pages match."
        />
      )}
    </section>
  );
}
