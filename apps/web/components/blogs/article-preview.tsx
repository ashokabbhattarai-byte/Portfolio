'use client';

import { useState } from 'react';
import { BlogContent } from '@/components/blogs/blog-content';
import {
  composeBlogMarkdown,
  estimateReadingTime,
  formatBlogDate,
  getBlogCover,
} from '@/lib/blog-utils';
import styles from '@/app/(public)/blog/[slug]/blog-detail.module.css';

type PreviewImage = {
  url: string;
  alt?: string | null;
  caption?: string | null;
  placement: string;
};

/**
 * The editor's preview, built from the public article page's own stylesheet
 * and renderer so what the writer sees is what readers get: same title
 * scale, cover crop, reading width, image sizing and captions.
 */
export function ArticlePreview({
  title,
  excerpt,
  content,
  tags,
  coverUrl,
  coverAlt,
  coverCaption,
  coverImage,
  featuredImage,
  images,
  gallery,
  publishedAt,
  linkedinUrl,
}: {
  title: string;
  excerpt: string;
  content: string;
  tags: string[];
  coverUrl?: string | null;
  coverAlt?: string | null;
  coverCaption?: string | null;
  coverImage?: string | null;
  featuredImage?: { url: string; alt?: string | null } | null;
  images?: PreviewImage[] | null;
  gallery?: string | null;
  publishedAt?: string | null;
  linkedinUrl?: string | null;
}) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const reading = estimateReadingTime(content);
  const cover =
    coverUrl !== undefined
      ? {
          url: coverUrl || null,
          alt: coverAlt ?? (title || null),
          caption: coverCaption ?? null,
        }
      : getBlogCover({
          title: title || 'Article',
          coverImage,
          featuredImage,
          images,
        });
  const articleMarkdown = composeBlogMarkdown({
    title: title || 'Article',
    content: content || 'Start writing to see your article.',
    images,
    gallery,
  });
  const dateLabel = formatBlogDate(publishedAt) || 'Today';

  return (
    <div className="article-preview">
      <div className="article-preview-bar" role="group" aria-label="Width">
        <span>Preview · unsaved changes</span>
        <span className="spacer" />
        {(['desktop', 'mobile'] as const).map((option) => (
          <button
            key={option}
            type="button"
            className={`adm-btn tiny${device === option ? ' is-chosen' : ''}`}
            aria-pressed={device === option}
            onClick={() => setDevice(option)}
          >
            {option === 'desktop' ? 'Desktop' : 'Phone'}
          </button>
        ))}
      </div>

      <div className={`article-preview-frame is-${device}`}>
        <article className={styles.shell}>
          <header className={styles.heroHeader}>
            {tags.length > 0 && (
              <div className={styles.tagsRow}>
                {tags.map((tag, i) => (
                  <span key={`${tag}-${i}`} className={styles.tagChip}>
                    {tag}
                  </span>
                ))}
              </div>
            )}
            <h1 className={styles.title}>{title || 'Your article title'}</h1>
            <p className={styles.deck}>
              {excerpt || 'Your short summary appears here, under the title.'}
            </p>
            <div className={styles.metaStrip}>
              <div className={styles.metaRight}>
                <span>{dateLabel}</span>
                <span className={styles.metaDot} aria-hidden="true">
                  •
                </span>
                <span>{reading.text}</span>
                {linkedinUrl ? (
                  <a
                    href={linkedinUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.linkedinBtn}
                  >
                    Discuss on LinkedIn <span aria-hidden="true">↗</span>
                  </a>
                ) : null}
              </div>
            </div>
            {cover.url ? (
              <figure className={styles.coverFigure}>
                <div className={styles.coverWrapper}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cover.url}
                    alt={cover.alt || title}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                    }}
                  />
                </div>
                {cover.caption ? (
                  <figcaption className={styles.coverCaption}>
                    {cover.caption}
                  </figcaption>
                ) : null}
              </figure>
            ) : (
              <p className="article-preview-nocover">
                No featured image — the article starts straight after the
                summary.
              </p>
            )}
          </header>
          <div className={`${styles.readingColumn} article-preview-reading`}>
            <BlogContent
              content={articleMarkdown}
              title={title}
              skipImages={cover.url ? [cover.url] : undefined}
            />
          </div>
        </article>
      </div>
    </div>
  );
}
