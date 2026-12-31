/**
 * The tier list's row order, shared with Emblem Lab so the two list the comps for the same emblems in the same order
 * (owner 21/12/2026: one answer in both places). MetaCompsPage builds every column's sort from these pieces; Emblem
 * Lab sorts its rows with compareItemFit, the "Đồ đang có" order.
 */
import { isRareComp } from '../../lib/consensus/rare-comp';
import type { MetaComp, TierRank } from '../../types/tft';
import { itemFitRank, type CompItemFit } from './comp-item-signals';

/** Best tier first; S+ (the owner's / daily consensus pick) above S */
export const TIER_ORDER: Record<TierRank, number> = { 'S+': -1, S: 0, A: 1, B: 2, C: 3, D: 4 };

/**
 * Trusted comps first, whatever the column: enough ranked games (lowSample last), then the ones played on at least
 * RARE_TIER_RULES.minPick % of boards (isRareComp last). Sorting by pick rate orders the rare ones anyway, so that
 * column skips the second key.
 */
export function trustOrder(a: MetaComp, b: MetaComp, byPickRate = false): number {
  const lowDiff = (a.lowSample ? 1 : 0) - (b.lowSample ? 1 : 0);
  if (lowDiff !== 0 || byPickRate) return lowDiff;
  return (isRareComp(a) ? 1 : 0) - (isRareComp(b) ? 1 : 0);
}

/** The default column: tier, then average place (an S comp at 3.75 never above the S+ pick at 4.01) */
export function tierThenAvgPlace(a: MetaComp, b: MetaComp): number {
  return TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || a.avgPlace - b.avgPlace;
}

/**
 * The "Đồ đang có" order, best first, as the tier list shows it with no pin, search or reversed column: the fit
 * (more of the picked emblems, then Rất hợp, Hợp, Tạm, each by score: itemFitRank), then trustOrder, then tier and
 * average place. Comps equal on all of it keep the order they come in (Array.prototype.sort is stable), so sort them in the tier list's own order.
 */
export function compareItemFit(a: MetaComp, b: MetaComp, fits: ReadonlyMap<string, CompItemFit>): number {
  return itemFitRank(fits.get(b.id)) - itemFitRank(fits.get(a.id)) || trustOrder(a, b) || tierThenAvgPlace(a, b);
}
