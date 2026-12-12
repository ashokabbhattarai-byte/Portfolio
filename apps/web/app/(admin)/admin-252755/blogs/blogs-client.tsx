'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ListControls, usePagedList } from '@/components/admin/paged-list';
import type { BlogSummary, PageResult } from '@portfolio/types';
import { adminApi } from '@/lib/admin-api';
import { qk } from '@/lib/query/keys';
import { SelectField } from '@/components/admin/fields';
import { formatBlogDate } from '@/lib/blog-utils';
import { describeSchedule } from '@/components/admin/schedule-picker';

const statuses = [
  'DRAFT',
  'REVIEW',
  'PUBLISHED',
  'SCHEDULED',
  'UNPUBLISHED',
  'ARCHIVED',
] as const;
export function BlogsClient({ initial }: { initial: PageResult<BlogSummary> }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [filter, setFilter] = useState('ALL');
  const [tag, setTag] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const list = usePagedList(
    'blogs',
    initial,
    adminApi.blogOps.search,
    { status: filter === 'ALL' ? undefined : filter, tag: tag || undefined },
    'newest',
  );
  const blogs = list.rows;
  const visible = blogs;
  const search = list.search;
  const setSearch = list.setSearch;
  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: qk.blogs() }),
      qc.invalidateQueries({ queryKey: qk.siteContent() }),
      fetch('/api/admin/revalidate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tags: ['blogs', 'content'],
          paths: ['/blog', '/'],
        }),
      }).catch(() => undefined),
      list.refetch(),
    ]);
    router.refresh();
  }
  async function sweepScheduled() {
    setBusy(true);
    try {
      const res = await adminApi.blogOps.publishDue();
      await refresh();
      if (res.published > 0) {
        setMessage(`Published ${res.published} scheduled article(s).`);
      } else {
        setMessage('All scheduled articles are up to date.');
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not process scheduled articles.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function publishNow(post: BlogSummary) {
    if (!confirm(`Publish “${post.title}” now immediately?`)) return;
    setBusy(true);
    try {
      await adminApi.blogOps.publishNow(post.id);
      await refresh();
      setMessage(`Published “${post.title}”.`);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not publish article.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(post: BlogSummary) {
    if (!confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await adminApi.blogs.remove(post.id);
      await refresh();
      setMessage('Post deleted.');
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not delete the post.',
      );
    } finally {
      setBusy(false);
    }
  }

  const hasScheduled = visible.some((p) => p.status === 'SCHEDULED');

  return (
    <div className="blog-manager">
      <div className="blog-manager-toolbar">
        <div>
          <h2>Your articles</h2>
          <p>Manage drafts, scheduled releases, and published articles.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {hasScheduled && (
            <button
              type="button"
              className="adm-btn ghost tiny"
              disabled={busy}
              onClick={() => sweepScheduled()}
              title="Check and publish any scheduled articles whose release time has arrived"
            >
              ⚡ Publish due
            </button>
          )}
          <Link className="adm-btn primary" href="/admin-252755/blogs/new">
            + New article
          </Link>
        </div>
      </div>
      <ListControls
        list={list}
        label="articles"
        sortOptions={['newest', 'oldest', 'updated', 'title']}
      >
        <SelectField
          id="blog-filter"
          label="Publication status"
          value={filter}
          onChange={(value) => {
            setFilter(value);
            list.setPage(1);
          }}
          options={['ALL', ...statuses]}
        />
        <label>
          Tag
          <input
            value={tag}
            onChange={(e) => {
              setTag(e.target.value);
              list.setPage(1);
            }}
            placeholder="Exact tag"
          />
        </label>
      </ListControls>
      <p role="status" className="adm-hint">
        {message ||
          `${visible.length} ${visible.length === 1 ? 'article' : 'articles'} shown`}
      </p>
      <div className="adm-rows">
        {visible.map((post) => {
          const isOverdue =
            post.status === 'SCHEDULED' &&
            post.scheduledAt &&
            new Date(post.scheduledAt).getTime() <= now;
          return (
            <div key={post.id} className="adm-row blog-manager-row">
              <div className="adm-row-main">
                <div className="blog-row-meta">
                  <span className="blog-status" data-status={post.status}>
                    {post.status.toLowerCase()}
                  </span>
                  {post.createdByAI && (
                    <span title="Drafted by an AI agent">AI</span>
                  )}
                  {/* A scheduled post's whole point is the time it goes out, so
                      that belongs in the list, not one click inside it. */}
                  {post.status === 'SCHEDULED' && post.scheduledAt && (
                    <span
                      className={`blog-row-when${isOverdue ? ' is-overdue' : ''}`}
                    >
                      {isOverdue ? '⚡ Due now · ' : 'Goes out '}
                      {describeSchedule(post.scheduledAt)}
                    </span>
                  )}
                </div>
                <Link
                  className="blog-row-title"
                  href={`/admin-252755/blogs/${post.id}/edit`}
                >
                  {post.title}
                </Link>
                <p>{post.excerpt}</p>
                <span className="adm-hint">
                  /blog/{post.slug}
                  {post.updatedAt
                    ? ` · Updated ${formatBlogDate(post.updatedAt)}`
                    : ''}
                </span>
              </div>
              <div className="blog-row-actions">
                {post.status === 'SCHEDULED' && (
                  <button
                    type="button"
                    className="adm-btn tiny primary"
                    disabled={busy}
                    onClick={() => publishNow(post)}
                    title="Publish immediately without waiting for schedule"
                  >
                    Publish now
                  </button>
                )}
                <a
                  className="adm-btn tiny"
                  href={`/admin-252755/analytics/blogs/${post.id}`}
                  title="View detailed analytics"
                >
                  Analytics
                </a>
                <Link
                  className="adm-btn tiny"
                  href={`/admin-252755/blogs/${post.id}/edit`}
                >
                  Edit
                </Link>
                {post.status === 'PUBLISHED' && (
                  <a
                    className="adm-btn tiny"
                    href={`/blog/${post.slug}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View ↗
                  </a>
                )}
                <button
                  className="adm-btn tiny danger"
                  disabled={busy}
                  onClick={() => remove(post)}
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}
        {!list.isFetching && !list.error && !visible.length && (
          <div className="blog-empty">
            <h3>
              {search || filter !== 'ALL' || tag
                ? 'No matching articles'
                : 'Your next idea starts here.'}
            </h3>
            <p>
              {search || filter !== 'ALL' || tag
                ? 'Try another search or publication status.'
                : 'Create a private draft, shape your story, then preview it before publishing.'}
            </p>
            {(search || filter !== 'ALL' || tag) && (
              <button
                className="adm-btn"
                onClick={() => {
                  setSearch('');
                  setFilter('ALL');
                  setTag('');
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
