import {
  BlogsService,
  blogInclude,
  blogWire,
  publicBlogWhere,
} from '../blogs/blogs.service';
import { Injectable, Optional } from '@nestjs/common';
import type { AdminStats, SiteContent } from '@portfolio/types';
import { PrismaService } from '../prisma/prisma.service';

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
  private pending: Promise<SiteContent> | null = null;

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

  async getMeta(): Promise<{
    updatedAt: string | null;
    counts: Record<string, number>;
  }> {
    const site = await this.getSiteContent();
    const updatedAt = new Date().toISOString();
    return {
      updatedAt,
      counts: {
        projects: site.projects.length,
        blogs: site.blogs.length,
        experience: site.experience.length,
        skills: site.skills.length,
        education: site.education.length,
        certifications: site.certifications.length,
      },
    };
  }

  async getSiteContent(only?: string): Promise<SiteContent> {
    const pending = this.pending ?? (this.pending = this.fetchAll());
    let full: SiteContent;
    try {
      full = await pending;
    } finally {
      if (this.pending === pending) this.pending = null;
    }
    if (!only) return full;
    const keys = new Set(
      only
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    );
    // Return sparse SiteContent – caller requested subset for faster TTFB
    const out: Partial<SiteContent> & Pick<SiteContent, 'profile'> = {
      profile: full.profile,
    } as never;
    if (keys.has('projects')) (out as SiteContent).projects = full.projects;
    if (keys.has('blogs')) (out as SiteContent).blogs = full.blogs;
    if (keys.has('experience'))
      (out as SiteContent).experience = full.experience;
    if (keys.has('skills')) (out as SiteContent).skills = full.skills;
    if (keys.has('education')) (out as SiteContent).education = full.education;
    if (keys.has('certifications'))
      (out as SiteContent).certifications = full.certifications;
    // If no known keys, return full
    if (Object.keys(out).length === 1) return full;
    return out as SiteContent;
  }

  private async fetchAll(): Promise<SiteContent> {
    return this.safeRetry(async () => {
      if (this.blogs) {
        await this.blogs.drainDueIfNeeded();
      }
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
        this.prisma.project.findMany({
          where: { published: true },
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        }),
        this.prisma.blog.findMany({
          where: publicBlogWhere,
          orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
          include: blogInclude,
          relationLoadStrategy: 'join',
        }),
        this.prisma.experience.findMany({
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        }),
        this.prisma.skill.findMany({
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        }),
        this.prisma.education.findMany({
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        }),
        this.prisma.certification.findMany({
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        }),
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
    }, 'content.fetchAll');
  }
}
