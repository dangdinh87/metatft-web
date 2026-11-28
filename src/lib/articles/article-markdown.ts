/**
 * Small Markdown → HTML renderer for site articles. Pure string code, so the Worker (SSR), the Vite
 * dev server and the browser render identical HTML. Everything is escaped first; only the syntax
 * below becomes markup:
 *
 *   ## / ### headings (get ids for the table of contents)   paragraphs   **bold**  *italic*  `code`
 *   - / 1. lists   > quotes   --- rule   | tables |   [text](/internal or https://…)   ![alt](src)
 *   @[youtube](VIDEO_ID "Title")   on its own line: a lite YouTube embed (thumbnail link; the
 *   article page swaps it for an iframe on click, see `mountYoutubeEmbed`)
 *
 * Styling comes from `.article-prose` in index.css (no per-element classes).
 */

export interface ArticleHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface ArticleVideo {
  /** 11-character YouTube video id */
  id: string;
  /** Caption given in the syntax, '' when there is none */
  title: string;
}

export interface RenderedArticle {
  html: string;
  headings: ArticleHeading[];
  /** YouTube embeds in order of appearance (VideoObject JSON-LD), one entry per distinct id. */
  videos: ArticleVideo[];
  /** Plain-text word count (reading time). */
  words: number;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** "Tộc/Hệ: Thay đổi" → "toc-he-thay-doi" */
export function headingId(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'muc'
  );
}

/** Only site paths and https links are allowed as targets. */
function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  if (/^https:\/\//i.test(href)) return href;
  if (href.startsWith('#')) return href;
  return null;
}

const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Inline markup on already-escaped text is unsafe, so this escapes each piece as it goes. */
function inline(text: string): string {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const idx = m.index ?? 0;
    out += escapeHtml(text.slice(last, idx));
    if (m[1] !== undefined) out += `<strong>${inline(m[1])}</strong>`;
    else if (m[2] !== undefined) out += `<em>${inline(m[2])}</em>`;
    else if (m[3] !== undefined) out += `<code>${escapeHtml(m[3])}</code>`;
    else {
      const href = safeHref(m[5]);
      const label = inline(m[4]);
      if (!href) out += label;
      else if (href.startsWith('/') || href.startsWith('#')) out += `<a href="${escapeHtml(href)}">${label}</a>`;
      else out += `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    }
    last = idx + m[0].length;
  }
  return out + escapeHtml(text.slice(last));
}

function plain(text: string): string {
  return text.replace(/\*\*|\*|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
}

const YOUTUBE_LINE = /^@\[youtube\]\(([A-Za-z0-9_-]{11})(?:\s+"([^"]*)")?\)$/;
const IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/;
const TABLE_DIVIDER = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

export const youtubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const youtubeThumbUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const youtubeEmbedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;

/** Lite embed: a plain link over the thumbnail, so it works without JS and crawlers see a normal link. */
function youtubeFigure(id: string, title: string): string {
  const label = title || 'Video YouTube';
  const caption = title ? `<figcaption>${inline(title)}</figcaption>` : '';
  return (
    `<figure class="article-video" data-yt="${id}">` +
    `<a href="${youtubeWatchUrl(id)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(`Xem video: ${label}`)}">` +
    `<img src="${youtubeThumbUrl(id)}" alt="${escapeHtml(label)}" width="480" height="360" loading="lazy" decoding="async" />` +
    `<span class="article-video-play" aria-hidden="true"></span></a>${caption}</figure>`
  );
}

export function renderArticleMarkdown(markdown: string): RenderedArticle {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const html: string[] = [];
  const headings: ArticleHeading[] = [];
  const videos: ArticleVideo[] = [];
  const usedIds = new Set<string>();
  let words = 0;
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let quote: string[] = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = paragraph.join(' ');
    words += plain(text).split(/\s+/).filter(Boolean).length;
    html.push(`<p>${inline(text)}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (!list) return;
    const tag = list.ordered ? 'ol' : 'ul';
    for (const it of list.items) words += plain(it).split(/\s+/).filter(Boolean).length;
    html.push(`<${tag}>${list.items.map((it) => `<li>${inline(it)}</li>`).join('')}</${tag}>`);
    list = null;
  };
  const flushQuote = () => {
    if (!quote.length) return;
    html.push(`<blockquote><p>${inline(quote.join(' '))}</p></blockquote>`);
    quote = [];
  };
  const flushAll = () => {
    flushParagraph();
    flushList();
    flushQuote();
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      flushAll();
      continue;
    }

    const heading = trimmed.match(/^(#{2,3})\s+(.+)$/);
    if (heading) {
      flushAll();
      const level = heading[1].length as 2 | 3;
      const text = plain(heading[2]);
      let id = headingId(text);
      for (let n = 2; usedIds.has(id); n++) id = `${headingId(text)}-${n}`;
      usedIds.add(id);
      headings.push({ id, text, level });
      html.push(`<h${level} id="${id}">${inline(heading[2])}</h${level}>`);
      continue;
    }

    if (/^-{3,}$/.test(trimmed)) {
      flushAll();
      html.push('<hr />');
      continue;
    }

    const youtube = trimmed.match(YOUTUBE_LINE);
    if (youtube) {
      flushAll();
      const title = (youtube[2] ?? '').trim();
      if (!videos.some((v) => v.id === youtube[1])) videos.push({ id: youtube[1], title });
      html.push(youtubeFigure(youtube[1], title));
      continue;
    }

    const image = trimmed.match(IMAGE_LINE);
    if (image) {
      flushAll();
      const src = safeHref(image[2]);
      if (src) {
        const caption = image[3] ? `<figcaption>${inline(image[3])}</figcaption>` : '';
        html.push(
          `<figure><img src="${escapeHtml(src)}" alt="${escapeHtml(image[1])}" loading="lazy" decoding="async" />${caption}</figure>`
        );
      }
      continue;
    }

    // Table: header row, divider row, body rows
    if (trimmed.startsWith('|') && TABLE_DIVIDER.test(lines[i + 1]?.trim() ?? '')) {
      flushAll();
      const head = tableCells(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(tableCells(lines[i]));
        i++;
      }
      i--;
      html.push(
        `<div class="article-table"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows
          .map((r) => `<tr>${head.map((_, j) => `<td>${inline(r[j] ?? '')}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`
      );
      continue;
    }

    const quoted = trimmed.match(/^>\s?(.*)$/);
    if (quoted) {
      flushParagraph();
      flushList();
      quote.push(quoted[1]);
      continue;
    }

    const bullet = trimmed.match(/^[-*]\s+(.+)$/);
    const numbered = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (bullet || numbered) {
      flushParagraph();
      flushQuote();
      const ordered = Boolean(numbered);
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
      continue;
    }

    flushList();
    flushQuote();
    paragraph.push(trimmed);
  }
  flushAll();

  return { html: html.join('\n'), headings, videos, words };
}

/** Vietnamese reading speed ~200 words/minute, at least 1 minute. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / 200));
}
