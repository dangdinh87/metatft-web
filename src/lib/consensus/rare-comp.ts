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
 * Pure (types + the import-free hero-comp-id.ts), so the client bundle can use it.
 */
import type { MetaComp } from '../../types/tft';
import { isHeroCompId } from '../hero-comp-id';

export const RARE_TIER_RULES = {
  /** % of boards a comp needs to be listed among the played comps (below it: found by search, pin or link only) */
  minPick: 0.5,
  /** % of boards a comp needs to hold S or A */
  minPickTop: 1,
  /**
   * % of boards a Hero Augment comp needs to be listed (hero-comp-id.ts). Each is one augment offer on one unit, so
   * it is never a big share: MetaTFT's ten hero clusters sit at 0.14–0.5% (21/12/2026), all listed by them, all
   * hidden by our 0.5% bar. S / A still need minPickTop like every comp.
   */
  minPickHero: 0.1,
} as const;

/** Played on fewer than `minPick` % of boards (owner-picked and unobserved comps never count); listing bar by default */
export function isRareComp(
  c: Pick<MetaComp, 'pickRate' | 'curated' | 'gamesSampled'> & { id?: string },
  minPick: number = isHeroCompId(c.id) ? RARE_TIER_RULES.minPickHero : RARE_TIER_RULES.minPick
): boolean {
  return !c.curated && (c.gamesSampled ?? 0) > 0 && (c.pickRate ?? 0) < minPick;
}

/**
 * Off the tier list unless searched (owner-picked S+ comps always show): too few ranked games to rank, or
 * played on under RARE_TIER_RULES.minPick % of boards, the way MetaTFT leaves those out (owner 14/12/2026: "ẩn
 * hẳn như MetaTFT"; a divider "Ít người chơi" above them read as noise). Emblem Lab lists the same comps, so
 * its "no popular comp uses it" never counts a comp the tier list hides.
 */
export function isThinComp(comp: Pick<MetaComp, 'pickRate' | 'curated' | 'gamesSampled' | 'lowSample' | 'id'>): boolean {
  return (comp.lowSample === true || isRareComp(comp)) && !comp.curated;
}
