'use client';

import { useEffect, useRef } from 'react';

/**
 * Count-up for the stats band, eased out (quartic) so it settles gently.
 * Driven by IntersectionObserver so each figure counts once when scrolled
 * into view. Reduced motion / calm flow renders the final value directly.
 */
export function StatsCount({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const reduce = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const calm = document.documentElement.dataset.flow === 'calm';
    if (reduce || calm || value <= 0) {
      node.textContent = String(value);
      return;
    }
    let raf = 0;
    let started = false;
    let observer: IntersectionObserver | null = null;
    const run = () => {
      const t0 = performance.now();
      const duration = 1400;
      const tick = (now: number) => {
        if (document.documentElement.dataset.flow === 'calm') {
          node.textContent = String(value);
          return;
        }
        const progress = Math.min(1, (now - t0) / duration);
        const eased = 1 - (1 - progress) ** 4;
        node.textContent = String(Math.round(eased * value));
        if (progress < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const arm = () => {
      if (observer || started) return;
      observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting && !started) {
            started = true;
            run();
            observer?.disconnect();
          }
        },
        { threshold: 0.4 },
      );
      observer.observe(node);
    };
    const onFlow = () => {
      if (document.documentElement.dataset.flow === 'calm') {
        cancelAnimationFrame(raf);
        node.textContent = String(value);
      }
    };
    window.addEventListener('portfolio:ready', arm);
    window.addEventListener('portfolio:flow', onFlow);
    if (document.documentElement.dataset.motion === 'ready') arm();
    return () => {
      window.removeEventListener('portfolio:ready', arm);
      window.removeEventListener('portfolio:flow', onFlow);
      cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [value]);

  return (
    <span
      ref={ref}
      data-stat-num={value}
      style={{ fontVariantNumeric: 'tabular-nums' }}
    >
      {value}
    </span>
  );
}
