import type { Project } from '@portfolio/types';
/* Seed source for the CMS and the fallback lib/content.ts serves when the API
   is unreachable. `id` is only a placeholder: the database mints cuids and
   matches these rows on `slug`. */
export const projects: Project[] = [
  {
    id: 'project-suchana-ai',
    slug: 'suchana-ai',
    image: '/assets/suchanaai-home.webp',
    gallery: '/assets/suchanaai-notices.webp',
    features: [
      'Unified feed indexing 1,244+ public notices from 41 official government portals.',
      'OCR pipeline using Tesseract OCR and Gemini Vision.',
      'RAG search on a Qdrant vector index served by NestJS and FastAPI to a Next.js app.',
      'English and Nepali interfaces with configurable notice alerts.',
    ],
    title: 'SuchanaAI',
    category: 'AI',
    role: 'Independent developer',
    context: 'Independent project',
    color: '#dae5dc',
    ink: '#25493e',
    symbol: 'सू',
    live: 'https://suchanaai.tech',
    summary: 'Public notices with a more intelligent starting point.',
    overview:
      'An AI-powered public notice platform for Nepal, completed and launched as an independent project.',
    challenge:
      'Government notices are scattered across different portals. SuchanaAI brings them into one searchable place for people following jobs, exams, tenders and policy updates.',
    contribution:
      'Built and launched SuchanaAI independently, taking it from development to a publicly accessible platform.',
    outcome:
      'Completed and launched at suchanaai.tech, indexing 1,244+ notices from 41 portals.',
    focus: [
      'Public notices',
      'Artificial intelligence',
      'Independent development',
    ],
    published: true,
    featured: true,
    position: 0,
  },
  {
    id: 'project-chatty',
    slug: 'chatty',
    title: 'Chatty',
    category: 'AI',
    role: 'Associate Software Engineer',
    context: 'Rumsan · In development',
    color: '#dfe6d8',
    ink: '#2f4a2b',
    symbol: '“',
    summary:
      'An AI chatbot platform that gives natural, structured and context-aware replies, supported by a knowledge base and retrieval-augmented generation (RAG).',
    overview:
      'Chatty is an AI chatbot product being developed at Rumsan. It helps organisations answer questions in natural language, using their own knowledge base to give structured, context-aware replies instead of generic responses.',
    challenge:
      'Organisations need AI assistants that answer questions accurately from their own knowledge base rather than giving generic, ungrounded responses.',
    contribution:
      'As an Associate Software Engineer at Rumsan, I worked on application development and feature implementation across Chatty—covering chat history, Cloudflare R2 file storage, billing and onboarding payments, knowledge-base admin features, workspace validation, Slack integration fixes, and dashboard optimisation.',
    outcome:
      'In development at Rumsan across core chat, knowledge-base, storage, billing, and admin workflows.',
    focus: [
      'AI Chatbot',
      'RAG',
      'Knowledge Base',
      'Cloudflare R2',
      'File Upload',
      'Billing',
      'Backend Development',
      'API Integration',
    ],
    features: [
      'Chat history features, including backend integration, filtering, pagination and export, with performance optimisation.',
      'File upload and storage using Cloudflare R2, with pre-signed URLs and S3 utilities.',
      'Billing features, including knowledge-base billing routes, plan selection and payment integration during onboarding, and invoice and billing-plan fixes.',
      'Knowledge-base admin features, including file upload and organisation plan, payment and deletion handling.',
      'Input validation for workspaces, including organisation and bot name validation and number validation.',
      'Fixes for Slack integration, including a bot-name issue and a join error.',
      'Notifications and toast messages, the Talk to Sales form, and website form and schema work.',
      'Admin dashboard optimisation, website colour theme work, and demo and testing support.',
    ],
    published: true,
    featured: true,
    position: 1,
  },
  {
    id: 'project-bids',
    slug: 'bids',
    title: 'BIDS — Blood Information Dispatch System',
    category: 'Full stack',
    role: 'Associate Software Engineer',
    context: 'Rumsan · For Hamro Life Bank',
    color: '#ebd8d8',
    ink: '#6b2323',
    symbol: 'B',
    live: 'https://bids.hamrolifebank.com/',
    summary:
      'A web platform that helps Hamro Life Bank coordinate blood requests, blood banks and donors, replacing manual coordination with a single responsive system.',
    overview:
      'BIDS (Blood Information Dispatch System) is a responsive web application built for Hamro Life Bank. It brings blood requests, blood banks and hospitals, and donor information together in one place, so requests can be recorded, tracked and matched more quickly than through manual coordination.',
    challenge:
      'Coordinating blood requests, blood banks, hospitals, and donors manually slows down tracking and matching across day-to-day coordinators, administrators, and volunteers.',
    contribution:
      'As an Associate Software Engineer at Rumsan, my main contribution to BIDS was data migration—moving a large part of the legacy system’s data from MongoDB to Cloudflare R2 object storage and supporting related backend and data work.',
    outcome:
      'In development for Hamro Life Bank at bids.hamrolifebank.com with role-based access for coordinators, administrators, and volunteers.',
    focus: [
      'Data Migration',
      'MongoDB',
      'Cloudflare R2',
      'Object Storage',
      'Backend Development',
      'Healthcare',
    ],
    features: [
      'Carried out a large part of the migration from the old BIDS system, moving data from MongoDB to Cloudflare R2 object storage for the new system.',
      'Supported backend and data work connected with bringing the old system’s information into the new platform.',
      'Role-based access designed for day-to-day blood request coordinators, administrators, and volunteers.',
    ],
    published: true,
    featured: true,
    position: 2,
  },
  {
    id: 'project-workops',
    slug: 'workops',
    title: 'WorkOps',
    category: 'Full stack',
    role: 'Full-stack development',
    context: 'Rumsan · Internal application',
    color: '#e8dacf',
    ink: '#643d29',
    symbol: 'W',
    live: 'https://workops.rumsan.net',
    summary: 'Less admin work. More focused delivery.',
    overview:
      'An internal utility management system built for Rumsan to support day-to-day office operations.',
    challenge:
      'Internal teams need software designed around everyday utility management. WorkOps addresses this practical operational need.',
    contribution:
      'Built an internal utility management system for Rumsan, applying full-stack development to an internal application.',
    outcome:
      'A dedicated system supporting internal office operations at Rumsan. Access may require an organization account.',
    focus: [
      'Office operations',
      'Utility management',
      'Full-stack development',
    ],
    features: [
      'Delivered frontend and backend features covering 5 operational areas: leave, travel, resources, logistics, and notices.',
    ],
    published: true,
    featured: true,
    position: 3,
  },
  {
    id: 'project-certfy',
    slug: 'certfy',
    title: 'CertFyi',
    category: 'Blockchain',
    role: 'Development contributor',
    context: 'Collaborative project',
    color: '#e7e5bf',
    ink: '#545821',
    symbol: '✓',
    live: 'https://certfyi-web.onrender.com/',
    summary:
      'Trust every certificate. Instantly. Verify PDF document fingerprints on the blockchain without a central authority.',
    overview:
      'CertFyi anchors PDF document fingerprints on Ethereum and EVM-compatible blockchains so anyone can verify authenticity, issuer identity, and issuance timestamp without relying on a central authority.',
    challenge:
      'Verifying PDF certificates and official documents traditionally depends on manual checks or central authorities, making tampering hard to detect quickly.',
    contribution:
      'Contributed to the development of CertFyi—supporting PDF hash verification, single and Merkle-tree bulk issuance flows, immutable timestamps, and full audit-trail visibility.',
    outcome:
      'Live at certfyi-web.onrender.com with 1,200+ documents verified, 50+ organizations onboarded, 400+ active users, and ~5s average verification time.',
    focus: [
      'Blockchain',
      'EVM',
      'PDF Verification',
      'Merkle Trees',
      'Audit Trail',
    ],
    features: [
      'Public Verification: upload a PDF to verify its hash against the blockchain in ~5s and view issuer, issuance date, and explorer proof.',
      'Single Document Issuance and Bulk Issuance with Merkle tree batching.',
      'Immutable Timestamps and Full Audit Trail without a central authority.',
      'Multi-Chain Ready across Ethereum and EVM-compatible networks.',
    ],
    published: true,
    featured: false,
    position: 4,
  },
];
