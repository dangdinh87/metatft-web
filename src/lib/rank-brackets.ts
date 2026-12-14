/**
 * Rank brackets shared by the crawler, the analytics rebuild, the API and the UI.
 *
 * Every stored match carries a rank level (the ladder tier of the player whose history led us to it —
 * matchmaking groups similar MMR, so it approximates the lobby). Stats are precomputed per bracket
 * ("<tier> and above"), and the UI's rank selector picks one.
 */

export const RANK_LEVEL: Record<string, number> = {
  IRON: 1,
  BRONZE: 2,
  SILVER: 3,
  GOLD: 4,
  PLATINUM: 5,
  EMERALD: 6,
  DIAMOND: 7,
  MASTER: 8,
  GRANDMASTER: 9,
  CHALLENGER: 10,
};

/**
 * Precomputed brackets: every ladder tier "and above" (Challenger alone at the top), plus ALL.
 * ALL is the default (site-wide tier list, SEO).
 *
 * Owner 12/12/2026: "rank chỉ lấy từ bạch kim trở lên" → "vẫn cho show hết list, mặc định select từ bạch kim tới
 * thách đấu". ALL (the default) = Platinum and above (BRACKET_MIN_LEVEL); IRON = every rank (what ALL was before);
 * no PLATINUM bracket (same games as ALL: `?tier=PLATINUM` falls back to ALL in parseRankBracket).
 * Owner 14/12/2026: "default từ vàng trở lên" → ALL = Gold and above; GOLD is no bracket of its own any more
 * (`?tier=GOLD` = ALL) and PLATINUM is back as a bracket.
 */
export type RankBracket =
  | 'ALL'
  | 'IRON'
  | 'BRONZE'
  | 'SILVER'
  | 'GOLD'
  | 'PLATINUM'
  | 'EMERALD'
  | 'DIAMOND'
  | 'MASTER'
  | 'GRANDMASTER'
  | 'CHALLENGER';

export const RANK_BRACKETS: readonly RankBracket[] = [
  'ALL',
  'IRON',
  'BRONZE',
  'SILVER',
  'PLATINUM',
  'EMERALD',
  'DIAMOND',
  'MASTER',
  'GRANDMASTER',
  'CHALLENGER',
];

export const DEFAULT_RANK_BRACKET: RankBracket = 'ALL';

export const BRACKET_MIN_LEVEL: Record<RankBracket, number> = {
  ALL: RANK_LEVEL.GOLD,
  IRON: RANK_LEVEL.IRON,
  BRONZE: RANK_LEVEL.BRONZE,
  SILVER: RANK_LEVEL.SILVER,
  GOLD: RANK_LEVEL.GOLD,
  PLATINUM: RANK_LEVEL.PLATINUM,
  EMERALD: RANK_LEVEL.EMERALD,
  DIAMOND: RANK_LEVEL.DIAMOND,
  MASTER: RANK_LEVEL.MASTER,
  GRANDMASTER: RANK_LEVEL.GRANDMASTER,
  CHALLENGER: RANK_LEVEL.CHALLENGER,
};

/** URL / API `tier` value → bracket. AUTO, GOLD and unknown values mean ALL (Gold+). */
export function parseRankBracket(raw?: string | null): RankBracket {
  const v = String(raw || '').trim().toUpperCase();
  if ((RANK_BRACKETS as readonly string[]).includes(v)) return v as RankBracket;
  return DEFAULT_RANK_BRACKET;
}

export function rankLevelOf(tier?: string | null): number | null {
  if (!tier) return null;
  return RANK_LEVEL[String(tier).toUpperCase()] ?? null;
}
