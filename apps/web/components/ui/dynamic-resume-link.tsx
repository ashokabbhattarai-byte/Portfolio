'use client';

import { useEffect, useState, type AnchorHTMLAttributes } from 'react';

let cachedResumeHref: string | null = null;
let inflight: Promise<string | null> | null = null;

async function fetchLatestResume(): Promise<string | null> {
  if (!inflight) {
    inflight = fetch('/api/content', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as {
          profile?: { resume?: string | null };
        };
        const next = data?.profile?.resume?.trim() || null;
        if (next) cachedResumeHref = next;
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

export function DynamicResumeLink({ initialHref, children, ...props }: Props) {
  const [href, setHref] = useState(() => cachedResumeHref || initialHref);

  useEffect(() => {
    setHref(cachedResumeHref || initialHref);
    let active = true;
    fetchLatestResume().then((latest) => {
      if (active && latest) setHref(latest);
    });
    return () => {
      active = false;
    };
  }, [initialHref]);

  return (
    <a href={href} {...props}>
      {children}
    </a>
  );
}
