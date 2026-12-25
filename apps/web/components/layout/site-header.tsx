'use client';
import { useContext, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import gsap from 'gsap';
import { TransitionLink } from '@/components/motion/transition-link';
import { Magnetic } from '@/components/motion/magnetic';
import { DynamicResumeLink } from '@/components/ui/dynamic-resume-link';
import { travels } from '@/components/motion/flow';
import { MotionContext } from '@/components/motion/motion-provider';
const links = [
  ['/', 'Home'],
  ['/projects', 'Projects'],
  ['/blog', 'Blogs'],
  ['/about', 'About'],
  ['/contact', 'Contact'],
];
/* Pages that open on navy, where the header needs light text. Each also marks
   its <main> with data-dark-top; see globals.css. */
const darkPages = ['/', '/contact'];
/* Client component: profile comes down as props from the
   (public) layout rather than from a server fetch. */
export function SiteHeader({
  github,
  resume,
  name,
}: {
  github: string;
  resume: string;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeTween = useRef<gsap.core.Tween | null>(null);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 22);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      closeTween.current?.kill();
    };
  }, []);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const currentPath = usePathname();
  /* When Vercel regenerates the cached home page, the server reports its path
     as "/index". React does not repair a className that differs on hydration,
     so without this the header keeps dark text on the dark hero until scroll. */
  const pathname = currentPath === '/index' ? '/' : currentPath;
  const { lock } = useContext(MotionContext);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open) {
      if (!node.open) node.showModal();
      lock(true, 'menu');
      const full = travels();
      const context = gsap.context(() => {
        /* Calm mode opens in place: the panel appears rather than slides. */
        gsap.fromTo(
          node,
          { xPercent: full ? 100 : 0, opacity: full ? 1 : 0 },
          {
            xPercent: 0,
            opacity: 1,
            duration: full ? 0.34 : 0.18,
            ease: full ? 'rise' : 'none',
            force3D: true,
            clearProps: 'transform',
          },
        );
        gsap.fromTo(
          '.drawer-link',
          { y: full ? 16 : 0, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            stagger: full ? 0.032 : 0.018,
            duration: full ? 0.28 : 0.16,
            delay: full ? 0.05 : 0,
            ease: full ? 'rise' : 'none',
            force3D: true,
            clearProps: 'transform',
          },
        );
      }, node);
      return () => {
        context.revert();
        if (node.open) node.close();
        lock(false, 'menu');
      };
    }
    if (node.open) node.close();
    lock(false, 'menu');
  }, [open, lock]);
  const close = (immediate = false) => {
    const finish = () => {
      setOpen(false);
      trigger.current?.focus();
    };
    closeTween.current?.kill();
    if (immediate) {
      finish();
      return;
    }
    const full = travels();
    closeTween.current = gsap.to(dialog.current, {
      xPercent: full ? 105 : 0,
      opacity: full ? 1 : 0,
      duration: full ? 0.24 : 0.01,
      ease: full ? 'rise' : 'none',
      force3D: true,
      onComplete: finish,
    });
  };
  return (
    <>
      <header
        className={`site-header ${darkPages.includes(pathname) ? 'on-hero' : ''} ${scrolled ? 'is-scrolled' : ''}`}
      >
        <TransitionLink
          href="/"
          className="wordmark"
          aria-label={`${name}, home`}
        >
          <span className="mark">
            <Image
              src="/favicon-96x96.png"
              alt={`${name} portrait`}
              width={36}
              height={36}
              priority
              className="mark-avatar"
            />
          </span>
          <span>{name}</span>
        </TransitionLink>
        <nav className="desktop-nav" aria-label="Main navigation">
          {links.slice(1).map(([href, title]) => (
            <Magnetic key={href}>
              <TransitionLink
                href={href}
                aria-current={pathname === href ? 'page' : undefined}
              >
                {title}
              </TransitionLink>
            </Magnetic>
          ))}
        </nav>
      </header>
      <div className={`menu-dock ${scrolled ? 'is-scrolled' : ''}`}>
        <Magnetic>
          <button
            ref={trigger}
            className="menu-trigger"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            aria-expanded={open}
            aria-controls="navigation-drawer"
          >
            <span />
            <span />
          </button>
        </Magnetic>
      </div>
      <dialog
        id="navigation-drawer"
        ref={dialog}
        className="navigation-drawer"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
          ) {
            close();
          }
        }}
        aria-label="Navigation"
      >
        <button
          className="drawer-close"
          onClick={() => close()}
          aria-label="Close navigation"
        >
          ✕
        </button>
        <p className="utility">Navigation</p>
        <nav aria-label="Expanded navigation">
          {links.map(([href, title]) => (
            <TransitionLink
              key={href}
              className="drawer-link"
              href={href}
              onClick={() => close(true)}
              aria-current={pathname === href ? 'page' : undefined}
            >
              {title}
              <span aria-hidden="true">↗</span>
            </TransitionLink>
          ))}
        </nav>
        <div className="drawer-bottom">
          <a href={github} target="_blank" rel="noreferrer">
            GitHub <span aria-hidden="true">↗</span>
          </a>
          <DynamicResumeLink
            initialHref={resume}
            target="_blank"
            rel="noreferrer"
          >
            View Resume <span aria-hidden="true">↗</span>
          </DynamicResumeLink>
          <p>Full-stack engineering and applied AI, from Nepal.</p>
        </div>
      </dialog>
    </>
  );
}
