import Image from 'next/image';
import { SectionCurve } from '@/components/motion/section-curve';
import { TransitionLink } from '@/components/motion/transition-link';
import { getProfile } from '@/lib/content';
import { Magnetic } from '@/components/motion/magnetic';
import { DynamicResumeLink } from '@/components/ui/dynamic-resume-link';
import hero from '@/components/sections/hero.module.css';
import { FooterAtmosphere } from './footer-atmosphere';
function LinkedInLogo() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
    </svg>
  );
}

function GitHubLogo() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 2C6.475 2 2 6.475 2 12a9.994 9.994 0 0 0 6.838 9.488c.5.087.687-.213.687-.476 0-.237-.013-1.024-.013-1.862-2.512.463-3.162-.612-3.362-1.175-.113-.288-.6-1.175-1.025-1.413-.35-.187-.85-.65-.013-.662.788-.013 1.35.725 1.538 1.025.9 1.512 2.338 1.087 2.912.825.088-.65.35-1.087.638-1.337-2.225-.25-4.55-1.113-4.55-4.938 0-1.088.387-1.987 1.025-2.688-.1-.25-.45-1.275.1-2.65 0 0 .837-.262 2.75 1.026a9.28 9.28 0 0 1 2.5-.338c.85 0 1.7.112 2.5.337 1.912-1.3 2.75-1.024 2.75-1.024.55 1.375.2 2.4.1 2.65.637.7 1.025 1.587 1.025 2.687 0 3.838-2.337 4.688-4.562 4.938.362.312.675.912.675 1.85 0 1.337-.013 2.412-.013 2.75 0 .262.188.574.688.474A10.016 10.016 0 0 0 22 12c0-5.525-4.475-10-10-10Z" />
    </svg>
  );
}

const DEFAULT_LINKEDIN = 'https://www.linkedin.com/in/bhattaraiashok/';

export async function ContactFooter() {
  const profile = await getProfile();
  const linkedinUrl = profile.linkedin?.trim() || DEFAULT_LINKEDIN;
  return (
    <footer className="contact-footer">
      <SectionCurve />
      {/* Hero-consistent premium atmosphere — same dot-field + glow + 80px grid as hero.
          Old CircuitBackdrop removed for UI consistency; animations preserved via GSAP. */}
      <FooterAtmosphere />
      {/* Premium tech scanning line — hero rectangle echo */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 1,
          background:
            'linear-gradient(90deg, transparent 8%, var(--highlight) 50%, transparent 92%)',
          opacity: 0.55,
          pointerEvents: 'none',
          boxShadow:
            '0 0 14px color-mix(in srgb, var(--highlight) 60%, transparent)',
          zIndex: 1,
        }}
      />
      <div className="section-shell">
        <div className="contact-heading">
          <h2>
            <span>
              <span
                style={{
                  position: 'relative',
                  display: 'inline-block',
                  width: 'clamp(56px,6vw,90px)',
                  height: 'clamp(56px,6vw,90px)',
                  borderRadius: 22,
                  overflow: 'hidden',
                  border:
                    '1px solid color-mix(in srgb, var(--highlight) calc(0.25 * 100%), transparent)',
                  boxShadow:
                    '0 8px 24px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.08)',
                  background: 'var(--deep)',
                  flexShrink: 0,
                }}
                aria-hidden="true"
              >
                <Image
                  src="/assets/portrait.webp"
                  alt={`${profile.name}, ${profile.role}`}
                  width={90}
                  height={90}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    objectPosition: '50% 20%',
                    display: 'block',
                  }}
                />
                <span
                  className={hero.corner}
                  data-corner="tl"
                  style={{
                    width: 18,
                    height: 18,
                    top: 10,
                    left: 10,
                    opacity: 1,
                    transform: 'scale(1)',
                  }}
                />
                <span
                  className={hero.corner}
                  data-corner="br"
                  style={{
                    width: 18,
                    height: 18,
                    bottom: 10,
                    right: 10,
                    opacity: 1,
                    transform: 'scale(1)',
                  }}
                />
                <span
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: 22,
                    background:
                      'linear-gradient(105deg, transparent 34%, rgba(255,255,255,0.12) 48%, transparent 58%)',
                    opacity: 0.52,
                    mixBlendMode: 'screen' as const,
                    pointerEvents: 'none',
                  }}
                />
              </span>
              Let’s build
            </span>
            <br />
            something{' '}
            <span style={{ fontStyle: 'italic', fontWeight: 400 }}>
              worth keeping.
            </span>
          </h2>
          <span className="contact-arrow" aria-hidden="true">
            ↙
          </span>
        </div>
        <div className="contact-rule">
          <Magnetic>
            <TransitionLink
              href="/contact"
              className="round-button accent"
              aria-label={`Contact ${profile.name}`}
            >
              Get in touch <span aria-hidden="true">↗</span>
            </TransitionLink>
          </Magnetic>
        </div>
        <div className="contact-actions">
          <a
            className="pill"
            href={`mailto:${profile.email}`}
            aria-label={`Email ${profile.name} at ${profile.email}`}
          >
            {profile.email}
          </a>
          <DynamicResumeLink
            className="pill"
            initialHref={profile.resume}
            target="_blank"
            rel="noreferrer"
          >
            View Resume <span aria-hidden="true">↗</span>
          </DynamicResumeLink>
          <a
            className="pill"
            href={linkedinUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${profile.name} on LinkedIn`}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 9,
              }}
            >
              <LinkedInLogo />
              <span>LinkedIn</span>
            </span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>
        {/* A crawlable link to every top-level route from the bottom of every
            page — the site's only complete internal-link set, since the header
            nav is behind a drawer on small screens. */}
        <nav className="footer-nav" aria-label="Footer">
          {[
            { href: '/', label: 'Home' },
            { href: '/projects', label: 'Projects' },
            { href: '/blog', label: 'Blogs' },
            { href: '/about', label: 'About' },
            { href: '/contact', label: 'Contact' },
          ].map((item) => (
            <TransitionLink
              key={item.href}
              href={item.href}
              style={{
                minHeight: 44,
                display: 'inline-flex',
                alignItems: 'center',
                padding: '12px 18px',
              }}
            >
              {item.label}
            </TransitionLink>
          ))}
        </nav>
        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} {profile.name}
          </span>
          <span>
            {profile.role} · {profile.location} · Replies within one working day
          </span>
          <div className="footer-socials">
            <a
              href={linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${profile.name} on LinkedIn`}
            >
              <LinkedInLogo />
              <span>LinkedIn</span>
              <span aria-hidden="true">↗</span>
            </a>
            <a
              href={profile.github}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${profile.name} on GitHub`}
            >
              <GitHubLogo />
              <span>GitHub</span>
              <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
