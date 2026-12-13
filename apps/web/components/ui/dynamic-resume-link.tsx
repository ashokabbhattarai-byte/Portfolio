'use client';

import { useEffect, useState, type AnchorHTMLAttributes } from 'react';
import { toProxyMediaUrl } from '@/lib/media-url';

let cachedResumeHref: string | null = null;
let lastCheckedAt = 0;
let inflight: Promise<string | null> | null = null;

async function fetchLatestResume(force = false): Promise<string | null> {
  const now = Date.now();
  if (!force && cachedResumeHref && now - lastCheckedAt < 10_000) {
    return cachedResumeHref;
  }
  if (!inflight) {
    inflight = fetch('/api/content', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as {
          profile?: { resume?: string | null };
        };
        const next = data?.profile?.resume?.trim() || null;
        if (next) {
          cachedResumeHref = next;
          lastCheckedAt = Date.now();
        }
        return next;
      })
      .catch(() => null)
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  initialHref: string;
};

function safeResumeHref(href: string): string {
  const normalized = toProxyMediaUrl(href);
  return /^(https?:\/\/|\/(?!\/))/i.test(normalized)
    ? normalized
    : '/assets/ashok-bhattarai-resume.pdf';
}

export function DynamicResumeLink({ initialHref, children, ...props }: Props) {
  const [href, setHref] = useState(() =>
    safeResumeHref(cachedResumeHref || initialHref),
  );

  useEffect(() => {
    setHref(safeResumeHref(initialHref));
    let active = true;
    const sync = () => {
      void fetchLatestResume().then((latest) => {
        if (active && latest) setHref(safeResumeHref(latest));
      });
    };
    sync();
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [initialHref]);

  return (
    <a href={href} {...props}>
      {children}
    </a>
  );
}
