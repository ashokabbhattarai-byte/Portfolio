'use client';
import Link from 'next/link';
import { useContext, type ComponentProps } from 'react';
import { MotionContext } from './motion-provider';
export function TransitionLink({
  href,
  children,
  onClick,
  ...props
}: ComponentProps<typeof Link>) {
  const motion = useContext(MotionContext);
  return (
    <Link
      href={href}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (
          event.defaultPrevented ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0 ||
          props.target === '_blank'
        )
          return;
        if (!motion.isProvided) return;
        let target: string | null = null;
        if (typeof href === 'string') {
          target = href;
        } else if (href.pathname) {
          const search =
            typeof href.search === 'string'
              ? href.search
              : href.query && typeof href.query === 'object'
                ? `?${new URLSearchParams(
                    Object.entries(href.query).map(([k, v]) => [
                      k,
                      String(v ?? ''),
                    ]),
                  ).toString()}`
                : '';
          target = `${href.pathname}${search === '?' ? '' : search}`;
        }
        if (target?.startsWith('/') && !target.includes('#')) {
          event.preventDefault();
          motion.navigate(target);
        }
      }}
    >
      {children}
    </Link>
  );
}
