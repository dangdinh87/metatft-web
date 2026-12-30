/**
 * "Exodia": the players' word for a level 9 board stacked with 5- and 7-cost units, played for each unit's own strength
 * instead of a big trait. The row badge, the playstyle filter, the search ("exodia", "exo") and Choncc all ask here.
 *
 * Three conditions, checked on 57,600 boards and the comps other sites list as Exodia (30/12/2026: Zeri, Nidalee,
 * Aphelios max cap):
 *  - the comp goes to level 9 (its "Fast 9" label, read off its boards);
 *  - at least EXODIA_MIN_UNITS of its units cost 5 or more (it was 3 in the search, which called Pentakill Mordekaiser
 *    and Ionic Spark Xayah Exodia);
 *  - its main carry is one of them. Cổ Phong Xayah fields four, around a 4-cost carry and her trait: no site calls it one.
 */
import { champById } from '../data/gameData';
import type { MetaComp } from '../types/tft';
import { realCarryId } from './clustering/comp-real-carry';

export const EXODIA_MIN_UNITS = 4;
const HIGH_COST = 5;

const isHighCost = (champId: string): boolean => (champById.get(champId)?.cost ?? 0) >= HIGH_COST;

/** The comp's units that cost 5 or 7, each once */
export function highCostUnits(comp: Pick<MetaComp, 'units'>): string[] {
  return [...new Set(comp.units.map((u) => u.champId))].filter(isHighCost);
}

export function isExodiaComp(comp: Pick<MetaComp, 'units' | 'bisDeltas' | 'playstyle'>): boolean {
  if (comp.playstyle !== 'Fast 9' || highCostUnits(comp).length < EXODIA_MIN_UNITS) return false;
  const carry = realCarryId(comp);
  return carry !== undefined && isHighCost(carry);
}
