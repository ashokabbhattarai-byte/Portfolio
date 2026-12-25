import { siteUrl } from './seo';

const SUPABASE_PUBLIC_PATH_RE =
  /^https?:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\/[^/]+\/(.+)$/i;

const FILES_ORIGIN_RE =
  /^https?:\/\/(?:localhost|127\.0\.0\.1|(?:www\.)?ashokbhattarai1\.com\.np)(?::\d+)?\/files\/(.+)$/i;

/**
 * Normalizes direct Supabase bucket URLs and origin-bound /files URLs (such as
 * http://localhost:3000/files/...) to clean domain-relative /files/... proxy paths.
 */
export function toProxyMediaUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return trimmed;
  const supa = trimmed.match(SUPABASE_PUBLIC_PATH_RE);
  if (supa) {
    return `/files/${supa[1].replace(/^\/+/, '')}`;
  }
  const filesOrigin = trimmed.match(FILES_ORIGIN_RE);
  if (filesOrigin) {
    return `/files/${filesOrigin[1].replace(/^\/+/, '')}`;
  }
  return trimmed;
}

/**
 * Rewrites markdown image destinations (![alt](url)) that point to Supabase
 * storage or localhost /files URLs into domain-relative /files/... paths.
 */
export function rewriteMarkdownMediaUrls(markdown: string): string {
  return markdown.replace(
    /(!\[[^\]]*\]\()(\S+?)(\s+"[^"]*")?(\))/g,
    (_m, open: string, rawUrl: string, title = '', close: string) =>
      `${open}${toProxyMediaUrl(rawUrl)}${title}${close}`,
  );
}

/**
 * Uploads are stored at full size, so pages ask Next's image optimizer for a
 * copy that fits. It answers 400 for hosts it does not know and for SVG, so
 * only raster files on this site go through it.
 */
export function canOptimize(url: string): boolean {
  return /^\/(?!\/)[^?#]+\.(?:jpe?g|png|webp|avif)$/i.test(url);
}

/** For markup built as a string, where next/image cannot be used. The width
 *  has to be one of Next's `deviceSizes`; an image is never enlarged to it. */
export function optimizedMediaUrl(url: string, width: 1200 | 1920): string {
  if (!canOptimize(url)) return url;
  return `/_next/image?url=${encodeURIComponent(url)}&w=${width}&q=75`;
}

/** Ensures social/structured-data image URLs use the canonical public site origin. */
export function toAbsoluteSiteUrl(
  url: string,
  origin: string = siteUrl,
): string {
  const normalized = toProxyMediaUrl(url);
  if (normalized.startsWith('/')) {
    return `${origin.replace(/\/+$/, '')}${normalized}`;
  }
  return normalized;
}
