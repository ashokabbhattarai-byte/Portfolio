'use client';

import { useEffect, useState, type AnchorHTMLAttributes } from 'react';
import { toProxyMediaUrl } from '@/lib/media-url';

let cachedResumeHref: string | null = null;
let lastCheckedAt = 0;
let inflight: Promise<string | null> | null = null;

async function fetchLatestResume(): Promise<string | null> {
  const now = Date.now();
  if (cachedResumeHref && now - lastCheckedAt < 10_000) {
    return cachedResumeHref;
  }
  if (!inflight) {
    inflight = fetch('/api/profile', {
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as {
          resume?: string | null;
        };
        const next = data?.resume?.trim() || null;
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
  const [href, setHref] = useState(() => safeResumeHref(initialHref));

  useEffect(() => {
    setHref(safeResumeHref(initialHref));
    let active = true;
    const sync = () => {
      void fetchLatestResume().then((latest) => {
        if (active && latest) setHref(safeResumeHref(latest));
      });
    };
    // Server-rendered href is already usable. Refresh only on return to an older tab.
    const mountedAt = Date.now();
    const onVisible = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - mountedAt >= 10000
      )
        sync();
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
