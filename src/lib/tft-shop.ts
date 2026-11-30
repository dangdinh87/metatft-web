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

/** Copies of each unit in the shared pool, by cost (cost-7 unlock rewards are not in the pool). */
export const POOL_SIZE_BY_COST: Readonly<Record<number, number>> = {
  1: 30,
  2: 25,
  3: 18,
  4: 10,
  5: 9,
};
