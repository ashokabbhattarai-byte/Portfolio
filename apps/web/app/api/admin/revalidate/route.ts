import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { contentTags, type ContentTag } from '@portfolio/types';
import { isAdminRequest, isSameOriginMutation } from '@/lib/admin-route-auth';

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }
  const cookieHeader = request.headers.get('cookie') ?? '';
  if (!(await isAdminRequest(cookieHeader, ['ADMIN', 'EDITOR']))) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  let body: { tags?: unknown; paths?: unknown } = {};
  try {
    body = (await request.json()) as { tags?: unknown; paths?: unknown };
  } catch {
    return NextResponse.json({ message: 'Expected JSON' }, { status: 400 });
  }

  const tags = Array.isArray(body.tags)
    ? [...new Set(body.tags)].filter((tag): tag is ContentTag =>
        contentTags.includes(tag as ContentTag),
      )
    : ['blogs' as ContentTag];

  for (const tag of tags) {
    revalidateTag(tag, { expire: 0 });
  }

  const paths = Array.isArray(body.paths)
    ? body.paths.filter(
        (p): p is string => typeof p === 'string' && p.startsWith('/'),
      )
    : [];
  for (const p of paths) {
    revalidatePath(p);
  }

  return NextResponse.json({ revalidated: tags, paths });
}
