import { getProfile } from '@/lib/content';
import { cityAndCountry } from '@/lib/about-content';
import { TrackView } from '@/components/analytics/track-view';
import { EmailAddress } from '@/components/contact/email-address';
import { LocalTime } from '@/components/contact/local-time';
import { DynamicResumeLink } from '@/components/ui/dynamic-resume-link';
import { HangingWord } from '@/components/ui/hanging-word';
import hanging from '@/components/ui/hanging-word.module.css';
import { jsonLd, metadata as pageMetadata, siteUrl } from '@/lib/seo';
import styles from './contact.module.css';
export async function generateMetadata() {
  const profile = await getProfile();
  return pageMetadata(
    `Contact ${profile.name} — ${profile.role.split('|')[0].trim()} in ${profile.location}`,
    `Get in touch with ${profile.name} (ashokbhattarai), ${profile.role} based in ${profile.location}. Reach out at ${profile.email} for full-stack engineering, applied AI, or software development opportunities.`,
    '/contact',
    [
      'Ashok Bhattarai',
      'ashokbhattarai',
      `Contact ${profile.name}`,
      `Hire ${profile.name}`,
      'Ashok Bhattarai email',
      'Ashok Bhattarai contact',
      'Ashok Bhattarai Nepal',
      profile.role,
      `Software developer ${profile.location}`,
      'Software developer Nepal',
      'Full-stack Next.js developer',
      'Remote software engineer Nepal',
      profile.email,
    ],
    { absoluteTitle: true },
  );
}
export default async function Contact() {
  const profile = await getProfile();
  const city = cityAndCountry(profile.location).split(',')[0];
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'ContactPage',
    '@id': `${siteUrl}/contact#contactpage`,
    name: `Contact ${profile.name}`,
    headline: `Contact ${profile.name} — ${profile.role}`,
    url: `${siteUrl}/contact`,
    description: `Contact ${profile.name} for software engineering and AI projects.`,
    inLanguage: 'en',
    isPartOf: { '@id': `${siteUrl}/#website` },
    mainEntity: { '@id': `${siteUrl}/#person` },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: siteUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Contact',
          item: `${siteUrl}/contact`,
        },
      ],
    },
  };
  return (
    <>
      <TrackView path="/contact" />
      {schema ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd(schema) }}
        />
      ) : null}
      <main id="main" data-dark-top="" tabIndex={-1} className={styles.page}>
        <div className={`section-shell ${styles.inner}`}>
          <div className={styles.greeting}>
            <HangingWord word="namaste" className={styles.word} />
            <p className={`${styles.time} ${hanging.hung}`}>
              <LocalTime city={city} />
              <span>I reply within one working day.</span>
            </p>
          </div>
          <div className={styles.write}>
            <h1>Have something to build, or a role to fill? Write to me.</h1>
            <EmailAddress email={profile.email} name={profile.name} />
          </div>
          <dl className={styles.details}>
            <div>
              <dt>Elsewhere</dt>
              <dd>
                {profile.linkedin ? (
                  <a href={profile.linkedin} target="_blank" rel="noreferrer">
                    LinkedIn
                  </a>
                ) : null}
                <a href={profile.github} target="_blank" rel="noreferrer">
                  GitHub
                </a>
              </dd>
            </div>
            {profile.resume ? (
              <div>
                <dt>Resume</dt>
                <dd>
                  <DynamicResumeLink
                    initialHref={profile.resume}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View Resume
                  </DynamicResumeLink>
                  <DynamicResumeLink
                    initialHref={profile.resume}
                    download="Ashok-Bhattarai-Resume.pdf"
                  >
                    Download PDF
                  </DynamicResumeLink>
                </dd>
              </div>
            ) : null}
            <div>
              <dt>Based in</dt>
              <dd>
                <span>{profile.location}</span>
              </dd>
            </div>
          </dl>
        </div>
      </main>
    </>
  );
}
