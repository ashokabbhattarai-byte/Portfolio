'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicViewCount, SetBlogLike } from '@portfolio/types';
import { visitorId } from '@/lib/visitor-identity';
import {
  blogCountsKey,
  blogCountsOptions,
  blogLikeKey,
  cachedCardCount,
  cachedLikeState,
  publicViewsKey,
  publicViewsOptions,
  setLikeState,
  updateEngagementCache,
} from '@/lib/engagement-queries';
import styles from './blog-engagement.module.css';

function EyeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function HeartIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="15"
      height="15"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78Z" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

/**
 * One like mutation for every surface (list card and article header).
 *
 * Toggles for the same article share a mutation scope, so they reach the API
 * in click order and the last click always wins on the server. Each toggle is
 * applied optimistically to the detail and card caches at once; a server
 * response is only written back when no newer toggle is still queued, so a
 * slow earlier response cannot flip the heart back.
 */
function useBlogLike(path: string) {
  const qc = useQueryClient();
  const mutationKey = blogLikeKey(path);
  const newerQueued = () => qc.isMutating({ mutationKey }) > 1;

  return useMutation({
    mutationKey,
    scope: { id: `blog-like:${path}` },
    mutationFn: async (nextLiked: boolean): Promise<PublicViewCount> => {
      const payload: SetBlogLike = {
        path,
        liked: nextLiked,
        visitorId: await visitorId(),
      };
      const response = await fetch('/api/analytics/like', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      });
      if (!response.ok) {
        throw new Error('Could not save your like. Please try again.');
      }
      return response.json();
    },
    onMutate: async (nextLiked) => {
      await Promise.all([
        qc.cancelQueries({ queryKey: publicViewsKey(path) }),
        qc.cancelQueries({ queryKey: blogCountsKey }),
      ]);
      const previous = cachedLikeState(qc, path);
      const delta = previous.liked === nextLiked ? 0 : nextLiked ? 1 : -1;
      setLikeState(qc, path, {
        liked: nextLiked,
        likes: Math.max(0, previous.likes + delta),
      });
      return { previous };
    },
    onError: (_err, _nextLiked, context) => {
      // A newer toggle owns the state now; rolling back would undo it.
      if (context && !newerQueued()) setLikeState(qc, path, context.previous);
    },
    onSuccess: async (data) => {
      if (!newerQueued()) await updateEngagementCache(qc, data);
    },
  });
}

/** Detail counts, seeded from the list so navigation shows numbers at once. */
function useArticleCounts(path: string) {
  const qc = useQueryClient();
  return useQuery({
    ...publicViewsOptions(path),
    placeholderData: () => cachedCardCount(qc, path),
  });
}

/** Views and likes on a list card. */
export function BlogCounts({ path }: { path: string }) {
  const { data, isError } = useQuery(blogCountsOptions());
  const count = data?.find((row) => row.path === path);
  const mutation = useBlogLike(path);

  if (!count) {
    // No row after a successful load means the API does not list it (yet).
    const placeholder = isError || data ? '—' : '…';
    return (
      <span className={styles.summary} aria-busy={!data && !isError}>
        <span className={styles.stat}>
          <span className={styles.eyeIcon}>
            <EyeIcon />
          </span>
          <span className={styles.statValue}>{placeholder}</span>
        </span>
        <span className={styles.stat}>
          <span className={styles.heartIcon}>
            <HeartIcon />
          </span>
          <span className={styles.statValue}>{placeholder}</span>
        </span>
      </span>
    );
  }

  const views = count.views ?? 0;
  const likes = count.likes ?? 0;
  const isLiked = count.liked ?? false;

  return (
    <span className={styles.summary}>
      <span className={styles.stat} title="Unique readers">
        <span className={styles.eyeIcon}>
          <EyeIcon />
        </span>
        <span className={styles.statValue}>{views.toLocaleString()}</span>
        <span>{views === 1 ? 'view' : 'views'}</span>
      </span>
      <button
        type="button"
        className={`${styles.action} ${styles.likeBtn}`}
        data-active={isLiked || undefined}
        onClick={(event) => {
          // The card is a link; liking must not navigate.
          event.preventDefault();
          event.stopPropagation();
          mutation.mutate(!isLiked);
        }}
        aria-pressed={isLiked}
        aria-label={isLiked ? 'Unlike article' : 'Like article'}
      >
        <span className={styles.heartIcon}>
          <HeartIcon filled={isLiked} />
        </span>
        <span>{isLiked ? 'Liked' : 'Like'}</span>
        <span className={styles.likeCount}>{likes.toLocaleString()}</span>
      </button>
    </span>
  );
}

function useShareNotice(title: string) {
  const [notice, setNotice] = useState('');
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  const flash = (message: string) => {
    setNotice(message);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice(''), 3000);
  };

  const share = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if ((error as Error)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      flash('Link copied');
    } catch {
      flash('Could not copy the link');
    }
  };

  return { notice, flash, share };
}

/** Views, like and share in the article header. */
export function BlogEngagement({
  path,
  title,
}: {
  path: string;
  title: string;
}) {
  const query = useArticleCounts(path);
  const mutation = useBlogLike(path);
  const { notice, flash, share } = useShareNotice(title);

  const data = query.data;
  const ready = data?.views != null;
  const isLiked = data?.liked ?? false;
  const likes = data?.likes ?? 0;
  const views = data?.views ?? 0;
  const placeholder = query.isError ? '—' : '…';

  return (
    <div
      className={styles.engagement}
      aria-label="Article readership and likes"
      aria-busy={!ready && !query.isError}
    >
      <span className={styles.stat} title="Unique readers">
        <span className={styles.eyeIcon}>
          <EyeIcon />
        </span>
        {ready ? (
          <>
            <span className={styles.statValue}>{views.toLocaleString()}</span>
            <span>{views === 1 ? 'view' : 'views'}</span>
          </>
        ) : (
          <span className={styles.statValue}>{placeholder}</span>
        )}
      </span>

      <button
        type="button"
        className={`${styles.action} ${styles.likeBtn}`}
        data-active={isLiked || undefined}
        aria-pressed={isLiked}
        aria-label={isLiked ? 'Remove like' : 'Like article'}
        disabled={!ready}
        onClick={() =>
          mutation.mutate(!isLiked, {
            onError: (error) =>
              flash(error instanceof Error ? error.message : 'Could not save.'),
          })
        }
      >
        <span className={styles.heartIcon}>
          <HeartIcon filled={isLiked} />
        </span>
        <span>{isLiked ? 'Liked' : 'Like'}</span>
        <span className={styles.likeCount}>
          {ready ? likes.toLocaleString() : placeholder}
        </span>
      </button>

      <button
        type="button"
        className={`${styles.action} ${styles.shareBtn}`}
        onClick={share}
      >
        <ShareIcon />
        Share
      </button>

      <span className={styles.notice} role="status" aria-live="polite">
        {notice}
      </span>
    </div>
  );
}

/** End-of-article prompt inviting readers to appreciate or share after reading. */
export function BlogReactionBar({
  path,
  title,
}: {
  path: string;
  title: string;
}) {
  const query = useArticleCounts(path);
  const mutation = useBlogLike(path);
  const { notice, flash, share } = useShareNotice(title);

  const data = query.data;
  const ready = data?.views != null;
  const isLiked = data?.liked ?? false;
  const likes = data?.likes ?? 0;
  const views = data?.views ?? 0;
  const placeholder = query.isError ? '—' : '…';

  return (
    <section
      className={styles.reactionCard}
      aria-label="Enjoyed this article"
      aria-busy={!ready && !query.isError}
    >
      <div className={styles.reactionCopy}>
        <p className={styles.reactionEyebrow}>Found this useful?</p>
        <p className={styles.reactionTitle}>
          {isLiked
            ? 'Thanks for the support — glad it helped.'
            : 'Drop a quick like or share it with a teammate.'}
        </p>
        <p className={styles.reactionMeta}>
          <span>
            <strong>{ready ? views.toLocaleString() : placeholder}</strong>{' '}
            {views === 1 ? 'view' : 'views'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong>{ready ? likes.toLocaleString() : placeholder}</strong>{' '}
            {likes === 1 ? 'like' : 'likes'}
          </span>
          {notice ? (
            <>
              <span aria-hidden="true">·</span>
              <span className={styles.notice} role="status" aria-live="polite">
                {notice}
              </span>
            </>
          ) : null}
        </p>
      </div>

      <div className={styles.reactionActions}>
        <button
          type="button"
          className={`${styles.action} ${styles.likeBtn} ${styles.likeBtnLarge}`}
          data-active={isLiked || undefined}
          aria-pressed={isLiked}
          aria-label={isLiked ? 'Remove like' : 'Like article'}
          disabled={!ready}
          onClick={() =>
            mutation.mutate(!isLiked, {
              onError: (error) =>
                flash(
                  error instanceof Error ? error.message : 'Could not save.',
                ),
            })
          }
        >
          <span className={styles.heartIcon}>
            <HeartIcon filled={isLiked} />
          </span>
          <span>{isLiked ? 'Liked' : 'Like this article'}</span>
          <span className={styles.likeCount}>
            {ready ? likes.toLocaleString() : placeholder}
          </span>
        </button>

        <button
          type="button"
          className={`${styles.action} ${styles.shareBtn} ${styles.shareBtnLarge}`}
          onClick={share}
        >
          <ShareIcon />
          Share
        </button>
      </div>
    </section>
  );
}
