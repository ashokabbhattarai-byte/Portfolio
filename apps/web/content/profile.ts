import type {
  Certification,
  Education,
  Experience,
  Profile,
  Skill,
} from '@portfolio/types';
/* The committed copy of the CMS content. It is both the seed source for the
   database and the fallback lib/content.ts serves when the API is unreachable,
   so it is typed against the wire contract rather than a local shape. */
export const profile: Profile = {
  name: 'Ashok Bhattarai',
  role: 'Associate Software Engineer',
  location: 'Lalitpur, Nepal',
  email: 'ashok.ab.bhattaraii@gmail.com',
  github: 'https://github.com/ashokabbhattaraii',
  linkedin: 'https://www.linkedin.com/in/bhattaraiashok/',
  resume: '/assets/ashok-bhattarai-resume.pdf',
  description:
    'Building SuchanaAI, Nepal’s searchable government notices, so a Lok Sewa ad does not need five tabs. I ship full-stack and AI products that stay fast because QA is part of the build, not an afterthought.',
  languages: 'Nepali (Native), English, Hindi',
};
export const experience: Experience[] = [
  {
    id: 'experience-rumsan-associate',
    role: 'Associate Software Engineer',
    company: 'Rumsan Associates Pvt. Ltd.',
    dates: 'Jan 2026 to Dec 2026',
    detail:
      'Contributing to software engineering, internal applications, and AI projects.',
    position: 0,
  },
  {
    id: 'experience-rumsan-intern',
    role: 'Full Stack Intern',
    company: 'Rumsan Associates Pvt. Ltd.',
    dates: 'Oct 2025 to Jan 2026',
    detail:
      'Hands-on full-stack application development within the engineering team.',
    position: 1,
  },
];
export const skills: Skill[] = [
  {
    id: 'skill-web',
    name: 'Frontend & Languages',
    items:
      'TypeScript, JavaScript, Python, SQL, React, Next.js, Tailwind CSS, next-intl, HTML, CSS, Responsive Web Design',
    position: 0,
  },
  {
    id: 'skill-programming',
    name: 'Backend & Databases',
    items:
      'Node.js, NestJS, FastAPI, REST APIs, Prisma, Drizzle ORM, PostgreSQL, MySQL, Supabase, Qdrant, Pinecone, Cloudflare R2',
    position: 1,
  },
  {
    id: 'skill-quality',
    name: 'Blockchain & Testing',
    items:
      'Solidity, ethers.js, IPFS, CryptoJS, Playwright, API Testing, Regression Testing, Manual Testing, Test Planning',
    position: 2,
  },
  {
    id: 'skill-focus',
    name: 'Practices & Tools',
    items:
      'Agile, Code Review, Internationalization (i18n), Git, GitHub, Docker, Postman, Vercel, Jira, Figma, VS Code',
    position: 3,
  },
];
export const education: Education[] = [
  {
    id: 'education-lbef',
    school: 'Lord Buddha Education Foundation (LBEF)',
    award: 'Bachelor of Computer Science',
    dates: '2022 – 2026',
    notes: ['Lalitpur, Nepal · Affiliated to Asia Pacific University (APU)'],
    position: 0,
  },
  {
    id: 'education-ccrc',
    school: 'Capital College and Research Center',
    award: 'Higher Secondary Education (+2)',
    /* No date is published for this one; the GPA is the only extra detail. */
    dates: '',
    notes: ['GPA 3.6'],
    position: 1,
  },
];
export const certifications: Certification[] = [
  {
    id: 'certification-navt-prompt-eng',
    title: 'Mastering AI with Effective Prompt Engineering',
    issuer: 'National Academy of Vocational Training, Government of Nepal',
    date: 'Nov 2026',
    url: null,
    position: 0,
  },
  {
    id: 'certification-esatya-blockchain',
    title: 'Blockchain Bootcamp 2026 (X Cohort)',
    issuer: 'eSatya, an initiative by Rumsan',
    date: 'Aug 2026',
    url: null,
    position: 1,
  },
  {
    id: 'certification-udemy-testing',
    title: 'Introduction to Software Structures Testing',
    issuer: 'Udemy',
    date: 'Mar 2024',
    url: null,
    position: 2,
  },
  {
    id: 'certification-fcc-responsive',
    title: 'Responsive Web Design',
    issuer: 'freeCodeCamp',
    date: 'Feb 2024',
    url: null,
    position: 3,
  },
];
