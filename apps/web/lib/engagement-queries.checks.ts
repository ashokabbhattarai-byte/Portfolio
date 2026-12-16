import { afterEach, expect, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import {
  blogCountsOptions,
  cachedLikeState,
  setLikeState,
  updateEngagementCache,
} from './engagement-queries';
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('50 simultaneous cards and repeat mounts share one counts request', async () => {
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    await new Promise((resolve) => setTimeout(resolve, 5));
    return Response.json([{ path: '/blog/a', views: 2, likes: 1 }]);
  }) as typeof fetch;
  const client = new QueryClient();
  try {
    await Promise.all(
      Array.from({ length: 50 }, () => client.fetchQuery(blogCountsOptions())),
    );
    await client.fetchQuery(blogCountsOptions());
    expect(calls).toBe(1);
    await updateEngagementCache(client, {
      path: '/blog/a',
      views: 3,
      likes: 2,
      liked: true,
    });
    expect(calls).toBe(1);
    // Card counts are per-visitor now, so the like write carries liked too.
    expect(client.getQueryData(['blog-counts'])).toEqual([
      { path: '/blog/a', views: 3, likes: 2, liked: true },
    ]);
  } finally {
    client.clear();
  }
});

test('late initial reads cannot overwrite write results', async () => {
  const client = new QueryClient();
  const key = ['public-views', '/blog/a'];
  const initial = client.fetchQuery({
    queryKey: key,
    queryFn: async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { path: '/blog/a', views: 1, likes: 4, liked: true };
    },
  });
  await updateEngagementCache(client, { path: '/blog/a', views: 2 });
  await initial;
  expect(client.getQueryData(key)).toEqual({
    path: '/blog/a',
    views: 2,
    likes: 4,
    liked: true,
  });
  await updateEngagementCache(client, { path: '/blog/a', views: 1 });
  expect(client.getQueryData<{ views: number }>(key)?.views).toBe(2);
  client.clear();
});

test('client errors and rate limits never retry', async () => {
  for (const status of [400, 404, 429]) {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response('', { status });
    }) as typeof fetch;
    const client = new QueryClient();
    await expect(client.fetchQuery(blogCountsOptions())).rejects.toThrow(
      'Counts unavailable',
    );
    expect(calls).toBe(1);
    client.clear();
  }
});

test('transient failures retry at most twice, then recover', async () => {
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return new Response('', { status: 503 });
  }) as typeof fetch;
  const client = new QueryClient();
  const options = { ...blogCountsOptions(), retryDelay: 0 };
  await expect(client.fetchQuery(options)).rejects.toThrow(
    'Counts unavailable',
  );
  expect(calls).toBe(3);

  calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    if (calls === 1) throw new TypeError('network down');
    return Response.json([{ path: '/blog/a', views: 1, likes: 0 }]);
  }) as typeof fetch;
  client.clear();
  expect(await client.fetchQuery(options)).toEqual([
    { path: '/blog/a', views: 1, likes: 0 },
  ]);
  expect(calls).toBe(2);
  client.clear();
});

test('like state is written to detail and card caches together', async () => {
  const client = new QueryClient();
  client.setQueryData(
    ['blog-counts'],
    [
      { path: '/blog/a', views: 4, likes: 1, liked: false },
      { path: '/blog/b', views: 9, likes: 3, liked: true },
    ],
  );
  client.setQueryData(['public-views', '/blog/a'], {
    path: '/blog/a',
    views: 4,
    likes: 1,
    liked: false,
  });
  expect(cachedLikeState(client, '/blog/a')).toEqual({
    likes: 1,
    liked: false,
  });
  setLikeState(client, '/blog/a', { likes: 2, liked: true });
  expect(client.getQueryData(['public-views', '/blog/a'])).toEqual({
    path: '/blog/a',
    views: 4,
    likes: 2,
    liked: true,
  });
  expect(client.getQueryData(['blog-counts'])).toEqual([
    { path: '/blog/a', views: 4, likes: 2, liked: true },
    { path: '/blog/b', views: 9, likes: 3, liked: true },
  ]);
  // Card data alone is enough to seed the article view.
  expect(cachedLikeState(client, '/blog/b')).toEqual({
    likes: 3,
    liked: true,
  });
  client.clear();
});

test('invalid counts responses cannot crash the blog cards', async () => {
  globalThis.fetch = (async () => Response.json({})) as typeof fetch;
  const client = new QueryClient();
  try {
    await expect(
      client.fetchQuery({ ...blogCountsOptions(), retry: false }),
    ).rejects.toThrow('Counts unavailable');
  } finally {
    client.clear();
  }
});
