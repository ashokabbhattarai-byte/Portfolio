'use client';
import {
  createContext,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Image from 'next/image';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin';
import Lenis from 'lenis';
import { travels, watchFlow } from './flow';
gsap.registerPlugin(ScrollTrigger, MorphSVGPlugin);
export const MotionContext = createContext<{
  isProvided: boolean;
  navigate: (href: string) => void;
  lock: (locked: boolean, reason?: string) => void;
  scrollToSection: (target: HTMLElement) => void;
}>({
  isProvided: false,
  navigate: () => {},
  lock: () => {},
  scrollToSection: () => {},
});
/* Three states of one flexible sheet. MorphSVG interpolates between them even
   though the commands differ, so the edge stays organic instead of hinged. */
const covered = 'M0,0 H100 V100 H0 Z';
const lifting = 'M0,0 H100 V58 C78,104 22,104 0,58 Z';
const arriving = 'M0,42 C22,-4 78,-4 100,42 V100 H0 Z';
const greetings = ['Hello', 'नमस्ते'];
const cadence = 300;
const introBudget = 850;
const minimumHold = 480;
const calmHold = 450;
/* Components that animate on reveal read this to know whether the curtain is
   still up, so their entrance is never spent behind it. */
const stage = (value: 'intro' | 'ready') => {
  document.documentElement.dataset.motion = value;
};
const routes: Record<string, string> = {
  '/': 'Home',
  '/projects': 'Projects',
  '/blog': 'Blog',
  '/about': 'About',
  '/contact': 'Contact',
};
/* `titles` maps /projects/<slug> to a project title for the transition caption. It
    arrives as a prop because this is a client component; a server parent reads
    it from the CMS. */
export function MotionProvider({
  children,
  titles = {},
}: {
  children: ReactNode;
  titles?: Record<string, string>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const overlay = useRef<HTMLDivElement>(null);
  const front = useRef<SVGPathElement>(null);
  const trail = useRef<HTMLDivElement>(null);
  const trailShape = useRef<SVGPathElement>(null);
  const curtainBody = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLSpanElement>(null);
  const lenis = useRef<Lenis | null>(null);
  const busy = useRef(false);
  const historyNavigation = useRef(false);
  const pending = useRef<string | null>(null);
  const coverDone = useRef(true);
  const routeArrived = useRef(false);
  const pathnameRef = useRef(pathname);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  const introTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const locks = useRef(new Set<string>());
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  const clearIntroTimers = useCallback(() => {
    introTimers.current.forEach(clearTimeout);
    introTimers.current = [];
  }, []);
  /* Read through a ref so the caption lookup keeps a stable identity and the
     effects below never re-subscribe over a data change. */
  const labels = useRef(titles);
  useEffect(() => {
    labels.current = titles;
  }, [titles]);
  const destination = useCallback(
    (href: string) => labels.current[href] ?? routes[href] ?? 'Explore',
    [],
  );
  const lock = useCallback((requested: boolean, reason = 'transition') => {
    if (requested) locks.current.add(reason);
    else locks.current.delete(reason);
    const locked = locks.current.size > 0;
    document.documentElement.classList.toggle('scroll-locked', locked);
    if (locked) lenis.current?.stop();
    else lenis.current?.start();
  }, []);
  const scrollToSection = useCallback((target: HTMLElement) => {
    const offset = parseFloat(getComputedStyle(target).scrollMarginTop) || 110;
    const top = Math.max(
      0,
      window.scrollY + target.getBoundingClientRect().top - offset,
    );
    if (lenis.current) {
      lenis.current.scrollTo(top, { duration: 1.05, immediate: !travels() });
    } else {
      window.scrollTo({ top, behavior: travels() ? 'smooth' : 'instant' });
    }
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }, []);
  /* GSAP owns the caption text after mount, so React never overwrites a
     scramble mid-flight. The server still renders the opening greeting. */
  const say = useCallback((text: string) => {
    const node = caption.current;
    if (!node) return;
    node.textContent = `• ${text}`;
    if (!travels()) return;
    gsap.fromTo(
      node,
      { yPercent: 28, opacity: 0 },
      {
        yPercent: 0,
        opacity: 1,
        duration: 0.22,
        ease: 'rise',
        overwrite: true,
      },
    );
  }, []);
  const entrance = useCallback(() => {
    window.dispatchEvent(new Event('portfolio:ready'));
    ScrollTrigger.refresh();
  }, []);
  const reveal = useCallback(() => {
    clearIntroTimers();
    timeline.current?.kill();
    coverDone.current = true;
    routeArrived.current = false;
    stage('ready');
    window.dispatchEvent(new Event('portfolio:reveal'));
    const settle = gsap.timeline({
      onComplete: () => {
        gsap.set([overlay.current, trail.current], { visibility: 'hidden' });
        busy.current = false;
        lock(false);
        entrance();
      },
    });
    timeline.current = settle;
    if (!travels()) {
      settle.to([overlay.current, trail.current], {
        opacity: 0,
        duration: 0.2,
        ease: 'none',
      });
      return;
    }
    /* The sheet slackens into a deep curve as it goes, and the accent panel
       trails a beat behind so the curve reads as thickness, not as a cutout. */
    settle
      .to(
        [front.current, trailShape.current],
        { morphSVG: lifting, duration: 0.38, ease: 'curtain' },
        0,
      )
      .to(
        overlay.current,
        { yPercent: -118, duration: 0.52, ease: 'curtain' },
        0,
      )
      .to(
        trail.current,
        { yPercent: -118, duration: 0.52, ease: 'curtain' },
        0.025,
      )
      .to(
        curtainBody.current,
        { yPercent: -40, opacity: 0, duration: 0.24, ease: 'glide' },
        0,
      );
  }, [clearIntroTimers, entrance, lock]);
  useEffect(() => {
    let smooth: Lenis | null = null;
    const tick = (time: number) => smooth?.raf(time * 1000);
    const build = () => {
      smooth?.destroy();
      gsap.ticker.remove(tick);
      smooth = null;
      lenis.current = null;
      if (!travels()) return;
      smooth = new Lenis({ duration: 0.85, lerp: 0.12, anchors: true });
      if (locks.current.size > 0) smooth.stop();
      lenis.current = smooth;
      smooth.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    };
    build();
    const stop = watchFlow(build);
    return () => {
      stop();
      gsap.ticker.remove(tick);
      smooth?.destroy();
      lenis.current = null;
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.add('motion-ready');
    busy.current = true;
    stage('intro');
    lock(true);
    gsap.set([overlay.current, trail.current], {
      visibility: 'visible',
      yPercent: 0,
      opacity: 1,
    });
    gsap.set([front.current, trailShape.current], { morphSVG: covered });
    const remaining = Math.max(minimumHold, introBudget - performance.now());
    clearIntroTimers();
    if (!travels()) {
      introTimers.current = [setTimeout(reveal, Math.min(remaining, calmHold))];
      return () => {
        clearIntroTimers();
        timeline.current?.kill();
        lock(false);
      };
    }
    const words = greetings.slice(
      0,
      Math.max(2, Math.min(greetings.length, Math.ceil(remaining / cadence))),
    );
    const timers = words.map((word, i) =>
      setTimeout(() => say(word), i * cadence),
    );
    timers.push(setTimeout(reveal, words.length * cadence));
    introTimers.current = timers;
    return () => {
      clearIntroTimers();
      timeline.current?.kill();
      lock(false);
    };
  }, [clearIntroTimers, entrance, lock, reveal, say]);
  const finishNavigation = useCallback(() => {
    if (!coverDone.current || !routeArrived.current) return;
    pending.current = null;
    if (watchdog.current) clearTimeout(watchdog.current);
    if (!historyNavigation.current) {
      window.scrollTo(0, 0);
      lenis.current?.scrollTo(0, { immediate: true, force: true });
    }
    historyNavigation.current = false;
    reveal();
    document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true });
  }, [reveal]);
  useEffect(() => {
    const id = setTimeout(() => {
      if (pending.current === pathname) {
        routeArrived.current = true;
        finishNavigation();
      } else if (!busy.current) entrance();
    }, 50);
    return () => clearTimeout(id);
  }, [pathname, finishNavigation, entrance]);
  useEffect(
    () => () => {
      if (watchdog.current) clearTimeout(watchdog.current);
    },
    [],
  );
  useEffect(() => {
    const onHistory = () => {
      // Fragment-only navigation stays within the article, without a curtain.
      if (window.location.pathname === pathnameRef.current) return;
      clearIntroTimers();
      timeline.current?.kill();
      if (watchdog.current) clearTimeout(watchdog.current);
      const target = window.location.pathname;
      pending.current = target;
      coverDone.current = true;
      routeArrived.current = false;
      historyNavigation.current = true;
      busy.current = true;
      stage('intro');
      lock(true);
      say(destination(target));
      gsap.set([front.current, trailShape.current], { morphSVG: covered });
      gsap.set([overlay.current, trail.current], {
        visibility: 'visible',
        yPercent: 0,
        opacity: 1,
      });
      gsap.set(curtainBody.current, { yPercent: 0, opacity: 1 });
      watchdog.current = setTimeout(() => {
        pending.current = null;
        reveal();
      }, 3000);
    };
    window.addEventListener('popstate', onHistory);
    return () => window.removeEventListener('popstate', onHistory);
  }, [clearIntroTimers, destination, lock, reveal, say]);
  const navigate = useCallback(
    (href: string) => {
      let targetPath = href;
      try {
        targetPath = new URL(href, window.location.origin).pathname;
      } catch {}
      if (busy.current || href === pathnameRef.current) return;
      clearIntroTimers();
      busy.current = true;
      pending.current = targetPath;
      coverDone.current = false;
      routeArrived.current = targetPath === pathnameRef.current;
      stage('intro');
      lock(true);
      timeline.current?.kill();
      const cover = gsap.timeline({
        onComplete: () => {
          coverDone.current = true;
          finishNavigation();
        },
      });
      timeline.current = cover;
      const triggerRoute = () => {
        router.push(href, { scroll: false });
        watchdog.current = setTimeout(() => {
          pending.current = null;
          reveal();
        }, 4000);
      };
      if (!travels()) {
        gsap.set([front.current, trailShape.current], { morphSVG: covered });
        gsap.set([overlay.current, trail.current], {
          visibility: 'visible',
          yPercent: 0,
          opacity: 0,
        });
        say(destination(targetPath));
        cover
          .to([overlay.current, trail.current], {
            opacity: 1,
            duration: 0.18,
            ease: 'none',
          })
          .add(triggerRoute, 0.08);
        return;
      }
      /* Rising from below, the accent panel leads and its convex edge flattens
         as it lands — the mirror of the lift, so the pair reads as one gesture. */
      gsap.set([front.current, trailShape.current], { morphSVG: arriving });
      gsap.set([overlay.current, trail.current], {
        visibility: 'visible',
        yPercent: 118,
        opacity: 1,
      });
      gsap.set(curtainBody.current, { yPercent: 0, opacity: 0 });
      cover
        .to(trail.current, { yPercent: 0, duration: 0.36, ease: 'curtain' }, 0)
        .to(
          overlay.current,
          { yPercent: 0, duration: 0.36, ease: 'curtain' },
          0.025,
        )
        .to(
          [front.current, trailShape.current],
          { morphSVG: covered, duration: 0.36, ease: 'curtain' },
          0.025,
        )
        .add(triggerRoute, 0.14)
        .add(() => say(destination(targetPath)), 0.16)
        .to(
          curtainBody.current,
          { opacity: 1, duration: 0.18, ease: 'none' },
          0.16,
        );
    },
    [
      clearIntroTimers,
      destination,
      finishNavigation,
      lock,
      reveal,
      router,
      say,
    ],
  );
  return (
    <MotionContext.Provider
      value={{ isProvided: true, navigate, lock, scrollToSection }}
    >
      {children}
      <div
        ref={trail}
        className="transition-curtain curtain-trail"
        aria-hidden="true"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path ref={trailShape} d={covered} />
        </svg>
      </div>
      <div ref={overlay} className="transition-curtain" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path ref={front} d={covered} />
        </svg>
        <div ref={curtainBody} className="curtain-body">
          <div className="curtain-loader">
            <div className="curtain-loader-ring" aria-hidden="true" />
            <div className="curtain-loader-avatar">
              <Image
                src="/favicon-96x96.png"
                alt="Ashok Bhattarai"
                width={56}
                height={56}
                priority
                className="curtain-loader-img"
              />
            </div>
          </div>
          <span
            ref={caption}
            className="curtain-caption"
            suppressHydrationWarning
          >
            • Hello
          </span>
        </div>
      </div>
    </MotionContext.Provider>
  );
}
