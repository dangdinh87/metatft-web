import { CHANGE_HEADER_RE, KEY_POINTS_HEADING_RE, changeKind } from './article-vocab';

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
 * Patch-note shapes get their own layout, with no extra syntax for writers:
 *   "55% ⇒ 60%" anywhere              → old value struck, new value bold (`.diff`)
 *   table whose 2nd header is "Thay đổi" → change list: entity icon, name, one chip per ";" part
 *                                         ("Bỏ …" red, "Thêm …" green), optional 3rd column as reason
 *   numbered list under "## Điểm chính" → key-point tiles; a "A ⇒ B" in the item becomes its big number
 *   bullet list where every item is "**Label**: text" → label cards
 *
 * Styling comes from `.article-prose` in index.css.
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

export interface RenderOptions {
  /** Icon for an item/augment display name (change-list rows); null when the name is unknown. */
  entityIcon?: (name: string) => string | null;
  /** Site path → same page in the reader's language ("/set-19" → "/ko/set-19"). Server render only. */
  localizeHref?: (href: string) => string;
}

/** Options of the render in progress (rendering is synchronous, so one slot is enough). */
let activeOptions: RenderOptions = {};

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

// Tiny on purpose: the site header imports it (mid-patch link) without the whole renderer
export { headingId } from './heading-id';
import { headingId } from './heading-id';

/** Only site paths and https links are allowed as targets. */
function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  if (/^https:\/\//i.test(href)) return href;
  if (href.startsWith('#')) return href;
  return null;
}

/** "55% ⇒ 60%", "1,5/2,5/4 ⇒ 1/2/3,5", "22 ⇒ 24": number-ish values on both sides of ⇒. */
const NUM = String.raw`\d(?:[\d.,/]*\d)?%?`;
/**
 * A diff value may carry a sign and a unit of one or two words: "315/475 SMCK ⇒ 225/350 SMCK",
 * "1,5 giây ⇒ 2 giây", "+10% ⇒ +15%", "1.5초 ⇒ 2초" (audit P3-10: 12 of 35 cells of the 8/12 update
 * showed a raw "⇒" because the unit sat between the number and the arrow). The new value takes the
 * old value's unit only when it repeats it, so text after the number is never swallowed.
 */
// A sign only at the start of a value, not the dash of a range ("1-2 ⇒ 2-3")
const SIGNED = String.raw`(?:(?<![\p{L}\p{N}])[+\-−])?${NUM}`;
const UNIT = String.raw`(?:\s?[\p{L}\p{M}]+){1,2}`;
const DIFF = new RegExp(`(${SIGNED})(${UNIT})?\\s*⇒\\s*(${SIGNED})(\\2)?`, 'gu');

/** A line may break after each "/" of a per-star value ("200/300/400"), never inside a number. */
const breakable = (value: string): string => value.replace(/\//g, '/<wbr>');

/** Escapes plain text, then marks old ⇒ new values (safe: the matched values are digits, signs, punctuation and letters). */
function textHtml(raw: string): string {
  return escapeHtml(raw).replace(
    DIFF,
    (_m, from: string, unit: string | undefined, to: string, toUnit: string | undefined) =>
      `<span class="diff"><s>${breakable(from)}${unit ?? ''}</s> → <b>${breakable(to)}${toUnit ?? ''}</b></span>`
  );
}

const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Inline markup on already-escaped text is unsafe, so this escapes each piece as it goes. */
function inline(src: string): string {
  let out = '';
  let last = 0;
  for (const m of src.matchAll(INLINE)) {
    const idx = m.index ?? 0;
    out += textHtml(src.slice(last, idx));
    if (m[1] !== undefined) out += `<strong>${inline(m[1])}</strong>`;
    else if (m[2] !== undefined) out += `<em>${inline(m[2])}</em>`;
    else if (m[3] !== undefined) out += `<code>${escapeHtml(m[3])}</code>`;
    else {
      const href = safeHref(m[5]);
      const label = inline(m[4]);
      if (!href) out += label;
      else if (href.startsWith('#')) out += `<a href="${escapeHtml(href)}">${label}</a>`;
      else if (href.startsWith('/')) out += `<a href="${escapeHtml(activeOptions.localizeHref?.(href) ?? href)}">${label}</a>`;
      else out += `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    }
    last = idx + m[0].length;
  }
  return out + textHtml(src.slice(last));
}

/** Words for reading time: space-separated words (Korean included), plus ja/zh/th text (no spaces) at ~2 characters a word. */
function countWords(text: string): number {
  const dense = text.match(/[\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF]/g)?.length ?? 0;
  const spaced = text.replace(/[\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF]+/g, ' ').split(/\s+/).filter(Boolean).length;
  return spaced + Math.round(dense / 2);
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

/** First letter up: the text after a label or a lead now starts its own line. */
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "**Label**: text" (also with a full-width colon). */
const LABELLED = /^\*\*(.+?)\*\*\s*[:：]\s*(.+)$/;

function chipClass(part: string): string {
  const kind = changeKind(plain(part));
  return kind === 'removed' ? 'chip chip-rm' : kind === 'added' ? 'chip chip-add' : 'chip';
}

/** Buff/nerf/adjust badge the mid-patch merge puts before a row name: "{{kind:nerf:Giảm}} Smeech". */
const KIND_BADGE = /^\{\{kind:(buff|nerf|adjust):([^{}|]{1,40})\}\}\s*/;
const KIND_GLYPH: Record<string, string> = { buff: '▲', nerf: '▼', adjust: '◆' };

/**
 * Directive lines written by midpatch-overview.ts (never by authors):
 *   {{mp-head|title}} {{mp-item|#anchor|date|summary}}  → the timeline of a patch's small updates
 *   {{kinds|buff|Tăng|Yone, Lee Sin}}                    → the buff/nerf summary of one small update
 */
const DIRECTIVE_LINE = /^\{\{(mp-head|mp-item|kinds)\|([^{}]*)\}\}$/;

function directiveBlock(family: 'mp' | 'kinds', lines: Array<{ name: string; fields: string[] }>): string {
  if (family === 'kinds') {
    const rows = lines
      .filter((l) => KIND_GLYPH[l.fields[0]])
      .map(
        ({ fields: [kind, label = '', names = ''] }) =>
          `<p class="cs-row cs-${kind}"><span class="cs-label"><span aria-hidden="true">${KIND_GLYPH[kind]}</span> ${escapeHtml(label)}</span><span class="cs-names">${escapeHtml(names)}</span></p>`
      );
    return rows.length ? `<div class="change-summary">${rows.join('')}</div>` : '';
  }
  const head = lines.find((l) => l.name === 'mp-head')?.fields[0] ?? '';
  const items = lines
    .filter((l) => l.name === 'mp-item' && /^#[a-z0-9-]{1,80}$/.test(l.fields[0] ?? ''))
    .map(
      ({ fields: [anchor, date = '', text = ''] }) =>
        `<li><a href="${anchor}"><span class="mp-date">${escapeHtml(date)}</span><span class="mp-text">${escapeHtml(text)}</span></a></li>`
    );
  if (!items.length) return '';
  return `<nav class="midpatch-timeline">${head ? `<p class="mp-head">${escapeHtml(head)}</p>` : ''}<ol>${items.join('')}</ol></nav>`;
}

/** Change list: one row per table row, the change cell split into chips on ";". */
function changeList(rows: string[][], hasReason: boolean, entityIcon?: RenderOptions['entityIcon']): string {
  const items = rows.map((r) => {
    const badge = (r[0] ?? '').match(KIND_BADGE);
    const name = badge ? (r[0] ?? '').slice(badge[0].length) : (r[0] ?? '');
    const kindTag = badge
      ? `<span class="change-kind ck-${badge[1]}"><span aria-hidden="true">${KIND_GLYPH[badge[1]]}</span> ${escapeHtml(badge[2].trim())}</span>`
      : '';
    const icon = entityIcon?.(plain(name));
    const img = icon
      ? `<img class="change-icon" src="${escapeHtml(icon)}" alt="" width="48" height="48" loading="lazy" decoding="async" />`
      : '';
    const chips = (r[1] ?? '')
      .split(';')
      .map((c) => c.trim())
      .filter(Boolean)
      .map((c) => `<span class="${chipClass(c)}">${inline(capitalize(c))}</span>`)
      .join('');
    const reason = hasReason ? (r[2] ?? '').trim() : '';
    const why = reason && reason !== '—' && reason !== '-' ? `<p class="change-why">${inline(reason)}</p>` : '';
    return `<li class="change${icon ? ' has-icon' : ''}${badge ? ` change-${badge[1]}` : ''}">${img}<div><p class="change-name">${inline(name)}${kindTag}</p><div class="chips">${chips}</div>${why}</div></li>`;
  });
  return `<ul class="article-changes">${items.join('')}</ul>`;
}

/** Key-point tile: bold lead as the title, the first "A ⇒ B" as a big number. */
function keyTile(item: string): string {
  // "**Title**: text", "**Title.** Text" or "**Title**, rest of the sentence"
  const m = item.match(/^\*\*(.+?)\*\*\s*[:：]?\s*(.*)$/);
  const title = m ? m[1].replace(/[.:]$/, '') : '';
  const rest = m ? m[2].replace(/^[,;]\s*/, '') : item;
  const body = capitalize(rest);
  const diff = body.match(new RegExp(`(${NUM})\\s*⇒\\s*(${NUM})(\\s+(?:XP|vàng|Máu|giây))?`));
  // Long values ("175/300/550 ⇒ 175/350/600") don't fit the big size; they stay in the text only
  const big = diff && diff[1].length + diff[2].length <= 12
    ? `<span class="key-big" aria-hidden="true">${escapeHtml(diff[1])} → ${escapeHtml(diff[2])}${diff[3] ? `<small>${escapeHtml(diff[3].trim())}</small>` : ''}</span>`
    : '';
  const head = title ? `<strong class="key-title">${inline(title)}</strong>` : '';
  const text = body ? `<span class="key-body">${inline(body)}</span>` : '';
  return `<li class="key">${big}${head}${text}</li>`;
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

export function renderArticleMarkdown(markdown: string, options: RenderOptions = {}): RenderedArticle {
  activeOptions = options;
  try {
    return render(markdown);
  } finally {
    activeOptions = {};
  }
}

function render(markdown: string): RenderedArticle {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const html: string[] = [];
  const headings: ArticleHeading[] = [];
  const videos: ArticleVideo[] = [];
  const usedIds = new Set<string>();
  let words = 0;
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let quote: string[] = [];
  /** Text of the latest heading if it was an h2 (the list must also directly follow it). */
  let lastH2Text: string | null = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = paragraph.join(' ');
    words += countWords(plain(text));
    html.push(`<p>${inline(text)}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (!list) return;
    const tag = list.ordered ? 'ol' : 'ul';
    for (const it of list.items) words += countWords(plain(it));
    if (list.ordered && lastH2Text !== null && html[html.length - 1]?.startsWith('<h2') && KEY_POINTS_HEADING_RE.test(lastH2Text)) {
      html.push(`<ol class="article-keys">${list.items.map(keyTile).join('')}</ol>`);
    } else if (!list.ordered && list.items.length <= 8 && list.items.every((it) => LABELLED.test(it))) {
      html.push(
        `<ul class="article-points">${list.items
          .map((it) => {
            const [, label, rest] = it.match(LABELLED)!;
            return `<li><strong class="point-label">${inline(label)}</strong>${inline(capitalize(rest))}</li>`;
          })
          .join('')}</ul>`
      );
    } else {
      html.push(`<${tag}>${list.items.map((it) => `<li>${inline(it)}</li>`).join('')}</${tag}>`);
    }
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

    const directive = trimmed.match(DIRECTIVE_LINE);
    if (directive) {
      flushAll();
      const family = directive[1] === 'kinds' ? 'kinds' : 'mp';
      const group: Array<{ name: string; fields: string[] }> = [];
      for (; i < lines.length; i++) {
        const d = lines[i].trim().match(DIRECTIVE_LINE);
        if (!d || (d[1] === 'kinds' ? 'kinds' : 'mp') !== family) break;
        group.push({ name: d[1], fields: d[2].split('|').map((f) => f.trim()) });
      }
      i--;
      html.push(directiveBlock(family, group));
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
      lastH2Text = level === 2 ? text.trim() : null;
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
      if (head.length >= 2 && head.length <= 3 && CHANGE_HEADER_RE.test(plain(head[1]).trim())) {
        html.push(changeList(rows, head.length === 3, activeOptions.entityIcon));
        continue;
      }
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
