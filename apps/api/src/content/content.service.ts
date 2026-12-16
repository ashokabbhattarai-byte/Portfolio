import { readingMinutes } from './reading-minutes';
import {
  BlogsService,
  blogInclude,
  blogWire,
  publicBlogWhere,
} from '../blogs/blogs.service';
import { Injectable, Optional } from '@nestjs/common';
import type {
  ContentTag,
  PublicBlogSummary,
  AdminStats,
  SiteContent,
} from '@portfolio/types';
import { toProxyStorageUrl } from '../storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';

// The shared package exports TypeScript source. Keep the compiled Node API
// independent of a TypeScript loader and enforce the wire keys at compile time.
const sections = {
  profile: true,
  projects: true,
  blogs: true,
  experience: true,
  skills: true,
  education: true,
  certifications: true,
} satisfies Record<ContentTag, true>;
const contentTags = Object.keys(sections) as ContentTag[];

function toWireCategory(
  value: string,
): SiteContent['projects'][number]['category'] {
  if (value === 'AI') return 'AI';
  if (value === 'FULL_STACK') return 'Full stack';
  return 'Blockchain';
}

@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly blogs?: BlogsService,
  ) {}

  // Share only in-flight reads. A completed result must not survive a CMS
  // mutation and re-populate Next's freshly invalidated cache with stale data.
  private readonly pending = new Map<string, Promise<Partial<SiteContent>>>();

  private async safeRetry<T>(run: () => Promise<T>, label: string): Promise<T> {
    if (typeof this.prisma?.withRetry === 'function') {
      return this.prisma.withRetry(run, label);
    }
    return run();
  }

  async getAdminStats(): Promise<AdminStats> {
    return this.safeRetry(async () => {
      const [counts, profileRow] = await Promise.all([
        this.prisma.$queryRawUnsafe<
          [
            {
              projects: number;
              blogs: number;
              media: number;
              experience: number;
              skills: number;
              education: number;
              certifications: number;
            },
          ]
        >(`
          SELECT
            (SELECT COUNT(*)::int FROM projects) AS projects,
            (SELECT COUNT(*)::int FROM blogs WHERE "deletedAt" IS NULL) AS blogs,
            (SELECT COUNT(*)::int FROM media_assets) AS media,
            (SELECT COUNT(*)::int FROM experience) AS experience,
            (SELECT COUNT(*)::int FROM skills) AS skills,
            (SELECT COUNT(*)::int FROM education) AS education,
            (SELECT COUNT(*)::int FROM certifications) AS certifications
        `),
        this.prisma.profile.findFirst({
          select: { name: true, role: true, email: true },
        }),
      ]);

      const stats = counts[0] ?? {
        projects: 0,
        blogs: 0,
        media: 0,
        experience: 0,
        skills: 0,
        education: 0,
        certifications: 0,
      };

      return {
        projects: Number(stats.projects),
        blogs: Number(stats.blogs),
        media: Number(stats.media),
        experience: Number(stats.experience),
        skills: Number(stats.skills),
        education: Number(stats.education),
        certifications: Number(stats.certifications),
        profile: profileRow,
      };
    }, 'content.adminStats');
  }

  async getMeta() {
    await this.blogs?.drainDueIfNeeded();
    const [projects, blogs, experience, skills, education, certifications] =
      await Promise.all([
        this.prisma.project.count({ where: { published: true } }),
        this.prisma.blog.count({ where: publicBlogWhere }),
        this.prisma.experience.count(),
        this.prisma.skill.count(),
        this.prisma.education.count(),
        this.prisma.certification.count(),
      ]);
    return {
      updatedAt: new Date().toISOString(),
      counts: {
        projects,
        blogs,
        experience,
        skills,
        education,
        certifications,
      },
    };
  }

  // Only keep small derived values. A CMS revision invalidates its own reading
  // time, and deleted posts disappear on the next listing.
  private readingTimes = new Map<
    string,
    { version: number; minutes: number }
  >();
  private summaries?: Promise<{ blogs: PublicBlogSummary[] }>;
  async getBlogSummaries() {
    const pending = (this.summaries ??= this.fetchBlogSummaries());
    try {
      return await pending;
    } finally {
      if (this.summaries === pending) this.summaries = undefined;
    }
  }

  private async fetchBlogSummaries(): Promise<{ blogs: PublicBlogSummary[] }> {
    const times = this.readingTimes;
    // A cold instance needs every duration. Fetch those bodies in the same
    // round trip once, then only request changed versions as a batch.
    const cold = times.size === 0;
    const read = () =>
      this.safeRetry(
        () =>
          this.prisma.blog.findMany({
            where: publicBlogWhere,
            orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
            relationLoadStrategy: 'join',
            select: {
              id: true,
              slug: true,
              title: true,
              excerpt: true,
              tags: true,
              published: true,
              status: true,
              position: true,
              featured: true,
              noIndex: true,
              coverImage: true,
              version: true,
              content: cold,
              updatedAt: true,
              publishedAt: true,
              scheduledAt: true,
              featuredImage: { select: { url: true } },
              images: {
                where: { placement: { in: ['COVER', 'HERO', 'THUMBNAIL'] } },
                orderBy: { position: 'asc' },
                take: 1,
              },
            },
          }),
        'content.blogSummaries',
      );
    // Overlap the idle scheduler probe with the read. A successful publication
    // changes the result, so read again after the transaction commits.
    const [published, initial] = await Promise.all([
      this.blogs?.drainDueIfNeeded(),
      read(),
    ]);
    const rows = published ? await read() : initial;
    if (cold)
      for (const { id, version, content } of rows)
        times.set(id, {
          version,
          minutes: readingMinutes(content),
        });
    const missing = rows.filter(
      (row) => times.get(row.id)?.version !== row.version,
    );
    if (missing.length) {
      const bodies = await this.safeRetry(
        () =>
          this.prisma.blog.findMany({
            where: {
              ...publicBlogWhere,
              id: { in: missing.map((row) => row.id) },
            },
            select: { id: true, version: true, content: true },
          }),
        'content.readingTimes',
      );
      for (const { id, version, content } of bodies)
        times.set(id, {
          version,
          minutes: readingMinutes(content),
        });
    }
    const publishedIds = new Set(rows.map((row) => row.id));
    for (const id of times.keys()) if (!publishedIds.has(id)) times.delete(id);
    return {
      blogs: rows.map(
        ({
          version,
          content,
          featuredImage,
          images,
          publishedAt,
          scheduledAt,
          updatedAt,
          ...row
        }) => {
          void content;
          const cover = featuredImage?.url ?? row.coverImage;
          const reading = times.get(row.id);
          return {
            ...row,
            publishedAt: publishedAt?.toISOString() ?? null,
            scheduledAt: scheduledAt?.toISOString() ?? null,
            updatedAt: updatedAt.toISOString(),
            coverImage: cover ? toProxyStorageUrl(cover) : cover,
            images: images.map((img) => ({
              ...img,
              url: toProxyStorageUrl(img.url),
            })),
            readingMinutes:
              reading && reading.version === version ? reading.minutes : 1,
          };
        },
      ),
    };
  }

  async getSiteContent(): Promise<SiteContent>;
  async getSiteContent(only: string | undefined): Promise<Partial<SiteContent>>;
  async getSiteContent(only?: string): Promise<Partial<SiteContent>> {
    const requested = new Set(
      only
        ?.toLowerCase()
        .split(',')
        .map((key) => key.trim()),
    );
    const selected = contentTags.filter((key) => requested.has(key));
    // Older partial responses always include profile. Unknown filters mean full content.
    const keys = new Set<ContentTag>(
      selected.length ? ['profile', ...selected] : contentTags,
    );
    const key =
      keys.size === contentTags.length ? 'all' : [...keys].sort().join(',');
    const source = this.pending.has('all') ? 'all' : key;
    let pending = this.pending.get(source);
    if (!pending) {
      pending = this.fetchSelected(keys);
      this.pending.set(source, pending);
    }
    try {
      const result = await pending;
      return Object.fromEntries([...keys].map((k) => [k, result[k]]));
    } finally {
      if (this.pending.get(source) === pending) this.pending.delete(source);
    }
  }

  private async fetchSelected(keys: Set<ContentTag>): Promise<SiteContent> {
    return this.safeRetry(async () => {
      if (keys.has('blogs')) await this.blogs?.drainDueIfNeeded();
      const [
        profileRow,
        projects,
        blogs,
        experience,
        skills,
        education,
        certifications,
      ] = await Promise.all([
        this.prisma.profile.findUnique({ where: { id: 'profile' } }),
        keys.has('projects')
          ? this.prisma.project.findMany({
              where: { published: true },
              orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
            })
          : [],
        keys.has('blogs')
          ? this.prisma.blog.findMany({
              where: publicBlogWhere,
              orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
              include: blogInclude,
              relationLoadStrategy: 'join',
            })
          : [],
        keys.has('experience')
          ? this.prisma.experience.findMany({
              orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
            })
          : [],
        keys.has('skills')
          ? this.prisma.skill.findMany({
              orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
            })
          : [],
        keys.has('education')
          ? this.prisma.education.findMany({
              orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
            })
          : [],
        keys.has('certifications')
          ? this.prisma.certification.findMany({
              orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
            })
          : [],
      ]);

      if (!profileRow) throw new Error('Profile not seeded');

      const profile: SiteContent['profile'] = {
        name: profileRow.name,
        role: profileRow.role,
        location: profileRow.location,
        email: profileRow.email,
        github: profileRow.github,
        linkedin: profileRow.linkedin,
        resume: profileRow.resume,
        description: profileRow.description,
        languages: profileRow.languages,
      };

      return {
        profile,
        projects: projects.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          category: toWireCategory(r.category as string),
          role: r.role,
          context: r.context,
          summary: r.summary,
          color: r.color,
          ink: r.ink,
          symbol: r.symbol,
          live: r.live,
          image: r.image,
          gallery: r.gallery,
          overview: r.overview,
          challenge: r.challenge,
          contribution: r.contribution,
          outcome: r.outcome,
          focus: r.focus,
          features: r.features,
          published: r.published,
          featured: r.featured,
          position: r.position,
        })),
        blogs: blogs.map(blogWire),
        experience: experience.map((r) => ({
          id: r.id,
          role: r.role,
          company: r.company,
          dates: r.dates,
          detail: r.detail,
          position: r.position,
        })),
        skills: skills.map((r) => ({
          id: r.id,
          name: r.name,
          items: r.items,
          position: r.position,
        })),
        education: education.map((r) => ({
          id: r.id,
          school: r.school,
          award: r.award,
          dates: r.dates,
          notes: r.notes,
          position: r.position,
        })),
        certifications: certifications.map((r) => ({
          id: r.id,
          title: r.title,
          issuer: r.issuer,
          date: r.date,
          url: r.url,
          position: r.position,
        })),
      };
    }, 'content.fetchSelected');
  }
}
