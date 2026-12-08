import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';

const MAX_BYTES = 8 * 1024 * 1024;
const RESUME_PATH = '/assets/ashok-bhattarai-resume.pdf';

const API_ORIGIN = (
  process.env.API_URL ||
  (process.env.NODE_ENV === 'development'
    ? 'http://127.0.0.1:4000'
    : 'https://api.ashokbhattarai1.com.np')
).replace(/\/+$/, '');

async function isAdminRequest(cookieHeader: string): Promise<boolean> {
  if (!cookieHeader) return false;
  try {
    const res = await fetch(`${API_ORIGIN}/api/auth/me`, {
      headers: { cookie: cookieHeader },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    const user = (await res.json()) as { role?: string };
    return user.role === 'ADMIN';
  } catch {
    return false;
  }
}

function isSameOriginMutation(request: Request): boolean {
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

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }
  const cookieHeader = request.headers.get('cookie') ?? '';
  if (!(await isAdminRequest(cookieHeader))) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { message: 'Expected multipart/form-data' },
      { status: 400 },
    );
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json(
      { message: 'No PDF file provided' },
      { status: 400 },
    );
  }

  if (file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { message: 'PDF must be between 1 byte and 8 MiB' },
      { status: 400 },
    );
  }

  const isPdfType =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfType) {
    return NextResponse.json(
      { message: 'Only PDF files are allowed' },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
    return NextResponse.json(
      { message: 'Invalid PDF file header' },
      { status: 400 },
    );
  }

  const targetPath = path.join(
    process.cwd(),
    'public',
    'assets',
    'ashok-bhattarai-resume.pdf',
  );

  try {
    await mkdir(path.dirname(targetPath), { recursive: true });
    await writeFile(targetPath, buffer);
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'EROFS' || code === 'EACCES' || code === 'EPERM') {
      return NextResponse.json({ fallbackToStorage: true });
    }
    return NextResponse.json(
      {
        message:
          error instanceof Error
            ? `Failed to write ${RESUME_PATH}: ${error.message}`
            : `Failed to write ${RESUME_PATH}`,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    url: `${RESUME_PATH}?v=${Date.now()}`,
    path: RESUME_PATH,
  });
}
