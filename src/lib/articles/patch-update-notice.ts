/**
 * "Is there a patch update this reader has not seen yet?" — pure part (Định 09/12/2026: "làm sao cho
 * user update được thông tin mới nhất mỗi bản vá luôn").
 *
 * The update is the newest thing on the newest patch notes article: a new patch (19.2 lands, the cron
 * writes /news/ban-cap-nhat-dtcl-19-2) or a mid-patch section added to it later (8/12). It stays
 * flagged until the reader opens that article (read times live in localStorage), at most 3 days:
 * after that it is no longer news (owner 28/12/2026: "quá 3 ngày thì ko còn mới nữa").
 */
import { addendumMonthDay, latestAddendum, normalizeAddendumBody, type MidPatchAddendum } from './midpatch-addendum-merge';
import { bugFixCount, changeRowNames, type ChangeKind } from './midpatch-overview';
import { headingId } from './heading-id';
import type { PageTab } from '../../components/Navbar';
import { parseSitePath } from '../seo/site-routes';

export interface PatchUpdate {
  /** 'patch': a new patch notes article; 'midpatch': a B/C patch section added to it */
  kind: 'patch' | 'midpatch';
  /** Article the notice links to (/news/{slug}): the mid-patch's own article when it has one, else the patch notes */
  slug: string;
  /** "19.2" when the article says so */
  patch?: string;
  /** When it happened (ISO): the mid-patch's first-seen time, or the article's publish day */
  at: string;
  /** Mid-patch only: id of its section in the patch notes (/news/{slug}#anchor), when it has no article of its own */
  anchor?: string;
  /** Mid-patch only: Riot's date heading ("DECEMBER 8TH"), to find its section */
  heading?: string;
  /** Mid-patch only: Riot's day of it */
  monthDay?: { month: number; day: number } | null;
  /** Mid-patch only: it changed balance (has a change table), not only bug fixes */
  hasBalance?: boolean;
  /** Mid-patch only: the patch notes it belongs to (their card says "Cập nhật 8/12") */
  parent?: string;
  /** What changed, shown right in the notice (mid-patch: from its section; new patch: none) */
  summary?: PatchUpdateSummary;
  /** New patch only: the article's description */
  description?: string;
}

export interface PatchUpdateSummary {
  /** Names per kind in the section's order (empty when not classified yet) */
  buff: string[];
  nerf: string[];
  adjust: string[];
  /** Balance rows and bug fix lines in the section */
  rows: number;
  fixes: number;
}

/** Buff/nerf names and counts of one mid-patch section (names only when the kinds match the rows). */
export function summarizeAddendum(a: Pick<MidPatchAddendum, 'body' | 'kinds'>): PatchUpdateSummary {
  const body = normalizeAddendumBody(a.body);
  const names = changeRowNames(body);
  const out: PatchUpdateSummary = { buff: [], nerf: [], adjust: [], rows: names.length, fixes: bugFixCount(body) };
  if (a.kinds?.length === names.length) names.forEach((n, i) => out[a.kinds![i] as ChangeKind].push(n));
  return out;
}

/** Flagged for at most this long, read or not. */
export const PATCH_UPDATE_MAX_MS = 3 * 24 * 60 * 60 * 1000;

interface PatchArticleLike {
  slug: string;
  category: string;
  patch?: string;
  publishedAt: string;
  midpatch?: { of: string; heading: string; balance: boolean };
}

/** Newest patch notes article of an already date-sorted list (newest first). */
export function newestPatchArticle<T extends PatchArticleLike>(sorted: readonly T[]): T | undefined {
  return sorted.find((a) => a.category === 'patch');
}

/** A Markdown table divider row: the section has a change list (balance), not only bug fixes. */
const TABLE_DIVIDER = /^\s*\|?\s*:?-{3,}/m;

export function patchUpdateOf(article: PatchArticleLike, addenda: readonly MidPatchAddendum[] | null | undefined): PatchUpdate {
  // A mid-patch published as its own article (midpatch-article.ts)
  if (article.midpatch) {
    return {
      kind: 'midpatch',
      slug: article.slug,
      patch: article.patch,
      at: `${article.publishedAt.slice(0, 10)}T00:00:00.000Z`,
      heading: article.midpatch.heading,
      monthDay: addendumMonthDay(article.midpatch.heading),
      hasBalance: article.midpatch.balance,
      parent: article.midpatch.of,
    };
  }
  const latest = latestAddendum(addenda);
  if (latest) {
    return {
      kind: 'midpatch',
      // Its own article when published (the notes only summarize it), else its section in the notes
      slug: latest.article ?? article.slug,
      patch: article.patch,
      at: latest.seenAt,
      ...(latest.article ? {} : { anchor: headingId(latest.title.replace(/\s+/g, ' ').trim()) }),
      heading: latest.heading,
      monthDay: addendumMonthDay(latest.heading),
      hasBalance: TABLE_DIVIDER.test(latest.body),
      parent: article.slug,
    };
  }
  return { kind: 'patch', slug: article.slug, patch: article.patch, at: `${article.publishedAt.slice(0, 10)}T00:00:00.000Z` };
}

/** slug → ISO time the reader last opened that article. */
export type ReadTimes = Record<string, string>;

export function isPatchUpdateUnread(u: PatchUpdate | null, read: ReadTimes, now: number = Date.now()): u is PatchUpdate {
  if (!u) return false;
  const at = Date.parse(u.at);
  if (!Number.isFinite(at) || now - at > PATCH_UPDATE_MAX_MS || at - now > 60_000) return false;
  // Opening the update's own article or the patch notes (their timeline and summary show it) both count
  return ![u.slug, u.parent].some((slug) => slug !== undefined && Date.parse(read[slug] ?? '') >= at);
}

/** Parses the stored read times, dropping anything malformed; keeps the 20 newest. */
export function parseReadTimes(raw: string | null | undefined): ReadTimes {
  try {
    const obj = JSON.parse(raw ?? '{}') as unknown;
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    const entries = Object.entries(obj as Record<string, unknown>).filter(
      (e): e is [string, string] => /^[a-z0-9-]{1,101}$/.test(e[0]) && typeof e[1] === 'string' && Number.isFinite(Date.parse(e[1]))
    );
    return Object.fromEntries(entries.sort((a, b) => b[1].localeCompare(a[1])).slice(0, 20));
  } catch {
    return {};
  }
}

/** Pages where the patch bubble would sit on the controls the reader is using (audit P2-10) */
const NO_AUTO_OPEN_TABS: readonly PageTab[] = ['builder', 'tools', 'rollAcademy'];

/**
 * May the patch update bubble open by itself? Not below 640px (it covered about a quarter of a phone
 * screen), not on a screen under 500px tall (a phone held sideways: it covered half of it), and not on the team builder, tools or Luyện roll pages: there the mascot gets a dot instead.
 */
export function patchBubbleMayAutoOpen(pathname: string, viewportWidth: number, viewportHeight = Infinity): boolean {
  if (viewportWidth < 640 || viewportHeight < 500) return false;
  const tab = parseSitePath(pathname)?.tab;
  return !(tab && NO_AUTO_OPEN_TABS.includes(tab));
}
