/**
 * A mid-patch (B/C patch) as its own /news article (Định 09/12/2026: a section inside the 19.1 notes
 * is invisible: no card in the news list, no link to share, nothing for Google). The cron publishes
 * one per written section (auto_articles, riot_key "{patch key}#{date heading}"); the parent patch
 * notes keep every section too, as the full record.
 *
 * Pure: builds the metadata, body and the short social post (Discord / Facebook draft) from what the
 * mid-patch step already stores (Vietnamese section + buff/nerf kinds).
 */
import type { ArticleMeta } from '../../content/articles/article-types';
import { headingId } from './heading-id';
import { addendumMonthDay, normalizeAddendumBody } from './midpatch-addendum-merge';
import { bugFixCount, changeRowNames, type ChangeKind } from './midpatch-overview';

export interface MidpatchArticleInput {
  /** The patch notes article it belongs to */
  parent: Pick<ArticleMeta, 'slug' | 'title' | 'cover' | 'patch'>;
  /** Riot's date heading, "DECEMBER 8TH" */
  heading: string;
  /** First seen (ISO), gives the year */
  seenAt: string;
  riotTitle: string;
  riotUrl: string;
  /** Vietnamese section body (Markdown, as the writer stored it) */
  body: string;
  kinds?: ChangeKind[];
  /** Champions for the cover panels (midpatch-cover-art.ts); the parent's cover alone when fewer than 2 */
  art?: string[];
}

/**
 * "ban-cap-nhat-dtcl-19-1" + DECEMBER 8TH → "ban-cap-nhat-dtcl-19-1-ngay-8-12". Words after the date
 * stay in the slug ("DECEMBER 8TH (PART 2)" → "…-ngay-8-12-part-2"): two groups on the same day are two
 * articles, and one slug for both failed UNIQUE(slug) on every cron run (audit P3-13). Punctuation
 * alone after the date adds nothing, so the slugs already published do not move.
 */
export function midpatchArticleSlug(parentSlug: string, heading: string): string | null {
  const md = addendumMonthDay(heading);
  if (!md) return null;
  const tail = heading.replace(/^\s*[A-Za-z]+\s+\d{1,2}(?:st|nd|rd|th)?/i, '');
  const extra = /[\p{L}\p{N}]/u.test(tail) ? `-${headingId(tail).slice(0, 30).replace(/-+$/, '')}` : '';
  const base = `${parentSlug}-ngay-${md.day}-${md.month}`;
  // The date part survives a long parent slug; the 101-character limit is the site's slug pattern
  return `${base.slice(0, 101 - extra.length)}${extra}`.slice(0, 101);
}

/**
 * Riot's day of the update as YYYY-MM-DD, in the year closest to when the cron first saw it: a
 * "DECEMBER 31ST" seen at 00:30 UTC on 1 January belongs to the old year, a "JANUARY 1ST" posted on
 * 31 December to the new one (taking seenAt's year dated those into the wrong year, audit P3-13).
 */
export function midpatchDay(md: { month: number; day: number }, seenAt: string): string {
  const seen = Date.parse(seenAt);
  const year = Number(seenAt.slice(0, 4)) || new Date().getUTCFullYear();
  const at = (y: number) => Date.UTC(y, md.month - 1, md.day);
  const best =
    seenAt.length >= 10 && Number.isFinite(seen)
      ? [year - 1, year + 1].reduce((b, y) => (Math.abs(at(y) - seen) < Math.abs(at(b) - seen) ? y : b), year)
      : year;
  return `${best}-${String(md.month).padStart(2, '0')}-${String(md.day).padStart(2, '0')}`;
}

/** Up to `max` names, "A, B và C" / "A, B và 3 cái khác". */
function nameList(names: string[], max = 3): string {
  if (names.length <= max) return names.length > 1 ? `${names.slice(0, -1).join(', ')} và ${names[names.length - 1]}` : (names[0] ?? '');
  return `${names.slice(0, max).join(', ')} và ${names.length - max} mục khác`;
}

/** Names per kind, in the section's row order ([] each when not classified or rows do not match). */
export function namesByKind(body: string, kinds: readonly ChangeKind[] | undefined): Record<ChangeKind, string[]> {
  const out: Record<ChangeKind, string[]> = { buff: [], nerf: [], adjust: [] };
  const names = changeRowNames(body);
  if (!kinds || kinds.length !== names.length) return out;
  names.forEach((n, i) => out[kinds[i]].push(n));
  return out;
}

/** Headline after "ĐTCL 19.1 cập nhật 8/12: " — who got stronger / weaker, or what kind of update. */
export function midpatchHeadline(body: string, kinds?: ChangeKind[]): string {
  const rows = changeRowNames(body).length;
  const fixes = bugFixCount(body);
  if (!rows) return fixes ? `sửa ${fixes} lỗi` : 'thay đổi nhỏ';
  const k = namesByKind(body, kinds);
  // Names when few, a count when many (the full lists are in the description and the article)
  const who = (names: string[]) => (names.length <= 3 ? nameList(names) : `${names.length} mục`);
  const parts = [
    k.buff.length ? `${who(k.buff)} tăng sức mạnh` : '',
    k.nerf.length ? `${who(k.nerf)} bị giảm` : '',
  ].filter(Boolean);
  return parts.length ? parts.join('; ') : `${rows} thay đổi cân bằng`;
}

export function buildMidpatchArticle(input: MidpatchArticleInput): { meta: ArticleMeta; body: string } | null {
  const md = addendumMonthDay(input.heading);
  const slug = midpatchArticleSlug(input.parent.slug, input.heading);
  if (!md || !slug) return null;
  const iso = midpatchDay(md, input.seenAt);
  const date = `${md.day}/${md.month}`;
  const patch = input.parent.patch ?? '';
  const rows = changeRowNames(input.body).length;
  const fixes = bugFixCount(input.body);
  const k = namesByKind(input.body, input.kinds);
  const counts = [rows ? `${rows} thay đổi cân bằng` : '', fixes ? `${fixes} sửa lỗi` : ''].filter(Boolean).join(', ');
  const kindLine = [k.buff.length ? `tăng ${nameList(k.buff)}` : '', k.nerf.length ? `giảm ${nameList(k.nerf)}` : ''].filter(Boolean).join('; ');
  const meta: ArticleMeta = {
    slug,
    title: `ĐTCL ${patch} cập nhật ${date}: ${midpatchHeadline(input.body, input.kinds)}`.slice(0, 140),
    description: `Bản cập nhật giữa phiên bản ${patch} ngày ${date}${counts ? `: ${counts}` : ''}${kindLine ? `. ${kindLine[0].toUpperCase()}${kindLine.slice(1)}.` : '.'}`.slice(0, 220),
    category: 'patch',
    publishedAt: iso,
    coversDate: iso,
    // og:image and the fallback picture; the list and the page draw the `art` panels over it
    cover: input.parent.cover,
    coverLabel: `Cập nhật ${patch} · ${date}`,
    patch,
    tags: [`ĐTCL ${patch}`, 'cập nhật giữa phiên bản', 'cân bằng'],
    sources: [{ title: `${input.riotTitle} (Riot Games)`, url: input.riotUrl }],
    midpatch: {
      of: input.parent.slug,
      heading: input.heading,
      balance: rows > 0,
      ...(input.kinds?.length && input.kinds.length === rows ? { kinds: input.kinds } : {}),
      ...(input.art && input.art.length >= 2 ? { art: input.art.slice(0, 3) } : {}),
    },
  };
  // Plain Markdown (the translation step translates it); buff/nerf badges come from meta at render
  // Inside the patch notes the section's parts are "###" (under its "## Cập nhật… (8/12)" heading);
  // on their own they are the article's sections, so "##": the table of contents lists h2 only
  const sections = normalizeAddendumBody(input.body).replace(/^###\s+/gm, '## ');
  const body = `${sections}

## Toàn bộ bản ${patch}

Đây là bản cập nhật nhỏ của [${input.parent.title}](/news/${input.parent.slug}). Bài đó gom đủ mọi thay đổi của bản ${patch} và các bản nhỏ khác.
`;
  return { meta, body };
}

/** Short post for Discord / a Facebook draft: headline, buff/nerf lines, link. Plain text. */
export function midpatchSocialPost(meta: ArticleMeta, body: string, kinds: ChangeKind[] | undefined, siteOrigin: string): string {
  const k = namesByKind(body, kinds);
  const lines = [
    `📢 ${meta.title}`,
    '',
    ...(k.buff.length ? [`▲ Tăng: ${k.buff.join(', ')}`] : []),
    ...(k.nerf.length ? [`▼ Giảm: ${k.nerf.join(', ')}`] : []),
    ...(k.adjust.length ? [`◆ Điều chỉnh: ${k.adjust.join(', ')}`] : []),
    ...(!k.buff.length && !k.nerf.length && !k.adjust.length ? [meta.description] : []),
    '',
    `Xem chi tiết: ${siteOrigin}/news/${meta.slug}`,
  ];
  return lines.join('\n');
}
