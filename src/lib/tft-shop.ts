/**
 * Shop odds and champion pool sizes: one table for the Team Builder and the roll-odds tool, so the two
 * pages can never disagree again (they did: the builder still had older level 8–9 odds).
 * Values for patch 19.1 (Set 19), matching the public Set 19 shop-odds tables; levels 3–10.
 */
export type ShopOdds = readonly [number, number, number, number, number];

/** Percent chance per shop slot of a 1/2/3/4/5-cost unit, by player level. */
export const SHOP_ODDS_BY_LEVEL: Readonly<Record<number, ShopOdds>> = {
  3: [75, 25, 0, 0, 0],
  4: [55, 30, 15, 0, 0],
  5: [45, 33, 20, 2, 0],
  6: [30, 40, 25, 5, 0],
  7: [19, 30, 40, 10, 1],
  8: [15, 20, 32, 30, 3],
  9: [10, 17, 25, 33, 15],
  10: [5, 10, 20, 40, 25],
};

/** Copies of each unit in the shared pool, by shop tier (see `shopTier` for units that cost more than 5). */
export const POOL_SIZE_BY_COST: Readonly<Record<number, number>> = {
  1: 30,
  2: 25,
  3: 18,
  4: 10,
  5: 9,
};

/**
 * The shop tier a unit rolls in: its cost, with every unit above 5 gold in the 5-cost tier. Riot, 19.1
 * patch notes (Unlockable Champions): "units above 5 gold still count as Legendary (gold shop border)
 * units and have the same unit pool sizes (9 for Legendary units)". So a 7-gold unlock uses the 5-cost
 * slot odds and a pool of 9, shared by the players who unlocked it.
 */
export function shopTier(cost: number): number {
  return Math.min(5, Math.max(1, Math.floor(cost)));
}

/**
 * XP needed to go from a level to the next. 19.1 notes: "XP cost from level 7 to 8: 56 → 60"; the other
 * steps are unchanged from the previous set (8 → 9 and 9 → 10: 68). One XP purchase: 4 gold for 4 XP.
 */
export const XP_TO_NEXT_LEVEL: Readonly<Partial<Record<number, number>>> = { 3: 6, 4: 10, 5: 20, 6: 36, 7: 60, 8: 68, 9: 68 };
export const XP_PURCHASE = { gold: 4, xp: 4 } as const;

/** Gold to reach `level + 1` from `currentXp` into `level` with XP purchases only; null at the top level. */
export function goldToLevelUp(level: number, currentXp: number): number | null {
  const need = XP_TO_NEXT_LEVEL[level];
  if (need === undefined) return null;
  const missing = Math.max(0, need - Math.max(0, Math.floor(currentXp)));
  return Math.ceil(missing / XP_PURCHASE.xp) * XP_PURCHASE.gold;
}
