import { cache } from 'react';
import {
  estimateReadingTime,
  type PublicBlogSummary,
  type Blog,
  type Certification,
  type ContentTag,
  type Education,
  type Experience,
  type Profile,
  type Project,
  type SiteContent,
  type Skill,
} from '@portfolio/types';
import {
  certifications,
  education,
  experience,
  profile,
  skills,
} from '@/content/profile';
import { projects } from '@/content/projects';
import { blogs } from '@/content/blogs';
import { rewriteMarkdownMediaUrls, toProxyMediaUrl } from './media-url';
/* Server-only. The browser never reaches the API directly — it calls /api on
   its own origin and next.config.ts rewrites. */
const apiUrl = process.env.API_URL ?? 'https://api.ashokbhattarai1.com.np';
async function load<T>(
  path: string,
  tags: readonly ContentTag[],
  revalidate: number,
): Promise<T | null | undefined> {
  try {
    const response = await fetch(`${apiUrl}${path}`, {
      next: { tags: [...tags], revalidate },
      /* Node's fetch has no default timeout, so an API that accepts the
         connection and then hangs would stall the build rather than fall
         through to the committed content. */
      signal: AbortSignal.timeout(2500),
    });
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as T;
  } catch (error) {
    console.warn(
      `[content] ${apiUrl}${path} unavailable — serving committed content:`,
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}
const ordered = <T extends { position: number }>(items: T[]) =>
  [...items].sort((a, b) => a.position - b.position);

const normalizeProfile = (value: Profile): Profile => ({
  ...value,
  resume: toProxyMediaUrl(value.resume),
});

const normalizeProject = (value: Project): Project => ({
  ...value,
  image: value.image ? toProxyMediaUrl(value.image) : value.image,
  gallery: value.gallery ? toProxyMediaUrl(value.gallery) : value.gallery,
});

const normalizeBlog = (value: Blog): Blog => ({
  ...value,
  coverImage: value.coverImage
    ? toProxyMediaUrl(value.coverImage)
    : value.coverImage,
  gallery: value.gallery ? toProxyMediaUrl(value.gallery) : value.gallery,
  content: rewriteMarkdownMediaUrls(value.content),
  featuredImage: value.featuredImage
    ? {
        ...value.featuredImage,
        url: toProxyMediaUrl(value.featuredImage.url),
      }
    : value.featuredImage,
  ogImage: value.ogImage
    ? { ...value.ogImage, url: toProxyMediaUrl(value.ogImage.url) }
    : value.ogImage,
  images: value.images?.map((img) => ({
    ...img,
    url: toProxyMediaUrl(img.url),
  })),
});
const latestFirst = <T extends Pick<Blog, 'publishedAt' | 'position'>>(
  items: T[],
) =>
  [...items].sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    if (tb !== ta) return tb - ta;
    return a.position - b.position;
  });
/* A missing key means the API did not send that resource; an empty array means
   the CMS genuinely has none of it. Only the former falls back. */
const list = <T>(value: unknown, committedValue: T[]) =>
  Array.isArray(value) ? (value as T[]) : committedValue;
// The bio sections share a lifetime and are consumed together by the layout.
// Blog refreshes must never invalidate these, or the projects list.
const bioTags = [
  'profile',
  'experience',
  'skills',
  'education',
  'certifications',
] as const;
const getBio = cache(async () => {
  const data = await load<Partial<SiteContent>>(
    '/api/content?only=' + bioTags.join(','),
    bioTags,
    3600,
  );
  return {
    profile: normalizeProfile(data?.profile ?? profile),
    experience: ordered(list(data?.experience, experience)),
    skills: ordered(list(data?.skills, skills)),
    education: ordered(list(data?.education, education)),
    certifications: ordered(list(data?.certifications, certifications)),
  };
});
export const getProjects = cache(async () => {
  const data = await load<Project[]>('/api/projects', ['projects'], 900);
  return ordered(list(data, projects))
    .filter((p) => p.published)
    .map(normalizeProject);
});

// Explicit projection also protects the client payload during a rolling API upgrade.
function summary(post: Blog | PublicBlogSummary): PublicBlogSummary {
  const {
    id,
    slug,
    title,
    excerpt,
    tags,
    published,
    status,
    position,
    featured,
    publishedAt,
    scheduledAt,
    updatedAt,
    noIndex,
    coverImage,
    images,
  } = post;
  return {
    id,
    slug,
    title,
    excerpt,
    tags,
    published,
    status,
    position,
    featured,
    publishedAt,
    scheduledAt,
    updatedAt,
    noIndex,
    readingMinutes:
      'readingMinutes' in post
        ? post.readingMinutes
        : estimateReadingTime(post.content).minutes,
    coverImage: coverImage ? toProxyMediaUrl(coverImage) : coverImage,
    images: (images ?? [])
      .filter((i) => ['COVER', 'HERO', 'THUMBNAIL'].includes(i.placement))
      .slice(0, 1)
      .map((img) => ({ ...img, url: toProxyMediaUrl(img.url) })),
  };
}
export const getBlogs = cache(async () => {
  const data = await load<{ blogs: PublicBlogSummary[] }>(
    '/api/content?only=blogs&view=summary',
    ['blogs'],
    60,
  );
  return latestFirst(list<Blog | PublicBlogSummary>(data?.blogs, blogs))
    .filter((b) => b.published && b.status === 'PUBLISHED')
    .map(summary);
});
export const getLayoutContent = cache(async () => {
  const [bio, projects] = await Promise.all([getBio(), getProjects()]);
  return { ...bio, projects };
});
export const getProfile = async (): Promise<Profile> =>
  (await getBio()).profile;
export const getExperience = async (): Promise<Experience[]> =>
  (await getBio()).experience;
export const getSkills = async (): Promise<Skill[]> => (await getBio()).skills;
export const getEducation = async (): Promise<Education[]> =>
  (await getBio()).education;
export const getCertifications = async (): Promise<Certification[]> =>
  (await getBio()).certifications;
/* The listing is already in hand, so the per-slug endpoint is only consulted
   when the slug is not in it — a project the listing omitted rather than one
   that does not exist. */
export const getProject = cache(
  async (slug: string): Promise<Project | undefined> => {
    const known = (await getProjects()).find(
      (project) => project.slug === slug,
    );
    if (known) return known;
    const direct = await load<Project>(
      `/api/projects/${encodeURIComponent(slug)}`,
      ['projects'],
      900,
    );
    return direct ? normalizeProject(direct) : undefined;
  },
);
export const getBlog = cache(
  async (slug: string): Promise<Blog | undefined> => {
    const post = await load<Blog>(
      '/api/blogs/' + encodeURIComponent(slug),
      ['blogs'],
      900,
    );
    // A real 404 must not resurrect a removed article from the bundled copy.
    if (post === null)
      return blogs.find(
        (b) => b.slug === slug && b.published && b.status === 'PUBLISHED',
      );
    return post?.slug === slug && post.published && post.status === 'PUBLISHED'
      ? normalizeBlog(post)
      : undefined;
  },
);
