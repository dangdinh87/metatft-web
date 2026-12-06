/**
 * "Good items for this role": pools the stored per-champion item stats (unit_items insight rows) of every
 * champion sharing a role, so a champion with too few games of its own still gets flex items backed by
 * real matches. Pure: the store reads the rows, this only weighs them.
 *
 * Weighting: an item's numbers on one champion count as many times as that champion held it
 * (champion games × pick rate), so a carry seen in thousands of boards outweighs a rare one.
 * No sample size leaves this module (owner rule: never show match counts); the thresholds stay inside.
 */
import type { ItemHolderInsight, RoleItemInsight, UnitItemInsight } from './insights-types';

/** A pooled item must show up on this many different champions of the role… */
export const ROLE_ITEM_MIN_UNITS = 3;
/** …and in about this many boards in total, else it is noise. */
export const ROLE_ITEM_MIN_WEIGHT = 100;
/** Items served per role (the page shows up to six after removing the core build). */
export const ROLE_ITEM_LIMIT = 12;

export interface RoleItemSource {
  /** Games the champion appeared in (the stored row's `games` column). */
  games: number;
  insight: UnitItemInsight;
}

interface Acc {
  weight: number;
  delta: number;
  top4: number;
  units: Set<string>;
}

const round = (n: number, digits: number) => Number(n.toFixed(digits));

export function aggregateRoleItems(sources: readonly RoleItemSource[]): RoleItemInsight | null {
  const acc = new Map<string, Acc>();
  for (const { games, insight } of sources) {
    if (!(games > 0)) continue;
    for (const item of insight.items) {
      const weight = (games * item.pickRate) / 100;
      if (!(weight > 0)) continue;
      const a = acc.get(item.id) ?? { weight: 0, delta: 0, top4: 0, units: new Set<string>() };
      a.weight += weight;
      a.delta += weight * item.placeDelta;
      a.top4 += weight * item.top4Rate;
      a.units.add(insight.unit);
      acc.set(item.id, a);
    }
  }
  const items = [...acc.entries()]
    .filter(([, a]) => a.units.size >= ROLE_ITEM_MIN_UNITS && a.weight >= ROLE_ITEM_MIN_WEIGHT)
    .map(([id, a]) => ({ id, placeDelta: round(a.delta / a.weight, 2), top4Rate: round(a.top4 / a.weight, 1) }))
    .sort((x, y) => x.placeDelta - y.placeDelta)
    .slice(0, ROLE_ITEM_LIMIT);
  return items.length > 0 ? { items } : null;
}

/** A champion counts as a holder of an item once it held it in about this many boards. */
export const ITEM_HOLDER_MIN_BOARDS = 60;
/** Holders served per item. */
export const ITEM_HOLDER_LIMIT = 10;

/**
 * "Champions that do best with this item": from the same stored rows, every champion whose own item
 * stats include `itemId` with enough boards, best placement change first. Pure, no sample sizes out.
 */
export function itemHolders(sources: readonly RoleItemSource[], itemId: string): ItemHolderInsight | null {
  const units = sources
    .flatMap(({ games, insight }) => {
      const item = insight.items.find((i) => i.id === itemId);
      if (!item || !(games > 0) || (games * item.pickRate) / 100 < ITEM_HOLDER_MIN_BOARDS) return [];
      return [{ unit: insight.unit, placeDelta: item.placeDelta, top4Rate: item.top4Rate, pickRate: item.pickRate }];
    })
    .sort((a, b) => a.placeDelta - b.placeDelta)
    .slice(0, ITEM_HOLDER_LIMIT);
  return units.length > 0 ? { units } : null;
}
