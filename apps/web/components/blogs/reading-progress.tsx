'use client';

import { useEffect, useRef } from 'react';

/**
 * Fixed 2px reading-progress bar for article pages. The fill is the share of
 * the page scrolled, unmodified: easing it would misreport how far along the
 * reader is.
 */
export function ReadingProgress() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let raf = 0;
    let queued = false;

    const render = () => {
      queued = false;
      const scrollable =
        document.documentElement.scrollHeight - window.innerHeight;
      const raw =
        scrollable > 0
          ? Math.min(1, Math.max(0, window.scrollY / scrollable))
          : 0;
      node.style.transform = `scaleX(${raw})`;
    };
    const schedule = () => {
      if (queued) return;
      queued = true;
      raf = requestAnimationFrame(render);
    };

    render();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: 2,
        zIndex: 60,
        pointerEvents: 'none',
      }}
    >
      <div
        ref={ref}
        style={{
          height: '100%',
          width: '100%',
          background:
            'linear-gradient(90deg, color-mix(in srgb, var(--accent) 60%, transparent), var(--accent) 60%, var(--highlight))',
          transform: 'scaleX(0)',
          transformOrigin: 'left',
        }}
      />
    </div>
  );
}
