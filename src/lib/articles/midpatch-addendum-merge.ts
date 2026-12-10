/**
 * Mid-patch (B/C patch) sections added to a /news patch article after it was published. Riot appends
 * them to its own patch notes; the cron writes ours (Vietnamese, own words) and translates them, and
 * both the SSR page and the client insert them into the article body with mergeMidPatchAddenda.
 * Also the news-list rules both lists (client) and the SSR hub share: which articles a language lists,
 * one mid-patch card per patch on short lists, update ordering.
 * Client-safe: no server imports.
 */

import { articleBySlug, hasArticleTranslation } from '../../content/articles/articles-index';
import type { SiteLang } from '../seo/site-config';
import { headingId } from './heading-id';
import { annotateChangeKinds, midPatchTimeline, sectionSummary, type ChangeKind } from './midpatch-overview';

/** One dated mid-patch section in one language, ready to show. */
export interface MidPatchAddendum {
  /** Section title, e.g. "Cập nhật giữa phiên bản 19.1 (2/12)" */
  title: string;
  /** Markdown body (### subsections, lists, tables), without the section title */
  body: string;
  /** Riot's date heading ("DECEMBER 2ND"), for ordering and keys */
  heading: string;
  /** ISO time the B/C patch was first seen; newest first in the article */
  seenAt: string;
  /** Buff / nerf / adjust per row of the section's change list (Vietnamese row order), when classified */
  kinds?: ChangeKind[];
  /**
   * Slug of the section's own /news article (midpatch-article.ts) when it is published and can be read
   * in this language. Set by the server (midpatch-addendum-store.ts); the patch notes then show a short
   * summary that links to it instead of the full text.
   */
  article?: string;
}

/** A mid-patch article (meta.midpatch): its change list gets the buff/nerf summary and badges. */
export function withMidpatchKinds(markdown: string, midpatch: { kinds?: ChangeKind[] } | null | undefined, lang: string = 'vi'): string {
  return midpatch?.kinds?.length ? annotateChangeKinds(markdown, midpatch.kinds, lang) : markdown;
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,100}$/;

/** Link text to a section's own article ("Xem chi tiết"). */
const DETAILS: Record<string, string> = {
  vi: 'Xem chi tiết',
  en: 'See details',
  ko: '자세히 보기',
  ja: '詳細を見る',
  'zh-tw': '查看詳情',
  th: 'ดูรายละเอียด',
  id: 'Lihat detail',
  'pt-br': 'Ver detalhes',
  es: 'Ver detalles',
};

/**
 * A section that has its own article, as shown inside the patch notes: what kind of update it was, the
 * buff/nerf names and a link. The full text lives only on the child article (SEO audit 10/12/2026: the
 * notes repeated 99% of /news/…-ngay-8-12, two self-canonical URLs competing for the same query).
 */
function sectionTeaser(body: string, kinds: ChangeKind[] | undefined, article: string, title: string, date: string, lang: string): string {
  const summary = sectionSummary(body, lang);
  const names = annotateChangeKinds(body, kinds, lang)
    .split('\n')
    .filter((l) => l.startsWith('{{kinds|'));
  return [
    title.includes(date) ? summary : `${date} · ${summary}`,
    names.join('\n'),
    `[${DETAILS[lang] ?? DETAILS.en}](/news/${article})`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Inserts the sections before the article's first "## " heading (after the lead paragraphs), newest
 * first, the way Riot puts mid-patch updates at the top of its notes. A section published as its own
 * article (`article`) keeps its heading (old #anchors still land on it) but only a short summary and a
 * link. No addenda: body unchanged.
 */
export function mergeMidPatchAddenda(markdown: string, addenda: MidPatchAddendum[] | null | undefined, lang: string = 'vi'): string {
  if (!addenda?.length) return markdown;
  const ordered = [...addenda]
    .sort((a, b) => b.seenAt.localeCompare(a.seenAt))
    .map((a) => {
      const title = a.title.replace(/\s+/g, ' ').trim();
      const md = addendumMonthDay(a.heading);
      const date = md ? formatMonthDay(md, lang, a.seenAt) : title;
      const body = normalizeAddendumBody(a.body);
      const text =
        a.article && SLUG.test(a.article)
          ? sectionTeaser(body, a.kinds, a.article, title, date, lang)
          : annotateChangeKinds(body, a.kinds, lang);
      return { title, anchor: headingId(title), date, body, text };
    });
  // Timeline of every small update first (Định 09/12/2026: readers could not tell how many there were
  // or which ones changed balance), then the sections themselves
  const sections = [
    midPatchTimeline(ordered, lang),
    ...ordered.map((a) => `## ${a.title}\n\n${a.text}`),
  ].join('\n\n');
  const at = markdown.search(/^## /m);
  if (at < 0) return `${markdown.trimEnd()}\n\n${sections}\n`;
  return `${markdown.slice(0, at)}${sections}\n\n${markdown.slice(at)}`;
}

/**
 * Puts every "##"–"####" heading of a model-written body on its own line. The writer sometimes glues
 * one to the end of the lead sentence ("…giải đấu lớn. ### Cân bằng", 8/12/2026), and the Markdown
 * renderer only reads a heading at the start of a line, so it showed up as raw "###" text.
 */
export function normalizeAddendumBody(body: string): string {
  return body
    .trim()
    .replace(/([.!?:)…])[ \t]+(#{2,4}[ \t]+\S)/g, '$1\n\n$2')
    .replace(/([^\n])\n(#{2,4}[ \t]+\S)/g, '$1\n\n$2');
}

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

/** "DECEMBER 2ND" → { month: 12, day: 2 }; null when the heading is not a date. */
export function addendumMonthDay(heading: string): { month: number; day: number } | null {
  const m = heading.toUpperCase().match(/^([A-Z]+)\s+(\d{1,2})/);
  const month = m ? MONTHS.indexOf(m[1]) + 1 : 0;
  const day = m ? Number(m[2]) : 0;
  return month && day >= 1 && day <= 31 ? { month, day } : null;
}

/** "DECEMBER 2ND" → "2/12" (Vietnamese day/month); '' when the heading is not a date. */
export function dayMonthOf(heading: string): string {
  const md = addendumMonthDay(heading);
  return md ? `${md.day}/${md.month}` : '';
}

/** Newest section by first-seen time, or null. */
export function latestAddendum<T extends Pick<MidPatchAddendum, 'seenAt'>>(items: readonly T[] | null | undefined): T | null {
  if (!items?.length) return null;
  return items.reduce((a, b) => (b.seenAt.localeCompare(a.seenAt) > 0 ? b : a));
}

/**
 * When the patch notes last changed through a mid-patch section (ISO time), or null: their
 * dateModified / article:modified_time. Pass the sections the page shows (its language).
 */
export function latestAddendumSeenAt(items: readonly Pick<MidPatchAddendum, 'seenAt'>[] | null | undefined): string | null {
  return latestAddendum(items)?.seenAt ?? null;
}

/**
 * Newest publish day (YYYY-MM-DD) of the mid-patch articles of the patch notes `slug`, '' when none:
 * the notes' sitemap lastmod from the article list alone (no per-article section read).
 */
export function midpatchUpdatedOn(slug: string, articles: readonly { publishedAt: string; midpatch?: { of: string } }[]): string {
  return articles.reduce((d, a) => (a.midpatch?.of === slug && a.publishedAt > d ? a.publishedAt.slice(0, 10) : d), '');
}

/**
 * News order with a mid-patch counted as an update: the article `slug` sorts as if it were dated
 * `updatedIso` (YYYY-MM-DD) when that is later than its own date, and wins a tie, so the patch notes
 * that just changed lead the list. Others keep their order. `orderDate` is the list's own sort key.
 */
export function orderWithMidPatch<T extends { slug: string }>(
  list: readonly T[],
  orderDate: (a: T) => string,
  slug: string | null | undefined,
  updatedIso: string | null | undefined
): T[] {
  const i = slug && updatedIso ? list.findIndex((a) => a.slug === slug) : -1;
  if (i < 0) return [...list];
  const target = list[i];
  const date = orderDate(target) > updatedIso! ? orderDate(target) : updatedIso!;
  const rest = list.filter((_, j) => j !== i);
  const at = rest.findIndex((a) => orderDate(a) <= date);
  return at < 0 ? [...rest, target] : [...rest.slice(0, at), target, ...rest.slice(at)];
}

/**
 * An article can be read in `lang`: Vietnamese always; elsewhere a hand-written one with its i18n
 * translation, an auto-written one with `lang` in meta.langs (D1, sent by /api/news/articles). The
 * news lists of another language show only these (SEO audit 10/12/2026: /en/news listed untranslated
 * mid-patch articles under their Vietnamese titles). Same rule for the client lists and the SSR hub.
 */
export function isArticleInLang(meta: { slug: string; langs?: readonly string[] }, lang: string): boolean {
  if (lang === 'vi') return true;
  return articleBySlug(meta.slug) ? hasArticleTranslation(meta.slug, lang as SiteLang) : (meta.langs ?? []).includes(lang);
}

export function articlesInLang<T extends { slug: string; langs?: readonly string[] }>(list: readonly T[], lang: string): T[] {
  return lang === 'vi' ? [...list] : list.filter((a) => isArticleInLang(a, lang));
}

/**
 * Short lists (home strip, audit 10/12/2026: three mid-patch cards pushed 19.1 off it): only the newest
 * mid-patch article of each patch notes, which takes the place of the older ones, with the notes
 * themselves right after it. `list` is newest first; everything else keeps its order.
 */
export function newestMidpatchOnly<T extends { slug: string; midpatch?: { of: string } }>(list: readonly T[]): T[] {
  const kept = new Set<string>();
  const out = list.filter((a) => {
    if (!a.midpatch) return true;
    if (kept.has(a.midpatch.of)) return false;
    kept.add(a.midpatch.of);
    return true;
  });
  for (const parent of kept) {
    const p = out.findIndex((a) => a.slug === parent);
    const c = out.findIndex((a) => a.midpatch?.of === parent);
    if (p > c + 1) out.splice(c + 1, 0, ...out.splice(p, 1));
  }
  return out;
}

/** Riot's B/C patch day as a short label: "8/12" in Vietnamese, "Dec 8" / "12월 8일"… elsewhere. */
export function formatMonthDay(md: { month: number; day: number }, lang: string, seenAt?: string): string {
  if (lang === 'vi') return `${md.day}/${md.month}`;
  const year = Number(seenAt?.slice(0, 4)) || new Date().getUTCFullYear();
  try {
    return new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(Date.UTC(year, md.month - 1, md.day));
  } catch {
    return `${md.day}/${md.month}`;
  }
}
