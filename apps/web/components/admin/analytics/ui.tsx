'use client';

/* Building blocks shared by the overview and the per-page reports. Plain,
   dense and monochrome: one accent for the current period, muted grey for
   comparisons, no decorative motion. */

import { useId, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AnalyticsDay,
  HeatmapCell,
  ReferrerCategory,
  VisitSource,
} from '@portfolio/types';
import type { AnalyticsDays } from '@/lib/query/hooks';

/* ------------------------------------------------------------ formatting */

export const fmt = (value: number) =>
  Math.abs(value) >= 10_000
    ? new Intl.NumberFormat('en', {
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(value)
    : value.toLocaleString('en');

export const pct = (value: number) => `${Number(value.toFixed(1))}%`;

export function duration(seconds: number) {
  if (!seconds) return '0s';
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return m ? `${m}m ${s}s` : `${s}s`;
}

export function relativeTime(iso: string | null) {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const channelLabel: Record<ReferrerCategory, string> = {
  direct: 'Direct',
  search: 'Organic search',
  social: 'Social',
  ai: 'AI assistants',
  referral: 'Referral',
  internal: 'Internal',
};

/** "https://www.google.com" → "google.com" */
export function sourceName(source: string) {
  try {
    return new URL(source).hostname.replace(/^www\./, '');
  } catch {
    return source;
  }
}

/** Visits per channel, from per-source visit counts. */
export function channelRows(sources: VisitSource[]): BarRow[] {
  const totals = new Map<ReferrerCategory, number>();
  for (const s of sources)
    totals.set(s.category, (totals.get(s.category) ?? 0) + s.visits);
  return [...totals]
    .map(([category, visits]) => ({
      key: category,
      label: channelLabel[category],
      value: visits,
    }))
    .sort((a, b) => b.value - a.value);
}

/** External referrers only; direct and in-site navigation are not sources. */
export function referrerRows(sources: VisitSource[]): BarRow[] {
  const totals = new Map<string, number>();
  for (const s of sources) {
    if (s.category === 'direct' || s.category === 'internal') continue;
    const name = sourceName(s.source);
    totals.set(name, (totals.get(name) ?? 0) + s.visits);
  }
  return [...totals]
    .map(([name, visits]) => ({ key: name, label: name, value: visits }))
    .sort((a, b) => b.value - a.value);
}

export function downloadCsv(
  filename: string,
  rows: (string | number | null | undefined)[][],
) {
  const escape = (value: string | number | null | undefined) =>
    `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = rows.map((row) => row.map(escape).join(',')).join('\n');
  const url = URL.createObjectURL(
    new Blob([csv], { type: 'text/csv;charset=utf-8' }),
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/* --------------------------------------------------------------- toolbar */

const ranges: { value: AnalyticsDays; label: string }[] = [
  { value: '7', label: '7D' },
  { value: '30', label: '30D' },
  { value: '90', label: '90D' },
  { value: 'all', label: 'All' },
];

export function RangePicker({
  value,
  onChange,
}: {
  value: AnalyticsDays;
  onChange: (value: AnalyticsDays) => void;
}) {
  return (
    <div className="an-segmented" role="group" aria-label="Reporting period">
      {ranges.map((range) => (
        <button
          key={range.value}
          type="button"
          aria-pressed={value === range.value}
          onClick={() => onChange(range.value)}
          title={
            range.value === 'all'
              ? 'All recorded dates'
              : `Last ${range.value} days, including today (UTC)`
          }
        >
          {range.label}
        </button>
      ))}
    </div>
  );
}

export function Toolbar({
  days,
  onDays,
  updatedAt,
  busy,
  onRefresh,
  children,
}: {
  days: AnalyticsDays;
  onDays: (value: AnalyticsDays) => void;
  updatedAt?: number;
  busy: boolean;
  onRefresh: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="an-toolbar">
      <RangePicker value={days} onChange={onDays} />
      {children}
      <div className="an-toolbar-end">
        <span className="an-muted" role="status">
          {busy
            ? 'Updating…'
            : updatedAt
              ? `Updated ${new Date(updatedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}`
              : ''}
        </span>
        <button
          type="button"
          className="adm-btn tiny"
          onClick={onRefresh}
          disabled={busy}
        >
          Refresh
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- KPI strip */

export type Kpi = {
  key: string;
  label: string;
  value: string;
  hint: string;
  delta?: number | null;
  /** Lower is better (bounce rate). */
  inverse?: boolean;
  /** How the change is expressed: percent change, rate points or raw. */
  unit?: '%' | ' pts' | '';
  series?: number[];
};

function Delta({
  value,
  inverse,
  unit = '%',
}: {
  value?: number | null;
  inverse?: boolean;
  unit?: Kpi['unit'];
}) {
  if (value == null || Number.isNaN(value)) return null;
  const good = inverse ? value < 0 : value > 0;
  const tone = value === 0 ? 'flat' : good ? 'up' : 'down';
  const arrow = value > 0 ? '↑' : value < 0 ? '↓' : '';
  return (
    <span className="an-delta" data-tone={tone} title="Versus previous period">
      {arrow}
      {Math.abs(value)}
      {unit}
    </span>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const step = 100 / (values.length - 1);
  const points = values
    .map(
      (v, i) => `${(i * step).toFixed(2)},${(28 - (v / max) * 26).toFixed(2)}`,
    )
    .join(' ');
  return (
    <svg
      className="an-spark"
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline points={points} />
    </svg>
  );
}

export function KpiStrip({
  items,
  selected,
  onSelect,
}: {
  items: Kpi[];
  selected?: string;
  onSelect?: (key: string) => void;
}) {
  return (
    <div className="an-kpis" role={onSelect ? 'tablist' : undefined}>
      {items.map((item) => {
        const selectable = !!onSelect && !!item.series;
        const body = (
          <>
            <span className="an-kpi-label">{item.label}</span>
            <span className="an-kpi-value">{item.value}</span>
            <span className="an-kpi-foot">
              <Delta
                value={item.delta}
                inverse={item.inverse}
                unit={item.unit}
              />
              {item.series ? <Sparkline values={item.series} /> : null}
            </span>
          </>
        );
        return selectable ? (
          <button
            key={item.key}
            type="button"
            role="tab"
            className="an-kpi"
            aria-selected={selected === item.key}
            title={item.hint}
            onClick={() => onSelect(item.key)}
          >
            {body}
          </button>
        ) : (
          <div key={item.key} className="an-kpi" title={item.hint}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

/* ----------------------------------------------------------- trend chart */

export type TrendMetric = 'visitors' | 'visits' | 'views' | 'bounceRate';

const metricLabel: Record<TrendMetric, string> = {
  visitors: 'Visitors',
  visits: 'Visits',
  views: 'Page views',
  bounceRate: 'Bounce rate',
};

const previousKey: Partial<Record<TrendMetric, keyof AnalyticsDay>> = {
  visitors: 'previousVisitors',
  views: 'previousViews',
};

function shortDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function TrendChart({
  daily,
  metric,
}: {
  daily: AnalyticsDay[];
  metric: TrendMetric;
}) {
  const prevKey = previousKey[metric];
  const hasPrevious = !!prevKey && daily.some((d) => d[prevKey] != null);
  const [compare, setCompare] = useState(true);
  const showPrevious = hasPrevious && compare;
  const isRate = metric === 'bounceRate';
  const total = daily.reduce((sum, d) => sum + Number(d[metric] ?? 0), 0);

  return (
    <section className="an-card">
      <header className="an-card-head">
        <h2>
          {metricLabel[metric]}
          <span className="an-muted">
            {' '}
            · daily, UTC{isRate ? '' : ` · ${fmt(total)} total`}
          </span>
        </h2>
        {hasPrevious ? (
          <label className="an-check">
            <input
              type="checkbox"
              checked={compare}
              onChange={(event) => setCompare(event.target.checked)}
            />
            Compare to previous period
          </label>
        ) : null}
      </header>
      <div
        className="an-chart"
        role="img"
        aria-label={`${metricLabel[metric]} per day over ${daily.length} days.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={daily}
            margin={{ top: 8, right: 8, bottom: 0, left: -8 }}
          >
            <CartesianGrid vertical={false} stroke="var(--an-grid)" />
            <XAxis
              dataKey="date"
              tickFormatter={shortDate}
              tick={{ fontSize: 11, fill: 'var(--muted)' }}
              tickLine={false}
              axisLine={{ stroke: 'var(--line)' }}
              minTickGap={40}
            />
            <YAxis
              allowDecimals={isRate}
              tick={{ fontSize: 11, fill: 'var(--muted)' }}
              tickLine={false}
              axisLine={false}
              width={44}
              tickFormatter={(v: number) => (isRate ? `${v}%` : fmt(v))}
              domain={isRate ? [0, 100] : [0, 'auto']}
            />
            <Tooltip
              cursor={{ stroke: 'var(--line)' }}
              content={({ active, payload }) => {
                const day = payload?.[0]?.payload as AnalyticsDay | undefined;
                if (!active || !day) return null;
                const value = Number(day[metric] ?? 0);
                const prev = prevKey ? Number(day[prevKey] ?? 0) : null;
                return (
                  <div className="an-tooltip">
                    <strong>{shortDate(day.date)}</strong>
                    <span>
                      {metricLabel[metric]}{' '}
                      <b>{isRate ? pct(value) : value.toLocaleString()}</b>
                    </span>
                    {showPrevious && prev != null ? (
                      <span className="an-muted">
                        Previous period <b>{prev.toLocaleString()}</b>
                      </span>
                    ) : null}
                  </div>
                );
              }}
            />
            {showPrevious && prevKey ? (
              <Line
                dataKey={prevKey}
                stroke="var(--an-compare)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
            ) : null}
            <Line
              dataKey={metric}
              stroke="var(--accent)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 3 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="an-details">
        <summary>Daily table</summary>
        <div className="an-table-wrap">
          <table className="an-table">
            <thead>
              <tr>
                <th>Date (UTC)</th>
                <th className="num">Visitors</th>
                <th className="num">Visits</th>
                <th className="num">Page views</th>
                <th className="num">Bounce rate</th>
              </tr>
            </thead>
            <tbody>
              {[...daily].reverse().map((day) => (
                <tr key={day.date}>
                  <td>{day.date}</td>
                  <td className="num">{day.visitors.toLocaleString()}</td>
                  <td className="num">{day.visits.toLocaleString()}</td>
                  <td className="num">{day.views.toLocaleString()}</td>
                  <td className="num">{pct(day.bounceRate ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

/* ------------------------------------------------------ tabbed bar lists */

export type BarRow = {
  key: string;
  label: ReactNode;
  href?: string;
  value: number;
  /** Optional second column (e.g. bounce rate). */
  extra?: string;
};

export type BarTab = {
  key: string;
  label: string;
  valueLabel: string;
  extraLabel?: string;
  rows: BarRow[];
  empty?: string;
};

export function BarCard({
  title,
  tabs,
  limit = 8,
}: {
  title: string;
  tabs: BarTab[];
  limit?: number;
}) {
  const [active, setActive] = useState(tabs[0]?.key);
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const tab = tabs.find((t) => t.key === active) ?? tabs[0];
  if (!tab) return null;
  const max = Math.max(...tab.rows.map((r) => r.value), 1);
  const total = tab.rows.reduce((sum, r) => sum + r.value, 0);
  const rows = expanded ? tab.rows : tab.rows.slice(0, limit);

  return (
    <section className="an-card">
      <header className="an-card-head">
        <h2>{title}</h2>
        {tabs.length > 1 ? (
          <div className="an-tabs" role="tablist" aria-label={title}>
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                id={`${id}-${t.key}`}
                aria-selected={t.key === tab.key}
                onClick={() => {
                  setActive(t.key);
                  setExpanded(false);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        ) : null}
      </header>
      <div
        role="tabpanel"
        aria-labelledby={`${id}-${tab.key}`}
        style={{ minWidth: 0 }}
      >
        <div className="an-bars-head">
          <span>{tab.label}</span>
          <span className="an-bars-cols">
            {tab.extraLabel ? (
              <span className="an-bars-extra">{tab.extraLabel}</span>
            ) : null}
            <span className="an-bars-primary">{tab.valueLabel}</span>
          </span>
        </div>
        {rows.length ? (
          <ul className="an-bars">
            {rows.map((row) => (
              <li key={row.key}>
                <span
                  className="an-bar"
                  style={{
                    width: `${Math.min(100, (row.value / max) * 100)}%`,
                  }}
                  aria-hidden="true"
                />
                <span
                  className="an-bar-label"
                  title={typeof row.label === 'string' ? row.label : undefined}
                >
                  {row.href ? (
                    <Link href={row.href}>{row.label}</Link>
                  ) : (
                    row.label
                  )}
                </span>
                <span className="an-bar-value">
                  {row.extra != null ? (
                    <span className="an-bars-extra">{row.extra}</span>
                  ) : null}
                  <span
                    className="an-bars-primary"
                    title={total ? pct((row.value / total) * 100) : ''}
                  >
                    {fmt(row.value)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="an-empty">{tab.empty ?? 'No data in this period.'}</p>
        )}
        {tab.rows.length > limit ? (
          <button
            type="button"
            className="an-more"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? 'Show less' : `Show all ${tab.rows.length}`}
          </button>
        ) : null}
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- heatmap */

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function Heatmap({
  cells,
  timeZone,
}: {
  cells: HeatmapCell[];
  timeZone?: string;
}) {
  const grid = useMemo(() => {
    const map = new Map(cells.map((c) => [`${c.dow}:${c.hour}`, c.views]));
    return weekdays.map((_, d) =>
      Array.from({ length: 24 }, (_, h) => map.get(`${d + 1}:${h}`) ?? 0),
    );
  }, [cells]);
  const max = Math.max(1, ...grid.flat());
  const peak = cells.reduce<HeatmapCell | null>(
    (best, c) => (!best || c.views > best.views ? c : best),
    null,
  );
  const hourLabel = (h: number) =>
    new Date(Date.UTC(2024, 0, 1, h)).toLocaleTimeString('en', {
      hour: 'numeric',
      timeZone: 'UTC',
    });

  return (
    <section className="an-card">
      <header className="an-card-head">
        <h2>
          When people visit
          <span className="an-muted">
            {' '}
            · page views by weekday and hour, {timeZone ?? 'UTC'}
          </span>
        </h2>
        {peak && peak.views > 0 ? (
          <span className="an-muted">
            Busiest: {weekdays[peak.dow - 1]} {hourLabel(peak.hour)}
          </span>
        ) : null}
      </header>
      {cells.length ? (
        <div className="an-heat-scroll">
          <div className="an-heat" role="table" aria-label="Views by hour">
            <span />
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="an-heat-hour" role="columnheader">
                {h % 3 === 0 ? hourLabel(h) : ''}
              </span>
            ))}
            {grid.map((row, d) => (
              <div key={d} className="an-heat-row" role="row">
                <span className="an-heat-day" role="rowheader">
                  {weekdays[d]}
                </span>
                {row.map((views, h) => (
                  <span
                    key={h}
                    role="cell"
                    className="an-heat-cell"
                    style={{
                      opacity: views ? 0.12 + (views / max) * 0.88 : 1,
                    }}
                    data-zero={views ? undefined : true}
                    title={`${weekdays[d]} ${hourLabel(h)}: ${views.toLocaleString()} views`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="an-empty">No page views in this period.</p>
      )}
    </section>
  );
}

/* --------------------------------------------------------- sortable table */

export type Column<T> = {
  key: string;
  label: string;
  numeric?: boolean;
  sort?: (row: T) => number | string;
  render: (row: T) => ReactNode;
};

export function SortableTable<T>({
  rows,
  columns,
  rowKey,
  initialSort,
  empty = 'Nothing to show.',
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  initialSort: string;
  empty?: string;
}) {
  const [sort, setSort] = useState<{ key: string; desc: boolean }>({
    key: initialSort,
    desc: true,
  });
  const column = columns.find((c) => c.key === sort.key);
  const sorted = useMemo(() => {
    if (!column?.sort) return rows;
    const get = column.sort;
    return [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      const order =
        typeof x === 'number' && typeof y === 'number'
          ? x - y
          : String(x).localeCompare(String(y));
      return sort.desc ? -order : order;
    });
  }, [rows, column, sort.desc]);

  return (
    <div className="an-table-wrap">
      <table className="an-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={c.numeric ? 'num' : undefined}
                aria-sort={
                  sort.key === c.key
                    ? sort.desc
                      ? 'descending'
                      : 'ascending'
                    : undefined
                }
              >
                {c.sort ? (
                  <button
                    type="button"
                    onClick={() =>
                      setSort((s) => ({
                        key: c.key,
                        desc: s.key === c.key ? !s.desc : true,
                      }))
                    }
                  >
                    {c.label}
                    <span aria-hidden="true" className="an-sort">
                      {sort.key === c.key ? (sort.desc ? '↓' : '↑') : ''}
                    </span>
                  </button>
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((c) => (
                <td key={c.key} className={c.numeric ? 'num' : undefined}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!sorted.length ? <p className="an-empty">{empty}</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------ misc bits */

export function StatusPanel({
  error,
  loading,
  hasData,
}: {
  error: unknown;
  loading: boolean;
  hasData: boolean;
}) {
  if (error)
    return (
      <div className="an-notice" role="alert">
        Could not update the report.{' '}
        {hasData
          ? 'Showing the last successful result.'
          : 'Use Refresh to try again.'}
      </div>
    );
  if (loading && !hasData)
    return (
      <div className="an-notice" role="status">
        Loading report…
      </div>
    );
  return null;
}
