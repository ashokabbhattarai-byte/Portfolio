'use client';
import { useQuery } from '@tanstack/react-query';
import { publicViewsOptions } from '@/lib/engagement-queries';
import styles from './blog-engagement.module.css';

export function ViewCount({ path }: { path: string }) {
  const { data } = useQuery(publicViewsOptions(path));
  if (data?.views == null) return null;
  return (
    <span
      className={`${styles.stat} view-count`}
      title={
        path.startsWith('/blog/')
          ? 'Unique browsers that have viewed this article. Repeat visits count once.'
          : 'Recorded page views, including return visits. Known bots and signed-in editors are excluded.'
      }
    >
      <span className={styles.eyeIcon} aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </span>
      <span className={styles.statValue}>{data.views.toLocaleString()}</span>
      <span>{data.views === 1 ? 'view' : 'views'}</span>
    </span>
  );
}
