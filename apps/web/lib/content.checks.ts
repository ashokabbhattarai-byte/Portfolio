import { afterEach, expect, test } from 'bun:test';
import { blogs } from '@/content/blogs';
import { getBlog, getBlogs, getLayoutContent } from './content';

const original = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = original;
});

test('older API and fallback articles are reduced to card fields', async () => {
  globalThis.fetch = (async () => Response.json({ blogs })) as typeof fetch;
  const cards = await getBlogs();
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) {
    expect(card).not.toHaveProperty('content');
    expect(card.readingMinutes).toBeGreaterThan(0);
    expect(card.status).toBe('PUBLISHED');
  }
});

test('an empty CMS collection stays empty and an explicit 404 stays missing', async () => {
  globalThis.fetch = (async () => Response.json({ blogs: [] })) as typeof fetch;
  expect(await getBlogs()).toEqual([]);
  globalThis.fetch = (async () =>
    new Response(null, { status: 404 })) as typeof fetch;
  expect(await getBlog(blogs[0].slug)).toBeUndefined();
});

test('unavailable API preserves the committed article and metadata', async () => {
  globalThis.fetch = (async () =>
    new Response(null, { status: 503 })) as typeof fetch;
  expect((await getBlog(blogs[0].slug))?.content).toBe(blogs[0].content);
  const layout = await getLayoutContent();
  expect(layout.profile.name).toBeTruthy();
  expect(layout.projects.length).toBeGreaterThan(0);
});

test('public reads isolate blog cache tags and lifetimes from the layout', async () => {
  const policies: Record<string, number> = {};
  globalThis.fetch = (async (
    input: string,
    init: { next: { tags: string[]; revalidate: number } },
  ) => {
    policies[init.next.tags.join(',') + new URL(input).pathname] =
      init.next.revalidate;
    return Response.json(input.endsWith('/projects') ? [] : { blogs: [] });
  }) as unknown as typeof fetch;
  await Promise.all([getLayoutContent(), getBlogs(), getBlog('example')]);
  expect(policies).toEqual({
    'profile,experience,skills,education,certifications/api/content': 3600,
    'projects/api/projects': 900,
    'blogs/api/content': 60,
    'blogs/api/blogs/example': 900,
  });
});
