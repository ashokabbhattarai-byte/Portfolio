const API_ORIGIN = (
  process.env.API_URL ||
  (process.env.NODE_ENV === 'development'
    ? 'http://127.0.0.1:4000'
    : 'https://api.ashokbhattarai1.com.np')
).replace(/\/+$/, '');

export function isSameOriginMutation(request: Request): boolean {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin') {
    return false;
  }
  const origin = request.headers.get('origin');
  const host =
    request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !host) return !origin;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function isAdminRequest(
  cookieHeader: string,
  allowedRoles: readonly string[] = ['ADMIN'],
): Promise<boolean> {
  if (!cookieHeader) return false;
  try {
    const res = await fetch(`${API_ORIGIN}/api/auth/me`, {
      headers: { cookie: cookieHeader },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    const user = (await res.json()) as { role?: string };
    return Boolean(user.role && allowedRoles.includes(user.role));
  } catch {
    return false;
  }
}
