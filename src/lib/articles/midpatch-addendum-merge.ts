/**
 * Mid-patch (B/C patch) sections added to a /news patch article after it was published. Riot appends
 * them to its own patch notes; the cron writes ours (Vietnamese, own words) and translates them, and
 * both the SSR page and the client insert them into the article body with mergeMidPatchAddenda.
 * Client-safe: no server imports.
 */

import { headingId } from './heading-id';
import { annotateChangeKinds, midPatchTimeline, type ChangeKind } from './midpatch-overview';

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
}

/** A mid-patch article (meta.midpatch): its change list gets the buff/nerf summary and badges. */
export function withMidpatchKinds(markdown: string, midpatch: { kinds?: ChangeKind[] } | null | undefined, lang: string = 'vi'): string {
  return midpatch?.kinds?.length ? annotateChangeKinds(markdown, midpatch.kinds, lang) : markdown;
}

/**
 * Inserts the sections before the article's first "## " heading (after the lead paragraphs), newest
 * first, the way Riot puts mid-patch updates at the top of its notes. No addenda: body unchanged.
 */
export function mergeMidPatchAddenda(markdown: string, addenda: MidPatchAddendum[] | null | undefined, lang: string = 'vi'): string {
  if (!addenda?.length) return markdown;
  const ordered = [...addenda]
    .sort((a, b) => b.seenAt.localeCompare(a.seenAt))
    .map((a) => {
      const title = a.title.replace(/\s+/g, ' ').trim();
      const md = addendumMonthDay(a.heading);
      const date = md ? formatMonthDay(md, lang, a.seenAt) : title;
      return { title, anchor: headingId(title), date, body: annotateChangeKinds(normalizeAddendumBody(a.body), a.kinds, lang) };
    });
  // Timeline of every small update first (Định 09/12/2026: readers could not tell how many there were
  // or which ones changed balance), then the sections themselves
  const sections = [
    midPatchTimeline(ordered, lang),
    ...ordered.map((a) => `## ${a.title}\n\n${a.body}`),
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
