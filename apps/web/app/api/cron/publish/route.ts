import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';

const apiUrl =
  process.env.API_URL ||
  (process.env.NODE_ENV === 'development'
    ? 'http://127.0.0.1:4000'
    : 'https://api.ashokbhattarai1.com.np');

const digest = (value: string) => createHash('sha256').update(value).digest();

/* Same precedence as the API's `isCronAuthorized`, so the secret this route
   checks is the one it forwards. A header such as `x-vercel-cron` is not
   trusted: any client can send it. Vercel Cron and the GitHub Actions
   workflow both authenticate with `Authorization: Bearer <CRON_SECRET>`. */
const cronSecret = () =>
  process.env.CRON_SECRET || process.env.REVALIDATE_SECRET || '';

function isAuthorized(request: Request): boolean {
  const secret = cronSecret();
  if (!secret) return false;

  const headerSecret =
    request.headers.get('x-cron-secret') ||
    request.headers.get('x-revalidate-secret');
  const authHeader = request.headers.get('authorization');
  const bearer =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : null;

  const presented = headerSecret || bearer;
  if (!presented) return false;

  return timingSafeEqual(digest(presented), digest(secret));
}

async function handlePublishCron(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const secret = cronSecret();

  try {
    const response = await fetch(`${apiUrl}/api/blogs/cron/publish`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-revalidate-secret': secret,
      },
      signal: AbortSignal.timeout(10000),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      published?: number;
      message?: string;
    };

    if (!response.ok) {
      return Response.json(
        {
          ok: false,
          error: data.message ?? `Upstream returned ${response.status}`,
          service: 'web-cron',
          timestamp: new Date().toISOString(),
        },
        { status: response.status, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (data.published && data.published > 0) {
      revalidateTag('blogs', { expire: 0 });
    }

    return Response.json(
      {
        ok: true,
        published: data.published ?? 0,
        service: 'web-cron',
        timestamp: new Date().toISOString(),
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      },
    );
  } catch (error) {
    return Response.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        service: 'web-cron',
        timestamp: new Date().toISOString(),
      },
      { status: 502 },
    );
  }
}

export async function GET(request: Request) {
  return handlePublishCron(request);
}

export async function POST(request: Request) {
  return handlePublishCron(request);
}
