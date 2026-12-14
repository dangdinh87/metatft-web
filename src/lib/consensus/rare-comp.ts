/**
 * "Rare" comp: played on fewer than RARE_TIER_RULES.minPick % of boards. One rule for both places that
 * care (owner 14/12/2026, "sếp lung tung khó hiểu"):
 *  - the tier letter: a rare comp's average is flattering (only players already winning finish its board),
 *    so it cannot hold S / A (capRareTopTiers, archetype-merge.ts);
 *  - the tier list order: rare comps sort after the played ones in every number sort (MetaCompsPage),
 *    the way other sites leave them off their lists.
 * Pure and import-free past the types, so the client bundle can use it.
 */
import type { MetaComp } from '../../types/tft';

export const RARE_TIER_RULES = {
  /** % of boards a comp needs to hold S or A, and to be listed among the played comps */
  minPick: 0.5,
} as const;

/** Played on fewer than RARE_TIER_RULES.minPick % of boards (owner-picked and unobserved comps never count) */
export function isRareComp(c: Pick<MetaComp, 'pickRate' | 'curated' | 'gamesSampled'>): boolean {
  return !c.curated && (c.gamesSampled ?? 0) > 0 && (c.pickRate ?? 0) < RARE_TIER_RULES.minPick;
}
