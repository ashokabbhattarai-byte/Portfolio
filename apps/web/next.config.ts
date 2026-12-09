import type { NextConfig } from 'next';
const apiUrl =
  process.env.API_URL ||
  (process.env.NODE_ENV === 'development'
    ? 'http://127.0.0.1:4000'
    : 'https://api.ashokbhattarai1.com.np');
const supabaseUrl = (
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  'https://uiqgypimteezwovsngdo.supabase.co'
).replace(/\/+$/, '');
const supabaseBucket = process.env.SUPABASE_BUCKET || 'portfolio-storage';
const supabaseStorageBase = `${supabaseUrl}/storage/v1/object/public/${supabaseBucket}`;
const nextConfig: NextConfig = {
  /* Both dev overlays default to the bottom-left corner, so Next's route badge
     landed on top of the React Query devtools button — the stack read as one
     widget permanently saying "Rendering…", which looks like a hung page. They
     get a corner each. Dev only; neither ships to production. */
  devIndicators: { position: 'bottom-right' },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'ashokbhattarai1.com.np' },
      { protocol: 'https', hostname: 'www.ashokbhattarai1.com.np' },
    ],
    formats: ['image/avif', 'image/webp'],
  },
  /* The browser only ever talks to its own origin. Everything under /api that
      Next does not handle itself is proxied to Nest, so the admin's auth
      cookies stay first-party and no CORS preflight is involved. `afterFiles`
      means Next's own route handlers (/api/revalidate) still win. */
  async redirects() {
    return [
      { source: '/work', destination: '/projects', permanent: true },
      {
        source: '/work/:path*',
        destination: '/projects/:path*',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [
        { source: '/api/:path*', destination: `${apiUrl}/api/:path*` },
        {
          source: '/files/:path*',
          destination: `${supabaseStorageBase}/:path*`,
        },
      ],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: '/assets/ashok-bhattarai-resume.pdf',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, noarchive' },
          { key: 'Content-Type', value: 'application/pdf' },
        ],
      },
      {
        source: '/files/profile/resume/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, noarchive' },
          { key: 'Content-Type', value: 'application/pdf' },
        ],
      },
      /* The CMS is never a search result and never framed. */
      {
        source: '/admin-252755/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};
export default nextConfig;
