import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { PublicViewCount } from '@portfolio/types';
import { visitorId } from './visitor-identity';

export const blogCountsKey = ['blog-counts'] as const;
export const publicViewsKey = (path: string) => ['public-views', path] as const;
export const blogLikeKey = (path: string) => ['blog-like', path] as const;

export class CountsError extends Error {
  constructor(public readonly status?: number) {
    super('Counts unavailable');
  }
}

/* A cold API or a dropped connection should not leave "—" on screen until the
   next focus, but 4xx/429 never retries: those will not fix themselves. */
function retryTransient(failures: number, error: unknown) {
  if (failures >= 2) return false;
  return !(
    error instanceof CountsError &&
    error.status != null &&
    error.status < 500
  );
}

const policy = {
  staleTime: 15_000,
  gcTime: 10 * 60_000,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  refetchOnMount: true,
  retry: retryTransient,
  retryDelay: (attempt: number) => Math.min(1000 * 2 ** attempt, 4000),
} as const;

function withTimeout(signal: AbortSignal | undefined, ms: number) {
  const timeout = AbortSignal.timeout(ms);
  return signal && typeof AbortSignal.any === 'function'
    ? AbortSignal.any([signal, timeout])
    : timeout;
}

async function getCounts<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    // The visitor id only selects this browser's liked flag; totals are shared.
    response = await fetch(url, {
      headers: { 'x-visitor-id': await visitorId() },
      cache: 'no-store',
      signal: withTimeout(signal, 8000),
    });
  } catch {
    throw new CountsError();
  }
  if (!response.ok) throw new CountsError(response.status);
  return response.json();
}

export const blogCountsOptions = () =>
  queryOptions({
    ...policy,
    queryKey: blogCountsKey,
    queryFn: async ({ signal }) => {
      const counts = await getCounts<PublicViewCount[]>(
        '/api/analytics/blog-counts',
        signal,
      );
      if (!Array.isArray(counts)) throw new CountsError();
      return counts;
    },
  });

export const publicViewsOptions = (path: string) =>
  queryOptions({
    ...policy,
    queryKey: publicViewsKey(path),
    queryFn: ({ signal }) =>
      getCounts<PublicViewCount>(
        `/api/analytics/views?path=${encodeURIComponent(path)}`,
        signal,
      ),
  });

/** The card row for `path`, if the list has already loaded it. */
export function cachedCardCount(client: QueryClient, path: string) {
  return client
    .getQueryData<PublicViewCount[]>(blogCountsKey)
    ?.find((row) => row.path === path);
}

/** Current like state for `path` from whichever cache knows it. */
export function cachedLikeState(client: QueryClient, path: string) {
  const detail = client.getQueryData<PublicViewCount>(publicViewsKey(path));
  const card = cachedCardCount(client, path);
  return {
    likes: detail?.likes ?? card?.likes ?? 0,
    liked: detail?.liked ?? card?.liked ?? false,
  };
}

/** Write the same like state into the detail and card caches. */
export function setLikeState(
  client: QueryClient,
  path: string,
  state: { likes: number; liked: boolean },
) {
  client.setQueryData<PublicViewCount>(publicViewsKey(path), (old) =>
    old ? { ...old, ...state } : old,
  );
  client.setQueryData<PublicViewCount[]>(blogCountsKey, (old) =>
    old?.map((row) => (row.path === path ? { ...row, ...state } : row)),
  );
}

/** Apply authoritative write responses without another round trip. */
export async function updateEngagementCache(
  client: QueryClient,
  count: Pick<PublicViewCount, 'path' | 'views'> & Partial<PublicViewCount>,
) {
  const key = publicViewsKey(count.path);
  // An initial GET may have started before the write; apply the write last.
  await client
    .getQueryCache()
    .find({ queryKey: key, exact: true })
    ?.promise?.catch(() => undefined);
  client.setQueryData<PublicViewCount>(key, (old) =>
    old
      ? { ...old, ...count, views: Math.max(old.views ?? 0, count.views ?? 0) }
      : undefined,
  );
  await client
    .getQueryCache()
    .find({ queryKey: blogCountsKey, exact: true })
    ?.promise?.catch(() => undefined);
  client.setQueryData<PublicViewCount[]>(blogCountsKey, (old) =>
    old?.map((row) =>
      row.path === count.path
        ? {
            ...row,
            views: Math.max(row.views ?? 0, count.views ?? 0),
            ...(count.likes == null ? {} : { likes: count.likes }),
            ...(count.liked == null ? {} : { liked: count.liked }),
          }
        : row,
    ),
  );
}
