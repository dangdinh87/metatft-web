/**
 * A tier list view whose numbers stopped rebuilding (audit 10/12/2026 P1-6: GLOBAL · Đại Cao Thủ stood
 * still 6.8 days because its 17 s D1 scan kept failing, while the page only said "Cập nhật 7 ngày trước").
 * Pure, so the rule is tested (scripts/test-stale-tier-build.ts).
 */
import type { RankFilter } from '../Navbar';

/** Older than this, the view's numbers are called out as stale. Rebuilds run hourly to daily. */
export const STALE_BUILD_MS = 48 * 60 * 60 * 1000;

/** True when `builtAt` (ISO) is known and older than `maxAgeMs`. Unknown age is never "stale". */
export function isStaleBuild(builtAt: string | null | undefined, now: number, maxAgeMs = STALE_BUILD_MS): boolean {
  if (!builtAt) return false;
  const t = Date.parse(builtAt);
  return Number.isFinite(t) && now - t > maxAgeMs;
}

/** The top ranks GLOBAL builds by scanning every server (the slow query); a stale one offers Master+ instead. */
const SLOW_TOP_RANKS: ReadonlySet<string> = new Set(['GRANDMASTER', 'CHALLENGER']);

/**
 * The rank to offer when this view's build is stale: Master+ for GLOBAL Grandmaster+ / Challenger (built
 * from far more games, so it keeps rebuilding), otherwise none.
 */
export function staleViewFallbackRank(region: string, rank: string | undefined): RankFilter | null {
  return region === 'GLOBAL' && SLOW_TOP_RANKS.has(String(rank ?? '').toUpperCase()) ? 'MASTER' : null;
}
