# Portfolio analytics

A view is a visible public-page visit, including reloads and return navigation. Fragment links and query-only filter changes do not create new visits. Each mounted visit gets a UUID; retries reuse it. The page-view primary key enforces deduplication in PostgreSQL. Raw visits drive dashboard reports. Public blog counters use the distinct-browser ledger described below; other public page counters use raw visits. No displayed count falls back to a fabricated total.

The API resolves blog/project associations from the public path and excludes unpublished content, unknown routes, recognized bot user agents, cross-site tracking requests, and users with a valid ADMIN/EDITOR session. Client and server respect Do Not Track and Global Privacy Control. Browser requests retry transient failures twice. Delivery can still be prevented by offline browsing, blockers, or closing a tab; the system does not claim to measure every human visit or resist all deliberately forged traffic.

New visitor estimates use a random browser-local UUID, hashed before storage with a `v2:` prefix in the existing `ipHash` column. No raw IP is collected. Storage clearing and different browsers create separate identifiers. Unknown identifiers are excluded from distinct counts. Legacy IP hashes remain in the page-view ledger but are excluded from unique visitors, unique page views, and visit/session metrics to avoid mixing incompatible identifiers. Earlier duplicates or missing historical events cannot be reconstructed reliably and are not silently altered.

All period totals, sources, rankings and daily buckets use inclusive UTC calendar days (7, 30, 90, or all recorded history), with the current day ending at query time. Daily buckets include zeros. The explicitly labelled last-7/last-30 cards remain fixed windows. Multi-tag articles contribute to each topic, so topic totals are not additive. New referrers store only HTTP(S) origins; absent referrers appear as Direct / unknown.

Public `/api/analytics/views?path=...` exposes lifetime views and article likes for a verified public destination. Detailed reports remain authenticated. Query strings and fragments are removed; `/work` aliases are normalized to `/projects` for new events. Historical paths are retained as recorded. Article count failures show an unavailable state rather than manufacture a zero. Dashboard failures are displayed separately from empty reports; refresh polling pauses when the tab is hidden.

## Validation

- `bun run --filter='@portfolio/api' test:analytics` — isolated collector and ranking regressions.
- From `apps/api`, `bun test ./test/analytics-database.checks.ts` — integration test using the configured database. Use a disposable PostgreSQL database configured with UTC timezone. Most fixtures roll back; the concurrency fixture commits isolated test articles and deletes them and their visits in a finally block.
- `bun run typecheck`, `bun run lint`, `bun run build`.

Browser checks cover stable visitor identifiers, retry event IDs, reloads, fragment navigation, public count rendering, reporting filters, search, CSV export and mobile layout. Dashboard tests use intercepted responses and never publish mock events.

## Dashboard

`/admin-252755/analytics` shows visitors, visits, page views, views per visit, bounce rate, visit duration and likes, each against the previous period of equal length. The chart overlays the previous period for visitors and page views. Pages (top, entry, exit), sources (channels, referrers), devices, live pages, articles and projects are tabbed lists. The weekday × hour heatmap uses the viewer's time zone (`tz` query parameter, validated as an IANA name, UTC otherwise). The article performance table (`GET /api/analytics/blogs`) lists period views, readers, likes and like rate beside all-time readers and likes; it and the page table export CSV.

Visits, entry and exit pages, sources, bounces and visit duration are computed from one reconstruction of visits (30-minute gap rule) over `v2:` browser identities. A bounce is a one-page visit. Visit duration is first to last page view, so bounces count as zero. A visit's source is the referrer of its first view; navigation within the site (with or without `www.`) is labelled internal using `WEB_URL`.

## Visits and reader engagement

A visit starts with a browser’s first recorded page view or after at least 30 minutes of inactivity. Session boundaries are calculated server-side from timestamped events across all public pages, with a 30-minute lookback at reporting boundaries. Visits belong to the period in which they start. Page reports label this as visits starting on that page, not all sessions that touched that page. Unknown and legacy identifiers do not generate estimated visits. Unique page views count distinct browser/path pairs across the entire selected period. Daily visitor counts are not additive across dates.

`GET /api/analytics/blog-counts` returns view and like counts for published articles in one card request, plus that browser's `liked` flag when `x-visitor-id` is sent. `POST /api/analytics/like` takes an explicit desired `liked` state plus the article path and a random browser UUID. A composite database key prevents duplicate active likes. Unlike removes only that browser’s like; retries are idempotent. The anonymous hash is never returned publicly. `GET /api/analytics/views` optionally accepts `x-visitor-id` to return that browser’s liked state. Likes are anonymous browser estimates, not verified people or fraud-proof votes.

The dashboard shows active likes whose creation date is within the selected period; unlikes remove them from those counts. Public article counts show all currently active likes. No likes are fabricated or backfilled. The additive migration creates `blog_likes` and indexes the page-view timeline and browser timeline; deploy it and regenerate Prisma before running the new API.

## Unique article views

Public article counters and `Blog.viewCount` count each persistent browser once per article, for the lifetime of its identity. `blog_views` enforces this with a composite primary key on article ID and hashed browser ID. The first-view claim, counter increment, and raw visit are committed together. Refreshes, different event IDs, simultaneous tabs, retries, and slug changes cannot increment the same browser/article pair twice. Raw `page_views` and dashboard visit reports still include repeat visits.

The migration `20260927000000_unique_blog_views` backfills each known `v2:` browser/article pair at its earliest visit, and reconciles article counters. It preserves the raw history and excludes anonymous/legacy events from unique counts because their browser identity is unknown. Apply migrations with `bun run db:deploy` before deploying the updated API, then regenerate Prisma. Pause old API collectors during rollout; old instances increment counters using the previous semantics.

Web Locks serialize first-use identity creation across tabs in supporting browsers. If local storage is blocked, visits can still be recorded without a browser identity, but cannot increase unique readership. Clearing storage, private sessions, other browser profiles, and deliberately replacing IDs can create a new identity. This is anonymous browser deduplication, not physical-device identification or fraud-proof audience measurement. Known bots, editor sessions, privacy opt-outs, and unpublished/deleted articles remain excluded from tracking.

## Request and cache budgets

- All blog cards share one React Query request. Counts are fresh in the browser for 5 seconds, refetch on mount, focus and reconnect, and retry network/5xx failures at most twice (1 s, 2 s). Client errors and 429 never retry. The article view is seeded from the card counts, so navigating from the list shows numbers immediately.
- `/api/analytics/blog-counts` is not cached by Next. It goes through the `/api/*` rewrite straight to Nest with `Cache-Control: no-store`, so new readers and likes appear on the next read and the list can show which articles this browser liked. The API answers it with a single SQL query; article counts run their queries in parallel because each one is a round trip to the database region.
- Like toggles for one article share a React Query mutation scope, so they reach the API in click order. Each toggle updates the article and card caches optimistically; a response is applied only when no newer toggle for that article is queued.
- Tracking writes return the article count when they create a new reader. The browser patches its cached counts from that response; likes do the same. No global counter/dashboard invalidation is triggered by public visits or likes. Late initial reads cannot overwrite a completed write.
- Rapid visits to the same path and identity within 10 seconds are coalesced, including reloads within the same tab when session storage works. These rapid repeats no longer generate separate raw visit records. Normal later visits still do. Simultaneous mounts share one pending POST; lifetime uniqueness is still enforced by PostgreSQL.
- Tracking has an eight-second timeout and at most two transient-failure retries with exponential delay and jitter. HTTP 429 and other client errors do not retry automatically. The existing Nest throttle remains in place (300 requests per minute per handler/tracker). No tighter per-IP limits are added because the API currently sees proxy connections and tighter limits could throttle unrelated visitors together. Limits are per API instance with the current in-memory throttler; distributed abuse protection belongs at the gateway or a shared rate-limit store.

Regression tests cover 50 concurrent card queries producing one read, 50 rapid tracking requests producing one POST, cache updates without refetches, late-response races, and retry eligibility.
