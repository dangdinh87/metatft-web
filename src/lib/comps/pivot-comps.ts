/**
 * Which comps a player can move to from this one: the ones that reuse the most of what is already built. Finished items
 * decide it, units follow: items cannot be taken apart again, units can be sold.
 *
 * Shared units alone (nearest-comps.ts) gave the S+ comp Ngoại Đạo Qiyana one answer, a D comp at 5.08 (01/01/2027).
 * Counting items too, every comp of the VN2 list that day had three, none under tier B.
 */
import { champById, itemById, resolveCanonicalItemId } from '../../data/gameData';
import type { BoardUnit, MetaComp, TierRank } from '../../types/tft';

/** Worth moving to: nobody leaves a comp for a tier C one */
const GOOD_TIERS: ReadonlySet<TierRank> = new Set<TierRank>(['S+', 'S', 'A', 'B']);
/** A unit counts 1, an item half */
const ITEM_WEIGHT = 0.5;
/** Two units and three items, or seven items: less is a fresh start, not a pivot */
const MIN_SCORE = 3.5;

export interface PivotComp {
  comp: MetaComp;
  /** Units of this comp the other one fields too, in this comp's order */
  units: string[];
  /** Finished items built here that the other comp's holders also use; one entry per copy */
  items: string[];
}

const unitIds = (units: readonly BoardUnit[]): string[] =>
  [...new Set(units.map((u) => u.champId))].filter((id) => champById.has(id) && !champById.get(id)!.isSummon);

/** Items of the real holders. An emblem belongs to its comp: it is not reused elsewhere */
const holderItems = (comp: Pick<MetaComp, 'units'>): string[] =>
  comp.units
    .filter((u) => u.items.length >= 2)
    .flatMap((u) => u.items.map(resolveCanonicalItemId))
    .filter((id) => itemById.has(id) && itemById.get(id)!.category !== 'emblem');

/** Copies matter: two Infinity Edges here meet one there → one shared */
function sharedCopies(mine: readonly string[], theirs: readonly string[]): string[] {
  const left = [...theirs];
  return mine.filter((id) => {
    const at = left.indexOf(id);
    if (at < 0) return false;
    left.splice(at, 1);
    return true;
  });
}

/** `boardOf` = the lineup a comp shows first (comp-default-board.ts): the units compared are the ones on screen */
export function pivotComps(comp: MetaComp, comps: readonly MetaComp[], boardOf: (c: MetaComp) => readonly BoardUnit[], limit = 3): PivotComp[] {
  const mine = unitIds(boardOf(comp));
  const items = holderItems(comp);
  return comps
    .filter((c) => c.id !== comp.id && !c.offbeat && !c.lowSample && (c.gamesSampled ?? 0) > 0 && GOOD_TIERS.has(c.tier))
    .map((other) => {
      const theirs = new Set(unitIds(boardOf(other)));
      const units = mine.filter((id) => theirs.has(id));
      const shared = sharedCopies(items, holderItems(other));
      return { comp: other, units, items: shared, score: units.length + shared.length * ITEM_WEIGHT };
    })
    .filter((p) => p.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || a.comp.avgPlace - b.comp.avgPlace)
    .slice(0, limit)
    .map(({ comp: to, units, items: shared }) => ({ comp: to, units, items: shared }));
}
