/**
 * Spot check pivots (/tools, audit 10/12/2026 P2-19): how close a comp is to what the player holds, and
 * which held champion should carry a slam. Shared by the Worker heuristic (production) and the Vite dev
 * server's deterministic fallback, so both show the same numbers.
 *
 * The match % used to be the raw ranking score clamped to 35–99: from three components on, every line
 * read 99%. A share of what the player holds alone still reads ~99% for every comp when the player holds
 * only components (every comp uses a Sword or a Rod). So the % is the smaller of two shares:
 * - how much of what the player holds the comp uses (champions, possible slams, components), and
 * - how much of the comp the player already has (its champions and the components of its items).
 */
import type { MetaComp, TftItem } from '../../types/tft';

export const PIVOT_CHAMP_POINTS = 28;
export const PIVOT_SLAM_POINTS = 18;
export const PIVOT_COMPONENT_POINTS = 9;

export interface SpotHolding {
  /** Champions on board / bench (known apiNames only) */
  champs: ReadonlySet<string>;
  /** Completed items the held components can make right now */
  slams: ReadonlySet<string>;
  /** Held components, duplicates kept */
  components: readonly string[];
}

export interface PivotFit {
  /** Ranking points before any tier bonus: champions 28, slams 18, components 9 */
  baseScore: number;
  /** Held components this comp's items use */
  compMatches: number;
  /** 0–99: min(share of the holding the comp uses, share of the comp the player holds) */
  matchScore: number;
}

export function pivotFit(comp: Pick<MetaComp, 'units'>, held: SpotHolding, itemMap: ReadonlyMap<string, TftItem>): PivotFit {
  let baseScore = 0;
  const needed: string[] = [];
  const champsUsed = new Set<string>();
  const slamsUsed = new Set<string>();
  for (const u of comp.units) {
    if (held.champs.has(u.champId)) {
      baseScore += PIVOT_CHAMP_POINTS;
      champsUsed.add(u.champId);
    }
    for (const iid of u.items) {
      const it = itemMap.get(iid);
      if (it?.composition.length === 2) needed.push(...it.composition);
      if (held.slams.has(iid)) {
        baseScore += PIVOT_SLAM_POINTS;
        slamsUsed.add(iid);
      }
    }
  }
  const pool = [...held.components];
  let compMatches = 0;
  for (const rc of needed) {
    const idx = pool.indexOf(rc);
    if (idx >= 0) {
      compMatches += 1;
      pool.splice(idx, 1);
    }
  }
  baseScore += compMatches * PIVOT_COMPONENT_POINTS;

  const holding =
    held.champs.size * PIVOT_CHAMP_POINTS + held.slams.size * PIVOT_SLAM_POINTS + held.components.length * PIVOT_COMPONENT_POINTS;
  const usedOfHolding =
    champsUsed.size * PIVOT_CHAMP_POINTS + slamsUsed.size * PIVOT_SLAM_POINTS + compMatches * PIVOT_COMPONENT_POINTS;
  // The comp side counts champions and components only: a slam is two components already counted
  const compNeeds = comp.units.length * PIVOT_CHAMP_POINTS + needed.length * PIVOT_COMPONENT_POINTS;
  const usedOfComp = champsUsed.size * PIVOT_CHAMP_POINTS + compMatches * PIVOT_COMPONENT_POINTS;
  const share = holding > 0 && compNeeds > 0 ? Math.min(usedOfHolding / holding, usedOfComp / compNeeds) : 0;
  return { baseScore, compMatches, matchScore: Math.min(99, Math.max(0, Math.round(share * 100))) };
}

/**
 * The held champion that carries `itemApiName` in the first of `pivots` that gives it to one, so each
 * slam goes to its own carrier instead of every slam to the most expensive held champion. Null when no
 * held champion carries it in those comps (the caller keeps its own fallback).
 */
export function slamHolderChampId(
  itemApiName: string,
  pivots: ReadonlyArray<Pick<MetaComp, 'units'>>,
  heldChamps: ReadonlySet<string>
): string | null {
  for (const comp of pivots) {
    const unit = comp.units.find((u) => heldChamps.has(u.champId) && u.items.includes(itemApiName));
    if (unit) return unit.champId;
  }
  return null;
}
