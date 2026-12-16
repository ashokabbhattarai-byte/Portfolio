import { readingMinutes } from '../src/content/reading-minutes';
import { estimateReadingTime } from '@portfolio/types';
import { expect, test } from 'bun:test';
import { ContentService } from '../src/content/content.service';

function fixture() {
  let reads = 0;
  let fail = false;
  let title = 'Original';
  let where: unknown;
  const empty = { findMany: async () => [] };
  const service = new ContentService({
    profile: {
      findUnique: async () => {
        reads++;
        await new Promise((resolve) => setTimeout(resolve, 5));
        if (fail) throw new Error('offline');
        return { name: title, languages: 'English' };
      },
    },
    project: empty,
    experience: empty,
    skill: empty,
    education: empty,
    certification: empty,
    blog: {
      findMany: async (query: { where: unknown }) => {
        where = query.where;
        return [
          {
            id: 'published',
            title,
            status: 'PUBLISHED',
            published: true,
            seoTitle: 'Search title',
            noIndex: true,
            featuredImage: {
              id: 'media',
              url: 'https://example.com/cover.webp',
            },
            images: [],
            inlineMedia: [],
            ogImage: null,
            author: null,
            deletedAt: null,
          },
        ];
      },
    },
  } as never);
  return {
    service,
    reads: () => reads,
    where: () => where,
    rename: () => {
      title = 'Updated';
    },
    fail: (value: boolean) => {
      fail = value;
    },
  };
}

test('simultaneous full and partial content requests share one database read', async () => {
  const f = fixture();
  const result = await Promise.all([
    f.service.getSiteContent(),
    f.service.getSiteContent('blogs'),
    f.service.getSiteContent(),
  ]);
  expect(f.reads()).toBe(1);
  expect(result[0].blogs).toHaveLength(1);
  expect(result[1].projects).toBeUndefined();
  expect(f.where()).toEqual({
    deletedAt: null,
    status: 'PUBLISHED',
    published: true,
  });
  expect(result[0].blogs[0]).toMatchObject({
    seoTitle: 'Search title',
    noIndex: true,
    coverImage: 'https://example.com/cover.webp',
  });
});

test('completed reads do not mask subsequent content edits', async () => {
  const f = fixture();
  expect((await f.service.getSiteContent()).profile.name).toBe('Original');
  f.rename();
  expect((await f.service.getSiteContent()).profile.name).toBe('Updated');
  expect(f.reads()).toBe(2);
});

test('failed content reads release the shared request and can recover', async () => {
  const f = fixture();
  f.fail(true);
  const results = await Promise.allSettled([
    f.service.getSiteContent(),
    f.service.getSiteContent(),
  ]);
  expect(results.every((r) => r.status === 'rejected')).toBe(true);
  expect(f.reads()).toBe(1);
  f.fail(false);
  expect((await f.service.getSiteContent()).profile.name).toBe('Original');
});

test('profile-only requests skip blog publishing and all collection reads', async () => {
  let sweeps = 0;
  const service = new ContentService(
    { profile: { findUnique: async () => ({ name: 'A' }) } } as never,
    { drainDueIfNeeded: async () => sweeps++ } as never,
  );
  const result = await service.getSiteContent(' PROFILE,profile ');
  expect(Object.keys(result)).toEqual(['profile']);
  expect(result.profile?.name).toBe('A');
  expect(sweeps).toBe(0);
});

test('unrelated collections cannot delay or break project requests', async () => {
  const service = new ContentService({
    profile: { findUnique: async () => ({ name: 'A' }) },
    project: { findMany: async () => [] },
  } as never);
  const result = await service.getSiteContent('projects');
  expect(result.projects).toEqual([]);
  expect(result.blogs).toBeUndefined();
  expect(result.profile?.name).toBe('A');
});

test('blog summaries share in-flight work and refresh reading times only for revised posts', async () => {
  let version = 1,
    metadataReads = 0,
    bodyReads = 0;
  const service = new ContentService({
    blog: {
      findMany: async ({
        select,
        where,
      }: {
        select: Record<string, unknown>;
        where: Record<string, unknown>;
      }) => {
        expect(where).toMatchObject({
          status: 'PUBLISHED',
          published: true,
          deletedAt: null,
        });
        if (select.content) bodyReads++;
        if (select.content && !select.title) {
          expect(where.id).toEqual({ in: ['a'] });
          return [{ id: 'a', version, content: 'text '.repeat(225 * version) }];
        }
        metadataReads++;
        return [
          {
            id: 'a',
            version,
            images: [],
            updatedAt: new Date(0),
            title: 'Post ' + version,
            ...(select.content
              ? { content: 'text '.repeat(225 * version) }
              : {}),
            featuredImage: null,
          },
        ];
      },
    },
  } as never);
  const [first] = await Promise.all([
    service.getBlogSummaries(),
    service.getBlogSummaries(),
  ]);
  expect(first.blogs[0].readingMinutes).toBe(1);
  expect(first.blogs[0]).not.toHaveProperty('content');
  expect(metadataReads).toBe(1);
  await service.getBlogSummaries();
  expect(bodyReads).toBe(1);
  version++;
  const revised = await service.getBlogSummaries();
  expect(revised.blogs[0]).toMatchObject({
    readingMinutes: 2,
    title: 'Post 2',
  });
  expect(bodyReads).toBe(2);
});

test('the first summary response includes an article published during the read', async () => {
  let published = false;
  const service = new ContentService(
    {
      blog: {
        findMany: async () =>
          published
            ? [
                {
                  id: 'new',
                  version: 1,
                  images: [],
                  content: 'Today',
                  updatedAt: new Date(0),
                },
              ]
            : [],
      },
    } as never,
    {
      drainDueIfNeeded: async () => {
        await Promise.resolve();
        published = true;
        return 1;
      },
    } as never,
  );
  const result = await service.getBlogSummaries();
  expect(result.blogs.map((post) => post.id)).toEqual(['new']);
  expect(result.blogs[0]).not.toHaveProperty('content');
});

test('API summary durations match the public Markdown estimator', () => {
  for (const text of [
    '',
    'word '.repeat(225),
    'word '.repeat(226),
    'word '.repeat(220) +
      '```ignore these extra words inside a code block``` [a](url)',
  ]) {
    expect(readingMinutes(text)).toBe(estimateReadingTime(text).minutes);
  }
});
