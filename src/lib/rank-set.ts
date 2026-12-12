/**
 * Free rank selections ("chỉ Kim Cương và Vàng"): a set of ladder levels (RANK_LEVEL, 1 = Iron … 10 = Challenger).
 *
 * Owner 12/12/2026: "cần select được hạng tôi muốn chứ". Stats are precomputed per "<tier> and above" bracket;
 * a set that runs from its lowest tier up to Challenger IS such a bracket and is served from it. Any other set
 * reuses the bracket of its lowest tier for the comp list and details, and the headline numbers + tiers are
 * recomputed for exactly those levels from comp_day_stats (meta-engine applyRankSetHeadline).
 *
 * Shared by the API (worker / dev server), the edge-cache key and the client.
 */
import { RANK_LEVEL, type RankBracket } from './rank-brackets';

export const LADDER: readonly string[] = [
  'IRON',
  'BRONZE',
  'SILVER',
  'GOLD',
  'PLATINUM',
  'EMERALD',
  'DIAMOND',
  'MASTER',
  'GRANDMASTER',
  'CHALLENGER',
];
const TOP_LEVEL = RANK_LEVEL.CHALLENGER;

/** "4,7" / "GOLD,DIAMOND" (any order, repeats, spaces) → sorted unique levels; null when nothing valid */
export function parseRankSet(raw?: string | null): number[] | null {
  if (!raw) return null;
  const levels = new Set<number>();
  for (const part of String(raw).split(/[\s,.]+/)) {
    if (!part) continue;
    const n = /^\d+$/.test(part) ? Number(part) : RANK_LEVEL[part.toUpperCase()];
    if (Number.isInteger(n) && n >= 1 && n <= TOP_LEVEL) levels.add(n);
  }
  return levels.size > 0 ? [...levels].sort((a, b) => a - b) : null;
}

/** Canonical form of a set ("4,7"): sorted, unique */
export function rankSetParam(levels: readonly number[]): string {
  return [...new Set(levels)].sort((a, b) => a - b).join(',');
}

/** True when the set is "<its lowest tier> and above" (served by a precomputed bracket) */
export function isBracketSet(levels: readonly number[]): boolean {
  const lo = Math.min(...levels);
  return levels.length === TOP_LEVEL - lo + 1;
}

/** Precomputed bracket starting at a level (Platinum+ is the default ALL bracket, no PLATINUM bracket) */
export function bracketForFloor(level: number): RankBracket {
  if (level === RANK_LEVEL.PLATINUM) return 'ALL';
  return (LADDER[level - 1] ?? 'ALL') as RankBracket;
}

/** Ladder tier key of a level ('GOLD') */
export function tierOfLevel(level: number): string {
  return LADDER[level - 1] ?? 'PLATINUM';
}

/** Client rank-filter value of a free pick: `RANKS:4,7` (the URL carries it as `?ranks=4,7`) */
export const RANKS_PREFIX = 'RANKS:';

/** Levels of a `RANKS:4,7` filter value, else null */
export function rankSetOfFilter(filter?: string | null): number[] | null {
  const v = String(filter || '');
  return v.toUpperCase().startsWith(RANKS_PREFIX) ? parseRankSet(v.slice(RANKS_PREFIX.length)) : null;
}

/**
 * API query for a rank filter value: `tier` (AUTO = default, dropped by callers) and, for a free pick that is
 * not a plain bracket, `ranks`. Endpoints without free picks (entity stats, insights) read `tier` alone,
 * i.e. the bracket of the pick's lowest tier.
 */
export function rankQuery(filter?: string | null): { tier: string; ranks?: string } {
  const set = rankSetOfFilter(filter);
  if (!set) return { tier: (filter || 'AUTO').toUpperCase() };
  const b = bracketForFloor(set[0]);
  const tier = b === 'ALL' ? 'AUTO' : b;
  return isBracketSet(set) ? { tier } : { tier, ranks: rankSetParam(set) };
}

/** Filter value for a set of levels: the plain bracket value when it is "<tier> and above", else RANKS:… */
export function filterForRankSet(levels: readonly number[]): string {
  const set = [...new Set(levels)].sort((a, b) => a - b);
  if (set.length === 0) return 'AUTO';
  if (isBracketSet(set)) {
    const b = bracketForFloor(set[0]);
    return b === 'ALL' ? 'AUTO' : b;
  }
  return `${RANKS_PREFIX}${rankSetParam(set)}`;
}
