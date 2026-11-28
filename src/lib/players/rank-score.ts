/**
 * One number per ladder standing so a player's rank history plots on a single axis.
 * Pure (no DOM, no DB): shared by the Worker/dev API and the profile chart.
 *
 *   Iron IV 0 LP = 0 ... Diamond I 99 LP = 2799, then Master / Grandmaster / Challenger continue
 *   from 2800 + LP (the apex tiers share one open-ended LP ladder).
 */

export const SUB_MASTER_TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND'] as const;
export const APEX_TIERS = ['MASTER', 'GRANDMASTER', 'CHALLENGER'] as const;

/** Score where Master begins (7 tiers x 4 divisions x 100 LP). */
export const APEX_BASE = SUB_MASTER_TIERS.length * 400;

const DIVISION_INDEX: Record<string, number> = { IV: 0, III: 1, II: 2, I: 3 };
const DIVISION_BY_INDEX = ['IV', 'III', 'II', 'I'] as const;

export const TIER_LABEL_VI: Record<string, string> = {
  IRON: 'Sắt',
  BRONZE: 'Đồng',
  SILVER: 'Bạc',
  GOLD: 'Vàng',
  PLATINUM: 'Bạch Kim',
  EMERALD: 'Lục Bảo',
  DIAMOND: 'Kim Cương',
  MASTER: 'Cao Thủ',
  GRANDMASTER: 'Đại Cao Thủ',
  CHALLENGER: 'Thách Đấu',
};

export const TIER_LABEL_EN: Record<string, string> = {
  IRON: 'Iron',
  BRONZE: 'Bronze',
  SILVER: 'Silver',
  GOLD: 'Gold',
  PLATINUM: 'Platinum',
  EMERALD: 'Emerald',
  DIAMOND: 'Diamond',
  MASTER: 'Master',
  GRANDMASTER: 'Grandmaster',
  CHALLENGER: 'Challenger',
};

/** One stored standing as served to the profile chart. */
export interface RankHistoryPoint {
  /** Epoch ms */
  t: number;
  tier: string;
  rank: string | null;
  lp: number;
}

export interface RankStanding {
  tier: string;
  /** Division I-IV; empty for Master+ */
  rank?: string | null;
  lp: number;
}

export function isApexTier(tier: string): boolean {
  return (APEX_TIERS as readonly string[]).includes(tier.toUpperCase());
}

/** Plot position of a standing, or null when it cannot be placed (unknown tier / missing division). */
export function rankScore(s: RankStanding): number | null {
  const tier = s.tier.toUpperCase();
  const lp = Number.isFinite(s.lp) ? Math.max(0, s.lp) : 0;
  if (isApexTier(tier)) return APEX_BASE + lp;
  const tierIdx = (SUB_MASTER_TIERS as readonly string[]).indexOf(tier);
  if (tierIdx < 0) return null;
  const div = DIVISION_INDEX[String(s.rank ?? '').toUpperCase()];
  if (div === undefined) return null;
  return tierIdx * 400 + div * 100 + Math.min(lp, 99);
}

/** Division suffix of a display name such as "Kim Cương II" / "Diamond II"; null when absent. */
export function divisionFromTierName(tierName: string | null | undefined): string | null {
  const m = /\b(IV|III|II|I)\s*$/.exec((tierName ?? '').trim());
  return m ? m[1] : null;
}

/** Canonical API tier ("DIAMOND") from a players_cache tier key such as "Diamond". */
export function normalizeTierKey(key: string | null | undefined): string | null {
  const upper = (key ?? '').trim().toUpperCase();
  if (!upper) return null;
  return upper in TIER_LABEL_EN ? upper : null;
}

/**
 * Axis label for a score: division plus LP into it ("Kim Cương II 50") under Master, plain LP above it.
 * `tierLabel` maps an API tier to the display language, `lpUnit` is the LP word of that language.
 */
export function describeScore(score: number, tierLabel: (tier: string) => string, lpUnit = 'LP'): string {
  if (score >= APEX_BASE) return `${Math.round(score - APEX_BASE)} ${lpUnit}`;
  const tierIdx = Math.min(SUB_MASTER_TIERS.length - 1, Math.max(0, Math.floor(score / 400)));
  const div = DIVISION_BY_INDEX[Math.min(3, Math.max(0, Math.floor((score % 400) / 100)))];
  const lp = Math.round(score % 100);
  return `${tierLabel(SUB_MASTER_TIERS[tierIdx])} ${div}${lp > 0 ? ` ${lp}` : ''}`;
}
