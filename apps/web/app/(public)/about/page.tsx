import { Fragment } from 'react';
import Image from 'next/image';
import { ContactFooter } from '@/components/layout/contact-footer';
import { DynamicResumeLink } from '@/components/ui/dynamic-resume-link';
import { DevanagariName } from '@/components/about/devanagari-name';
import { TransitionLink } from '@/components/motion/transition-link';
import { TrackView } from '@/components/analytics/track-view';
import {
  cityAndCountry,
  describeJob,
  recordByYear,
  roleInSentence,
} from '@/lib/about-content';
import {
  getCertifications,
  getEducation,
  getExperience,
  getProfile,
  getSkills,
} from '@/lib/content';
import { getProjects } from '@/lib/content';
import { jsonLd, metadata as pageMetadata, siteUrl } from '@/lib/seo';
import styles from './about.module.css';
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
    `About ${profile.name} — ${profile.role.split('|')[0].trim()} & Full-Stack Developer`,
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
  const record = recordByYear(education, certifications);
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
      <main id="main" tabIndex={-1} className={`section-shell ${styles.page}`}>
        <section className={styles.opening} aria-labelledby="about-title">
          <DevanagariName
            className={styles.name}
            lettersClassName={styles.letters}
            lineClassName={styles.line}
          />
          <div className={styles.statement}>
            <h1 id="about-title">
              I’m {profile.name}, {roleInSentence(profile.role)} in{' '}
              {cityAndCountry(profile.location)}.
            </h1>
            <p>{profile.description}</p>
            {profile.resume ? (
              <div className={styles.actions}>
                <DynamicResumeLink
                  className={styles.button}
                  initialHref={profile.resume}
                  target="_blank"
                  rel="noreferrer"
                >
                  View Resume
                </DynamicResumeLink>
                <DynamicResumeLink
                  className={styles.link}
                  initialHref={profile.resume}
                  download="Ashok-Bhattarai-Resume.pdf"
                >
                  Download PDF
                </DynamicResumeLink>
              </div>
            ) : null}
          </div>
          <figure className={styles.photo}>
            <Image
              src="/assets/hero-portrait.webp"
              alt={`${profile.name} in a brown suit and glasses`}
              width={890}
              height={1010}
              sizes="(max-width: 900px) 92vw, 34vw"
              priority
            />
          </figure>
        </section>

        {projects.length > 0 ? (
          <section className={styles.built} aria-labelledby="projects-title">
            <h2 id="projects-title">
              So far I have worked on{' '}
              {projects.map((project, index) => (
                <Fragment key={project.slug}>
                  {index === 0
                    ? null
                    : index === projects.length - 1
                      ? ' and '
                      : ', '}
                  <TransitionLink
                    href={`/projects/${project.slug}`}
                    className={styles.link}
                  >
                    {project.title.split(' — ')[0]}
                  </TransitionLink>
                </Fragment>
              ))}
              .
            </h2>
          </section>
        ) : null}

        {experience.length > 0 ? (
          <section className={styles.section} aria-labelledby="work-title">
            <h2 id="work-title">Work</h2>
            <div className={styles.jobs}>
              {experience.map((job) => {
                const { place, work } = describeJob(job);
                return (
                  <article key={job.id}>
                    <div className={styles.jobHead}>
                      <h3>{job.role}</h3>
                      <p className={styles.dates}>{job.dates}</p>
                    </div>
                    <p className={styles.place}>{place}</p>
                    <ul className={styles.work}>
                      {work.map((sentence) => (
                        <li key={sentence}>{sentence}</li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}

        {skills.length > 0 ? (
          <section className={styles.section} aria-labelledby="tools-title">
            <h2 id="tools-title">What I use</h2>
            <dl className={styles.tools}>
              {skills.map((skill) => (
                <div key={skill.id}>
                  <dt>{skill.name}</dt>
                  <dd>{skill.items}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        {record.length > 0 ? (
          <section className={styles.section} aria-labelledby="record-title">
            <h2 id="record-title">Education and certificates</h2>
            <ol className={styles.years}>
              {record.map(({ year, items }) => (
                <li key={year ?? 'earlier'}>
                  <p className={styles.year}>{year ?? 'Earlier'}</p>
                  <ul className={styles.record}>
                    {items.map((item) => (
                      <li key={item.id}>
                        <h3>
                          {item.url ? (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noreferrer"
                              className={styles.link}
                            >
                              {item.title}
                            </a>
                          ) : (
                            item.title
                          )}
                        </h3>
                        {item.date ? (
                          <span className={styles.dates}>{item.date}</span>
                        ) : null}
                        <p>{item.issuer}</p>
                        {item.notes.map((note) => (
                          <p key={note}>{note}</p>
                        ))}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {profile.languages ? (
          <section className={styles.section} aria-labelledby="languages-title">
            <h2 id="languages-title">Languages I speak</h2>
            <p className={styles.spoken}>{profile.languages}</p>
          </section>
        ) : null}
      </main>
      <ContactFooter />
    </>
  );
}
