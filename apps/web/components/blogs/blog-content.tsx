'use client';

import { useContext, useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { extractHeadings, slugify } from '@/lib/blog-utils';
import { optimizedMediaUrl } from '@/lib/media-url';
import { MotionContext } from '@/components/motion/motion-provider';

gsap.registerPlugin(ScrollTrigger);

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* Markdown image syntax, with two optional extras:
     ![Alt text|small](https://… "Caption shown under the image")
   The `|hint` suffix on the alt picks a display size (small, medium, wide);
   without it the image keeps its own proportions inside the reading column
   and is never upscaled past its natural width. A quoted title becomes the
   caption; otherwise the alt text is used. */
const IMAGE_LINE = /^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)$/;
const IMAGE_INLINE = /!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)/g;
const SIZE_HINTS = new Set(['small', 'medium', 'wide']);

function isSafeImageUrl(url: string): boolean {
  return /^(https?:\/\/|\/(?!\/))/.test(url);
}

function splitAlt(raw: string): { alt: string; size: string | null } {
  const m = raw.match(/^(.*?)\s*\|\s*([a-z]+)\s*$/i);
  if (m && SIZE_HINTS.has(m[2].toLowerCase())) {
    return { alt: m[1].trim(), size: m[2].toLowerCase() };
  }
  return { alt: raw.trim(), size: null };
}

/* `inline` renders with spans so the figure stays valid inside a <p>. */
function figureHtml(
  rawAlt: string,
  url: string,
  title: string | undefined,
  fallback: string,
  inline = false,
): string {
  const { alt, size } = splitAlt(rawAlt);
  const cleanAlt = escapeHtml(alt || fallback);
  const caption = (title ?? alt).trim();
  const wrap = inline ? 'span' : 'figure';
  const cap = inline ? 'span' : 'figcaption';
  /* One size rather than a srcset: with width descriptors the browser would
     treat `sizes` as the natural width and shrink small images. */
  const src = escapeHtml(optimizedMediaUrl(url, 1200));
  const large = escapeHtml(optimizedMediaUrl(url, 1920));
  const img = `<img src="${src}" data-large="${large}" alt="${cleanAlt}" loading="lazy" decoding="async" width="1200" height="800" />`;
  return (
    `<${wrap} class="blog-figure${inline ? ' blog-inline-figure' : ''}"${size ? ` data-size="${size}"` : ''}>` +
    `<button type="button" class="blog-figure-zoom" aria-label="Enlarge image: ${cleanAlt}">${img}</button>` +
    (caption
      ? `<${cap} class="blog-caption">${escapeHtml(caption)}</${cap}>`
      : '') +
    `</${wrap}>`
  );
}

function inlineMd(
  text: string,
  imgFallback = 'Article image',
  skip: ReadonlySet<string> = new Set(),
): string {
  // 1. extract code spans
  const codes: string[] = [];
  text = text.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codes.length;
    codes.push(`<code>${escapeHtml(code)}</code>`);
    return `__CODE_${idx}__`;
  });

  // 2. extract images ![alt](url)
  const images: string[] = [];
  text = text.replace(
    IMAGE_INLINE,
    (_, alt: string, url: string, title: string | undefined) => {
      const idx = images.length;
      const cleanUrl = url.trim();
      if (skip.has(cleanUrl)) {
        images.push('');
        return `__IMG_${idx}__`;
      }
      images.push(
        isSafeImageUrl(cleanUrl)
          ? figureHtml(alt, cleanUrl, title, imgFallback, true)
          : escapeHtml(splitAlt(alt).alt),
      );
      return `__IMG_${idx}__`;
    },
  );

  // 3. extract links [label](url)
  const links: string[] = [];
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
    const idx = links.length;
    const cleanUrl = url.trim();
    const cleanLabel = escapeHtml(label);
    const safeAttrUrl = escapeHtml(cleanUrl);
    if (/^(https?:\/\/|mailto:)/i.test(cleanUrl)) {
      links.push(
        `<a href="${safeAttrUrl}" target="_blank" rel="noopener noreferrer">${cleanLabel}</a>`,
      );
    } else if (/^(#|\/(?!\/))/.test(cleanUrl)) {
      links.push(`<a href="${safeAttrUrl}">${cleanLabel}</a>`);
    } else {
      links.push(cleanLabel);
    }
    return `__LINK_${idx}__`;
  });

  // 4. escape remaining text
  text = escapeHtml(text);

  // 5. bold & italic
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
  text = text.replace(/(?<!_)_\b([^_\n]+)_\b(?!_)/g, '<em>$1</em>');

  // 6. restore tokens
  text = text.replace(/__LINK_(\d+)__/g, (_, i) => links[Number(i)]);
  text = text.replace(/__IMG_(\d+)__/g, (_, i) => images[Number(i)]);
  text = text.replace(/__CODE_(\d+)__/g, (_, i) => codes[Number(i)]);

  return text;
}

function mdToHtml(
  md: string,
  imgFallback = 'Article image',
  skip: ReadonlySet<string> = new Set(),
): string {
  const headings = extractHeadings(md);
  let headingIndex = 0;
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  let html = '';
  let inList: 'ul' | 'ol' | null = null;
  let inCode = false;
  let codeLang = '';
  let para: string[] = [];

  const flushPara = () => {
    if (para.length) {
      const pText = para.join(' ').trim();
      if (pText) {
        const rendered = inlineMd(pText, imgFallback, skip).trim();
        if (rendered) html += `<p>${rendered}</p>`;
      }
      para = [];
    }
  };

  const pushListItem = (content: string) => {
    html += `<li>${inlineMd(content, imgFallback, skip)}</li>`;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // code block ```
    if (line.trim().startsWith('```')) {
      if (!inCode) {
        flushPara();
        if (inList) {
          html += `</${inList}>`;
          inList = null;
        }
        inCode = true;
        codeLang = line.trim().slice(3).trim();
        html += `<pre><code${codeLang ? ` class="language-${escapeHtml(codeLang)}"` : ''}>`;
      } else {
        html += `</code></pre>`;
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      html += `${escapeHtml(line)}\n`;
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      if (inList) {
        html += `</${inList}>`;
        inList = null;
      }
      continue;
    }

    /* Standalone image lines. Images on adjacent lines (no blank line
       between them) are grouped into a gallery grid; an image that repeats
       the cover is skipped so the hero picture is not shown twice. */
    if (IMAGE_LINE.test(trimmed)) {
      flushPara();
      if (inList) {
        html += `</${inList}>`;
        inList = null;
      }
      const group: string[] = [];
      let j = i;
      while (j < lines.length && IMAGE_LINE.test(lines[j].trim())) {
        const m = lines[j].trim().match(IMAGE_LINE)!;
        const url = m[2].trim();
        if (isSafeImageUrl(url) && !skip.has(url)) {
          group.push(figureHtml(m[1], url, m[3], imgFallback));
        }
        j++;
      }
      i = j - 1;
      if (group.length === 1) html += group[0];
      else if (group.length > 1) {
        html += `<div class="blog-gallery" data-count="${Math.min(group.length, 3)}">${group.join('')}</div>`;
      }
      continue;
    }

    // headings # ## ### ####
    const hm = line.match(/^(#{1,4})\s+(.+)$/);
    if (hm) {
      flushPara();
      if (inList) {
        html += `</${inList}>`;
        inList = null;
      }
      const level = hm[1].length;
      const text = hm[2].trim();
      // Skip top-level H1 from markdown as the page hero already renders the title
      if (level === 1) {
        continue;
      }
      const id =
        level === 2 || level === 3
          ? (headings[headingIndex++]?.id ?? slugify(text))
          : slugify(text);
      html += `<h${level} id="${id}">${inlineMd(text, imgFallback)}</h${level}>`;
      continue;
    }
    // hr ---
    if (/^---+$/.test(trimmed)) {
      flushPara();
      if (inList) {
        html += `</${inList}>`;
        inList = null;
      }
      html += '<hr />';
      continue;
    }
    // blockquote >
    if (trimmed.startsWith('> ')) {
      flushPara();
      if (inList) {
        html += `</${inList}>`;
        inList = null;
      }
      html += `<blockquote>${inlineMd(trimmed.slice(2).trim(), imgFallback, skip)}</blockquote>`;
      continue;
    }
    // ul - or * or •
    if (/^[-*•]\s+/.test(trimmed)) {
      const content = trimmed.replace(/^[-*•]\s+/, '');
      if (inList !== 'ul') {
        if (inList) html += `</${inList}>`;
        html += '<ul>';
        inList = 'ul';
      }
      pushListItem(content);
      continue;
    }
    // ol 1. 2.
    if (/^\d+\.\s+/.test(trimmed)) {
      const content = trimmed.replace(/^\d+\.\s+/, '');
      if (inList !== 'ol') {
        if (inList) html += `</${inList}>`;
        html += '<ol>';
        inList = 'ol';
      }
      pushListItem(content);
      continue;
    }
    // paragraph - accumulate
    if (inList) {
      html += `</${inList}>`;
      inList = null;
    }
    para.push(line);
    const next = lines[i + 1];
    if (
      next === undefined ||
      next.trim() === '' ||
      /^(#{1,4})\s+/.test(next) ||
      /^[-*•]\s+/.test(next.trim()) ||
      /^\d+\.\s+/.test(next.trim()) ||
      next.trim().startsWith('```') ||
      next.trim().startsWith('> ') ||
      IMAGE_LINE.test(next.trim()) ||
      /^---+$/.test((next || '').trim())
    ) {
      flushPara();
    }
  }
  flushPara();
  if (inCode) html += '</code></pre>';
  if (inList) html += `</${inList}>`;
  return html;
}

/* One shared <dialog> per page shows an enlarged image. It is created on
   first use so pages without images pay nothing for it. */
function openLightbox(
  img: HTMLImageElement,
  caption: string,
  lock: (locked: boolean, reason?: string) => void,
) {
  let dialog = document.getElementById(
    'blog-lightbox',
  ) as HTMLDialogElement | null;
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'blog-lightbox';
    dialog.className = 'blog-lightbox';
    dialog.setAttribute('aria-label', 'Image preview');
    dialog.innerHTML =
      '<button type="button" class="blog-lightbox-close" aria-label="Close image preview">×</button>' +
      '<figure class="blog-lightbox-figure"><img alt="" /><figcaption></figcaption></figure>';
    const el = dialog;
    el.addEventListener('click', (event) => {
      const target = event.target as Element;
      if (target === el || target.closest('.blog-lightbox-close')) el.close();
    });
    document.body.appendChild(el);
  }
  const big = dialog.querySelector('img')!;
  /* The article's copy is already loaded, so it shows at once; the sharper one
     takes its place when it is ready, unless another image was opened. */
  big.src = img.src;
  const large = new Image();
  large.src = img.dataset.large ?? img.src;
  large.decode().then(
    () => {
      if (big.src === img.src) big.src = large.src;
    },
    () => {},
  );
  big.alt = img.alt;
  dialog.querySelector('figcaption')!.textContent = caption;
  const el = dialog;
  el.addEventListener('close', () => lock(false, 'lightbox'), { once: true });
  lock(true, 'lightbox');
  el.showModal();
}

export function BlogContent({
  content,
  title,
  className,
  skipImages,
}: {
  content: string;
  title?: string;
  className?: string;
  /** Image URLs not to render again in the body, e.g. the cover. */
  skipImages?: string[];
}) {
  const skipKey = (skipImages ?? []).map((u) => u.trim()).join('\n');
  const html = useMemo(
    () =>
      mdToHtml(
        content,
        title ?? 'Article image',
        new Set(skipKey ? skipKey.split('\n') : []),
      ),
    [content, title, skipKey],
  );
  const { lock } = useContext(MotionContext);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const onClick = (event: MouseEvent) => {
      const button = (event.target as Element).closest('.blog-figure-zoom');
      const img = button?.querySelector('img');
      if (!button || !img) return;
      const caption =
        button.parentElement?.querySelector('.blog-caption')?.textContent ?? '';
      openLightbox(img, caption, lock);
    };
    root.addEventListener('click', onClick);
    return () => root.removeEventListener('click', onClick);
  }, [lock]);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    /* Tables authored as raw HTML get a scrollable wrapper. Runs in every
       flow mode — layout safety is not motion. */
    root.querySelectorAll('table').forEach((table) => {
      if (table.parentElement?.classList.contains('blog-table-wrap')) return;
      const wrap = document.createElement('div');
      wrap.className = 'blog-table-wrap';
      table.replaceWith(wrap);
      wrap.appendChild(table);
    });
    // Content is kept fully visible and legible for peak readability and SEO.
  }, [html]);
  return (
    <>
      <style>{`.blog-prose h4{scroll-margin-top:110px;line-height:1.3;letter-spacing:-0.02em;font-weight:500;margin:2em 0 0.7em;font-size:20px;}
.blog-prose pre{background:var(--deep) !important;border:1px solid color-mix(in srgb, var(--highlight) calc(0.2 * 100%), transparent);border-radius:22px;font-size:16px;}
.blog-prose :not(pre) > code{border-radius:8px;border:1px solid rgba(82,119,71,0.25);background:color-mix(in srgb, var(--highlight) calc(0.12 * 100%), transparent);}
.blog-prose blockquote{border-left:3px solid color-mix(in srgb, var(--accent) 60%, transparent);background:color-mix(in srgb, var(--highlight) calc(0.12 * 100%), transparent);border-radius:0 22px 22px 0;}
.blog-prose hr{border-top-color:#c8d1df;}
.blog-table-wrap{overflow-x:auto;margin:1.6em 0;}
.blog-table-wrap table{width:100%;border-collapse:collapse;font-size:16px;}
@media (max-width: 600px){.blog-prose pre{padding:16px;font-size:14px;}}
@media (max-width: 480px){.blog-prose{font-size:17px;}.blog-prose h2{font-size:26px;}.blog-prose h3{font-size:22px;}}
@media (max-width: 360px){.blog-prose{font-size:16px;}}`}</style>
      <div
        ref={ref}
        className={['blog-prose', className].filter(Boolean).join(' ')}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </>
  );
}
