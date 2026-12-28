/**
 * A comp's detail blocks (starRates, bisDeltas, itemDeltas with holders, analysedBoards) from the per-day
 * detail totals of every match in the read window (src/lib/stats/comp-day-details.ts), with the same rules
 * as the newest-boards computation in meta-engine computeCompMetrics: the 10 most fielded units (ties to the
 * pricier one), their 4 most played builds, the 12 most used items plus up to 6 rarer ones that clearly lift
 * the comp, who wears each listed item, and every emblem worn often enough (emblem-use.ts).
 */
import { champById } from '../../data/gameData';
import type { CompDetailTotals } from '../stats/comp-day-details';
import type { EmblemUse, ItemComboStat, ItemHolder, UnitStarStat } from '../../types/tft';
import { emblemUseFromTotals } from './emblem-use';
import { itemHolders } from './item-holders';
import { isFullBuild, topBuilds } from '../three-slot-items';

/** Below this many boards on its own server, a comp borrows the pooled (GLOBAL) details */
export const DETAIL_MIN_BOARDS = 150;
/** Same floor as meta-engine ITEM_BOOST_MIN_GAMES for the "rarer item that lifts the comp" list */
const ITEM_BOOST_MIN_GAMES = 6;

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

export interface DetailBlocks {
  analysedBoards: number;
  starRates: Record<string, UnitStarStat[]>;
  bisDeltas: Record<string, ItemComboStat[]>;
  itemDeltas: Array<{ itemId: string; games: number; avgPlace: number; placeDelta: number; holders: ItemHolder[] }>;
  /**
   * Always present, undefined when not measured: blocks are spread over a comp (`{ ...comp, ...blocks }`), and a
   * missing key would leave the comp's own emblemUse in place, e.g. a server sample's numbers under the
   * "Số liệu toàn cầu" label of borrowed GLOBAL blocks.
   */
  emblemUse: EmblemUse[] | undefined;
}

export function detailBlocksFromTotals(t: CompDetailTotals): DetailBlocks {
  const boards = t.boards;
  const avgPlace = boards > 0 ? round2(t.placeSum / boards) : 4.5;

  // Unit fielded count = its boards over every star level
  const unitCount = new Map<string, number>();
  for (const [unit, byStar] of t.stars) unitCount.set(unit, [...byStar.values()].reduce((a, [g]) => a + g, 0));
  const topUnits = [...unitCount.entries()]
    .sort((a, b) => {
      const ca = champById.get(a[0])?.cost ?? 1;
      const cb = champById.get(b[0])?.cost ?? 1;
      return b[1] * 10 + cb - (a[1] * 10 + ca);
    })
    .slice(0, 10);

  const starRates: Record<string, UnitStarStat[]> = {};
  const bisDeltas: Record<string, ItemComboStat[]> = {};
  for (const [unit, count] of topUnits) {
    const total = Math.max(1, count);
    const byStar = t.stars.get(unit) ?? new Map<number, [number, number]>();
    const stars = ([1, 2, 3] as const)
      .map((st) => {
        const v = byStar.get(st);
        if (!v || v[0] === 0) return null;
        return { stars: st, rate: round1((v[0] / total) * 100), avgPlace: round2(v[1] / v[0]) };
      })
      .filter((x): x is UnitStarStat => Boolean(x));
    if (stars.length > 0) starRates[unit] = stars;

    // Builds of 2+ items, or Thief's Gloves alone (single items are stored for the holder / item reads only)
    const combos = [...(t.combos.get(unit) ?? new Map<string, [number, number]>()).entries()]
      .filter(([key]) => key.includes('+') || isFullBuild([key]))
      .map(([key, [g, p]]) => {
        const cAvg = round2(p / g);
        return { items: key.split('+'), games: g, avgPlace: cAvg, placeDelta: round2(cAvg - avgPlace) };
      })
      .sort((a, b) => b.games - a.games || a.avgPlace - b.avgPlace);
    if (combos.length > 0) bisDeltas[unit] = topBuilds(combos, 4);
  }

  const allItems = [...t.items.entries()]
    .map(([itemId, [g, p]]) => {
      const iAvg = round2(p / g);
      return { itemId, games: g, avgPlace: iAvg, placeDelta: round2(iAvg - avgPlace) };
    })
    .sort((a, b) => b.games - a.games || a.placeDelta - b.placeDelta);
  const minBoost = Math.max(ITEM_BOOST_MIN_GAMES, Math.round(boards * 0.03));
  const boosts = allItems
    .slice(12)
    .filter((d) => d.games >= minBoost && d.placeDelta <= -0.2)
    .sort((a, b) => a.placeDelta - b.placeDelta)
    .slice(0, 6);
  // itemHolders counts boards per holder: give it each unit's item counts as array lengths
  const holderBoards = new Map<string, { singleItemsMap: Map<string, number[]> }>();
  for (const [unit, items] of t.held) {
    holderBoards.set(unit, { singleItemsMap: new Map([...items.entries()].map(([iid, g]) => [iid, new Array<number>(g)])) });
  }
  const itemDeltas = [...allItems.slice(0, 12), ...boosts].map((d) => ({ ...d, holders: itemHolders(holderBoards, d.itemId, d.games) }));

  return { analysedBoards: boards, starRates, bisDeltas, itemDeltas, emblemUse: emblemUseFromTotals(t) };
}
