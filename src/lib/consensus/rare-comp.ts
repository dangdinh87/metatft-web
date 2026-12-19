/**
 * "Rare" comp: played on fewer than RARE_TIER_RULES.minPick % of boards. One rule for both places that
 * care (owner 14/12/2026, "sếp lung tung khó hiểu"):
 *  - the tier list order: rare comps sort after the played ones in every number sort (MetaCompsPage),
 *    the way other sites leave them off their lists;
 *  - the tier letter, with its own higher bar (minPickTop): a thin comp's average is flattering, since only
 *    players already winning get to finish its board, so it cannot hold S / A (capRareTopTiers, fillSecondTier
 *    in archetype-merge.ts). Measured 19/12/2026 against MetaTFT's clusters (same units, Gold+, 3 days): every
 *    S / A row of ours under 1% of boards sat 0.3–0.6 places better than its cluster (VN2 Cổ Phong Xayah Janna
 *    0.78% 4.25 vs 4.85, Ionic Spark Xayah 0.57% 4.31 vs 4.79; GLOBAL Phi Thường Malzahar Ahri 0.76% 3.74 / 62%
 *    top 4, Ionic Spark Xayah 0.51% 4.16 vs 4.79, True Damage Senna Xayah 0.64% 4.12 vs 4.46), while the 0.5%
 *    bar let them through. MetaTFT's clusters at ≥ 1% of boards top out at 59% top 4.
 * Pure and import-free past the types, so the client bundle can use it.
 */
import type { MetaComp } from '../../types/tft';

export const RARE_TIER_RULES = {
  /** % of boards a comp needs to be listed among the played comps (below it: found by search, pin or link only) */
  minPick: 0.5,
  /** % of boards a comp needs to hold S or A */
  minPickTop: 1,
} as const;

/** Played on fewer than `minPick` % of boards (owner-picked and unobserved comps never count) */
export function isRareComp(
  c: Pick<MetaComp, 'pickRate' | 'curated' | 'gamesSampled'>,
  minPick: number = RARE_TIER_RULES.minPick
): boolean {
  return !c.curated && (c.gamesSampled ?? 0) > 0 && (c.pickRate ?? 0) < minPick;
}
