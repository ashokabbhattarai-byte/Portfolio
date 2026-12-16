import { ContactFooter } from '@/components/layout/contact-footer';
import { ResumeLinks } from '@/components/ui/resume-links';
import { Reveal } from '@/components/motion/reveal';
import { StatsCount } from '@/components/sections/stats-count';
import { TrackView } from '@/components/analytics/track-view';
import { AboutExperience } from '@/components/about/about-experience';
import { AboutSkills } from '@/components/about/about-skills';
import { AboutEducation } from '@/components/about/about-education';
import { PremiumPortrait } from '@/components/ui/premium-portrait';
import {
  getCertifications,
  getEducation,
  getExperience,
  getProfile,
  getSkills,
} from '@/lib/content';
import { getProjects } from '@/lib/content';
import { jsonLd, metadata as pageMetadata, siteUrl } from '@/lib/seo';
export async function generateMetadata() {
  const [profile, skills, experience] = await Promise.all([
    getProfile(),
    getSkills(),
    getExperience(),
  ]);
  const keywords = [
    'Ashok Bhattarai',
    'ashokbhattarai',
    `About ${profile.name}`,
    'Ashok Bhattarai bio',
    'Ashok Bhattarai background',
    'Ashok Bhattarai education',
    'Ashok Bhattarai experience',
    'Ashok Bhattarai Nepal',
    'Ashok Bhattarai Rumsan',
    profile.name,
    profile.role,
    `${profile.role} ${profile.location}`,
    'Software developer biography',
    'Full-stack engineer Nepal',
    ...skills
      .flatMap((s) => s.items.split(',').map((i) => i.trim()))
      .slice(0, 10),
    ...experience.map((e) => e.company),
  ];
  return pageMetadata(
    `About ${profile.name} — ${profile.role} & Full-Stack Developer`,
    `Learn about ${profile.name} (ashokbhattarai), ${profile.role} in ${profile.location}. Experience at ${experience
      .map((e) => `${e.company} (${e.role})`)
      .join(
        ', ',
      )}, background in computer science, skills, and certifications.`,
    '/about',
    keywords,
    { type: 'profile', absoluteTitle: true },
  );
}
export default async function About() {
  /* The bio sections share a cached request, independent of projects. */
  const [profile, experience, skills, education, certifications, projects] =
    await Promise.all([
      getProfile(),
      getExperience(),
      getSkills(),
      getEducation(),
      getCertifications(),
      getProjects(),
    ]);
  const firstName = profile.name.split(' ')[0];
  const country = profile.location.split(',').pop()?.trim() ?? profile.location;
  const liveCount = projects.filter((p) => p.live).length;
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    '@id': `${siteUrl}/about#aboutpage`,
    name: `About ${profile.name}`,
    headline: `About ${profile.name} — ${profile.role} in ${profile.location}`,
    url: `${siteUrl}/about`,
    description: profile.description,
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
          name: 'About',
          item: `${siteUrl}/about`,
        },
      ],
    },
    /* The résumé history lives here rather than in the layout graph so the
       dates sit on the page that actually renders them. */
    mentions: experience.map((item) => ({
      '@type': 'OrganizationRole',
      roleName: item.role,
      description: item.detail,
      memberOf: { '@type': 'Organization', name: item.company },
    })),
  };
  return (
    <>
      <TrackView path="/about" />
      {schema ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd(schema) }}
        />
      ) : null}
      <main id="main" tabIndex={-1} className="inner-page section-shell">
        <div className="page-heading">
          <p className="section-label">About</p>
          <h1>
            {profile.role},
            <br />
            <span style={{ fontStyle: 'italic', fontWeight: 400 }}>
              based in {country}.
            </span>
          </h1>
          <p className="heading-note">
            The full picture: how I work, what I have shipped, and the
            experience and education behind it.
          </p>
        </div>
        <section className="about-intro" aria-labelledby="about-intro-title">
          <div className="about-photo-wrap">
            <PremiumPortrait
              src="/assets/about-portrait.webp"
              alt={`${profile.name}, ${profile.role} based in ${profile.location}`}
              label="ASHOK BHATTARAI"
              idLabel={`ID: AB_BIO · ${country.toUpperCase()}`}
              priority
              sizes="(max-width: 700px) 100vw, 45vw"
            />
          </div>
          <Reveal>
            <div>
              <span
                className="direction-arrow"
                aria-hidden="true"
                style={{ fontSize: 50 }}
              >
                ↘
              </span>
              <h2 id="about-intro-title">
                I’m {firstName}.
                <br />
                <span style={{ color: 'var(--accent)' }}>
                  I turn scattered information into usable products.
                </span>
              </h2>
              <p>{profile.description}</p>
              {projects.length > 0 ? (
                <p>
                  Across <StatsCount value={projects.length} /> projects, with{' '}
                  <StatsCount value={liveCount} /> of them live, I have worked
                  on{' '}
                  {projects
                    .map((p) => p.title)
                    .slice(0, 2)
                    .join(' and ')}
                  , covering full-stack delivery, applied AI and blockchain
                  verification. Every one of them started from a problem someone
                  actually had.
                </p>
              ) : null}
              {skills.length > 0 ? (
                <p>
                  Day to day that means{' '}
                  {skills[0]?.items.split(',').slice(0, 3).join(', ')} on the
                  build side, and structured quality assurance on the other. A
                  feature is not finished until it holds up in production.
                </p>
              ) : null}
              <ResumeLinks />
            </div>
          </Reveal>
        </section>
        <Reveal>
          <AboutExperience experience={experience} />
        </Reveal>
        <Reveal>
          <AboutSkills skills={skills} />
        </Reveal>
        <Reveal>
          <AboutEducation
            education={education}
            certifications={certifications}
            languages={profile.languages}
          />
        </Reveal>
      </main>
      <ContactFooter />
    </>
  );
}
