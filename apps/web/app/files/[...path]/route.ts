import { NextRequest, NextResponse } from 'next/server';

const FALLBACK_SUPABASE_URL = 'https://uiqgypimteezwovsngdo.supabase.co';
const DEPRECATED_HOSTS = new Set(['vaxrgatdyazjvtugzstk.supabase.co']);
const SAFE_SEGMENT = /^[a-zA-Z0-9._-]+$/;

function resolveSupabaseBases(): string[] {
  const bucket = (process.env.SUPABASE_BUCKET || 'portfolio-storage').trim();
  const candidates = [
    process.env.SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    FALLBACK_SUPABASE_URL,
  ];
  const bases: string[] = [];
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const parsed = new URL(raw.trim());
      if (
        parsed.protocol !== 'https:' ||
        DEPRECATED_HOSTS.has(parsed.hostname)
      ) {
        continue;
      }
      const base = `${parsed.origin}/storage/v1/object/public/${bucket}`;
      if (!bases.includes(base)) bases.push(base);
    } catch {
      /* ignore invalid URL env values */
    }
  }
  const fallback = `${FALLBACK_SUPABASE_URL}/storage/v1/object/public/${bucket}`;
  if (!bases.includes(fallback)) bases.push(fallback);
  return bases;
}

function safeObjectPath(segments: string[]): string | null {
  if (!segments.length) return null;
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || !SAFE_SEGMENT.test(seg)) {
      return null;
    }
  }
  return segments.join('/');
}

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
  method: 'GET' | 'HEAD',
) {
  const { path } = await context.params;
  const objectPath = safeObjectPath(path ?? []);
  if (!objectPath) {
    return NextResponse.json({ message: 'Invalid file path' }, { status: 400 });
  }

  const bases = resolveSupabaseBases();
  let upstream: Response | null = null;
  const forwardHeaders = new Headers();
  const range = request.headers.get('range');
  if (range) forwardHeaders.set('range', range);
  const ifNoneMatch = request.headers.get('if-none-match');
  if (ifNoneMatch) forwardHeaders.set('if-none-match', ifNoneMatch);

  for (const base of bases) {
    try {
      const target = `${base}/${objectPath.split('/').map(encodeURIComponent).join('/')}`;
      const res = await fetch(target, {
        method,
        headers: forwardHeaders,
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok || res.status === 304 || res.status === 206) {
        upstream = res;
        break;
      }
      if (res.status === 404 && !upstream) {
        upstream = res;
      }
    } catch {
      /* Try next base on transient DNS/network errors */
    }
  }

  if (!upstream) {
    return NextResponse.json(
      { message: 'Storage unavailable' },
      { status: 502 },
    );
  }
  if (upstream.status === 404) {
    return NextResponse.json({ message: 'File not found' }, { status: 404 });
  }

  const headers = new Headers();
  const isPdf = objectPath.toLowerCase().endsWith('.pdf');
  const contentType =
    upstream.headers.get('content-type') ||
    (isPdf ? 'application/pdf' : 'application/octet-stream');
  headers.set('Content-Type', contentType);

  const filename = objectPath.split('/').pop() || 'file';
  if (isPdf) {
    headers.set('Content-Disposition', `inline; filename="${filename}"`);
  }

  const contentLength = upstream.headers.get('content-length');
  if (contentLength && !upstream.headers.get('content-encoding')) {
    headers.set('Content-Length', contentLength);
  }
  const etag = upstream.headers.get('etag');
  if (etag) headers.set('ETag', etag);
  const lastModified = upstream.headers.get('last-modified');
  if (lastModified) headers.set('Last-Modified', lastModified);
  const acceptRanges = upstream.headers.get('accept-ranges');
  if (acceptRanges) headers.set('Accept-Ranges', acceptRanges);
  const contentRange = upstream.headers.get('content-range');
  if (contentRange) headers.set('Content-Range', contentRange);

  headers.set(
    'Cache-Control',
    isPdf
      ? 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400'
      : 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
  );
  if (objectPath.startsWith('profile/resume/')) {
    headers.set('X-Robots-Tag', 'noindex, noarchive');
  }
  headers.set('X-Content-Type-Options', 'nosniff');

  return new NextResponse(method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers,
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handleProxy(request, context, 'GET');
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handleProxy(request, context, 'HEAD');
}
