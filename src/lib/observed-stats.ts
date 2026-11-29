import { tftData } from '../data/gameData';
import type { MetaComp } from '../types/tft';

/**
 * A comp's numbers (avg place, rates, histogram, deltas) are observations only when ranked boards
 * sit behind it. Seeded guides carry `gamesSampled: 0`: show a dash, never their placeholder values.
 */
export function hasObservedSample(comp: Pick<MetaComp, 'gamesSampled'>): boolean {
  return (comp.gamesSampled ?? 0) > 0;
}

/**
 * The avgPlace / tier / rates bundled with a champion or item are observations only for a finished
 * set. A provisional dataset (Set 19 before official data) carries a neutral baseline instead, which
 * no page may show: real numbers come from the live stats API.
 */
export function bundledStatsObserved(): boolean {
  // Provisional sets show their bundled PBE numbers when the owner opted in (pbeStats)
  return !tftData.provisional || tftData.pbeStats === true;
}
