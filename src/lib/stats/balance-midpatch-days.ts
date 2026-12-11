/**
 * Days of the balance mid-patches (Riot's B/C patches that change numbers, not bug-fix-only ones), for the
 * tier list's recency weight (comp-day-aggregates.ts BALANCE_DECAY). Riot's set-19 match payload carries no
 * game version, so the boards cannot tell a mid-patch apart; the news cron already turns every mid-patch
 * section of the Riot notes into its own article (midpatch-article.ts) with `midpatch.balance` and the date
 * it covers. Those articles are the source.
 */
import type { ArticleMeta } from '../../content/articles/article-types';
import type { DbAdapter } from '../db/adapter';

const DAY_MS = 86_400_000;
/** Newest published articles read: mid-patches older than the 7-day window no longer matter */
const ARTICLES_READ = 40;

/** UTC day number of an article's "YYYY-MM-DD" date, or null */
function dayOf(date: string | undefined): number | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.floor(ms / DAY_MS) : null;
}

/** Sorted, distinct days of the balance mid-patch articles among `metas` (pure) */
export function balanceMidpatchDays(metas: ReadonlyArray<Pick<ArticleMeta, 'midpatch' | 'coversDate' | 'publishedAt'>>): number[] {
  const days = new Set<number>();
  for (const m of metas) {
    if (!m.midpatch?.balance) continue;
    const d = dayOf(m.coversDate) ?? dayOf(m.publishedAt);
    if (d !== null) days.add(d);
  }
  return [...days].sort((a, b) => a - b);
}

/** Reads the newest published auto articles; throws on a D1 error (the caller decides) */
export async function readBalanceMidpatchDays(db: DbAdapter): Promise<number[]> {
  const rows = await db.queryAll<{ meta_json: string | null }>(
    `SELECT meta_json FROM auto_articles WHERE status = 'published' ORDER BY published_at DESC LIMIT ?`,
    [ARTICLES_READ]
  );
  const metas: ArticleMeta[] = [];
  for (const r of rows) {
    try {
      if (r.meta_json) metas.push(JSON.parse(r.meta_json) as ArticleMeta);
    } catch {
      // one unreadable row: skip it, the others still give their days
    }
  }
  return balanceMidpatchDays(metas);
}
