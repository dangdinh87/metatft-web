/**
 * Ranking of the two item groups a player is offered instead of building: artifacts (Tạo tác) and radiant items
 * (Đồ Ánh Sáng). Pure: the page's loader (special-items-client.ts) feeds it the item answers of the six servers.
 *
 * One server's answer holds its newest 2,000 matches, where most of these items sit on 60 to 200 boards: too few to
 * rank by average place (one board moves it, and the spread between two honest items is about 0.3 place). So:
 *  1. the six servers are added up (each has its own matches, nothing is counted twice; the "all servers" answer is a
 *     sample of the same matches and is left out);
 *  2. under MIN_GRADED_GAMES boards an item gets no tier at all, whatever its average says;
 *  3. every other average is pulled toward the group's middle by how few boards it has (n / (n + PRIOR_GAMES)), and the
 *     tier is read off that pulled value. The average shown on the page stays the real one.
 *
 * PRIOR_GAMES is measured, not picked: the spread of single results over the real spread between items
 * (method of moments, six servers, 29/12/2026: artifacts 74, radiants 236). Radiants differ far less from each other
 * than artifacts, so their tier steps are closer together too (CUT_SCALE).
 */
import type { EntityStatRow, TierRank } from '../../types/tft';

export type SpecialItemKind = 'artifact' | 'radiant';
/** No S+ here: that letter stands for the comps several sites agree on */
export type ItemTier = Exclude<TierRank, 'S+'>;

export const MIN_GRADED_GAMES = 150;
export const PRIOR_GAMES: Record<SpecialItemKind, number> = { artifact: 75, radiant: 235 };
/** The site's own tier steps (place-tier.ts: −0.45 / −0.15 / +0.12 / +0.38), scaled to how far apart the group lies */
export const TIER_CUTS: Record<SpecialItemKind, readonly [number, number, number, number]> = {
  artifact: [-0.34, -0.11, 0.09, 0.285],
  radiant: [-0.2, -0.07, 0.055, 0.17],
};

/** A holder is named from this many boards, on two servers at least: one server's habit is not advice */
export const MIN_HOLDER_GAMES = 30;
export const MIN_HOLDER_SERVERS = 2;
/** What the server pulled each pair's average by (PAIR_PRIOR_GAMES in lib/clustering/meta-engine.ts; the test compares them) */
export const SERVER_PAIR_PRIOR = 20;
const HOLDER_PRIOR = 20;
/** A server that does not list the pair had it rarer, or worse: each one missing counts as this many average boards */
const MISSING_SERVER_GAMES = 10;
export const MAX_HOLDERS = 4;

/** Never among the choices of an artifact round: given by a trait or bound to one champion, so not ranked with the rest */
export const LOCKED_ARTIFACTS: readonly string[] = [
  'DA_Heavenscale19_HeavenlyPrayer',
  'DA_Heavenscale19_DangerousItem',
  'DA_Bard19_UniqueItem',
];
/** In the radiant list of the data, but a chest you open, not an item to hold */
const NOT_AN_ITEM = new Set(['DA_RadiantLuckyItemChest']);

export interface SpecialItemHolder {
  id: string;
  games: number;
  avgPlace: number;
}

export interface SpecialItemStat {
  id: string;
  games: number;
  /** null: not one board */
  avgPlace: number | null;
  top4Rate: number | null;
  winRate: number | null;
  /** Share of 1st..8th place, % */
  placeHist: number[];
  /** null: too few boards to grade */
  tier: ItemTier | null;
  /** Average place against the group's middle after the pull; what the list is ordered by */
  score: number | null;
  /** Champions that place better with it than its average holder; empty when none has enough boards */
  holders: SpecialItemHolder[];
}

export interface SpecialItemTiers {
  graded: Record<ItemTier, SpecialItemStat[]>;
  /** Too few boards, most played first */
  thin: SpecialItemStat[];
  /** The group's middle, on the average-place scale */
  baseline: number;
}

export const TIER_ORDER: readonly ItemTier[] = ['S', 'A', 'B', 'C', 'D'];

/** Items of the group a player can really pick, out of the set's item list */
export function rankableItems<T extends { apiName: string; category?: string }>(items: readonly T[], kind: SpecialItemKind): T[] {
  return items.filter((i) => i.category === kind && !LOCKED_ARTIFACTS.includes(i.apiName) && !NOT_AN_ITEM.has(i.apiName));
}

interface Pool {
  games: number;
  place: number;
  top4: number;
  win: number;
  hist: number[];
  pairs: Map<string, { games: number; place: number; servers: number }>;
}

/** The same item on several servers, added up board by board */
export function poolItemRows(answers: ReadonlyArray<readonly EntityStatRow[]>): Map<string, Pool> {
  const pools = new Map<string, Pool>();
  for (const rows of answers) {
    for (const row of rows) {
      if (!(row.games > 0)) continue;
      const pool = pools.get(row.id) ?? { games: 0, place: 0, top4: 0, win: 0, hist: Array(8).fill(0), pairs: new Map() };
      pools.set(row.id, pool);
      pool.games += row.games;
      pool.place += row.games * row.avgPlace;
      pool.top4 += row.games * row.top4Rate;
      pool.win += row.games * row.winRate;
      (row.placeHist ?? []).slice(0, 8).forEach((pct, i) => { pool.hist[i] += row.games * pct; });
      for (const p of row.topPairings ?? []) {
        if (!(p.games > 0)) continue;
        // The server already pulled this average toward the item's own by 20 boards: undone here, or six pulls add up
        const raw = (p.avgPlace * (p.games + SERVER_PAIR_PRIOR) - row.avgPlace * SERVER_PAIR_PRIOR) / p.games;
        const pair = pool.pairs.get(p.id) ?? { games: 0, place: 0, servers: 0 };
        pair.games += p.games;
        pair.place += p.games * raw;
        pair.servers += 1;
        pool.pairs.set(p.id, pair);
      }
    }
  }
  return pools;
}

/** Champions that place better with the item than its average holder, surest first */
function holdersOf(pool: Pool | undefined, servers: number, isChampion: (id: string) => boolean): SpecialItemHolder[] {
  if (!pool) return [];
  const itemAvg = pool.place / pool.games;
  const found: Array<SpecialItemHolder & { score: number }> = [];
  for (const [id, pair] of pool.pairs) {
    if (pair.games < MIN_HOLDER_GAMES || pair.servers < Math.min(MIN_HOLDER_SERVERS, servers) || !isChampion(id)) continue;
    const avgPlace = Math.min(8, Math.max(1, pair.place / pair.games));
    const pull = HOLDER_PRIOR + MISSING_SERVER_GAMES * Math.max(0, servers - pair.servers);
    const score = ((avgPlace - itemAvg) * pair.games) / (pair.games + pull);
    if (score < 0) found.push({ id, games: pair.games, avgPlace, score });
  }
  return found
    .sort((a, b) => a.score - b.score || b.games - a.games)
    .slice(0, MAX_HOLDERS)
    .map(({ id, games, avgPlace }) => ({ id, games, avgPlace }));
}

export function tierOfScore(score: number, kind: SpecialItemKind): ItemTier {
  const cuts = TIER_CUTS[kind];
  const at = cuts.findIndex((cut) => score <= cut);
  return at === -1 ? 'D' : TIER_ORDER[at];
}

/**
 * The tier list of one group.
 * @param answers one list of item rows per server that answered
 * @param ids the items to place (rankableItems)
 * @param isChampion false for what a player cannot hand an item to (summons)
 */
export function rankSpecialItems(
  answers: ReadonlyArray<readonly EntityStatRow[]>,
  ids: readonly string[],
  kind: SpecialItemKind,
  isChampion: (id: string) => boolean = () => true
): SpecialItemTiers {
  const pools = poolItemRows(answers);
  const prior = PRIOR_GAMES[kind];
  const gradedPools = ids.flatMap((id) => {
    const pool = pools.get(id);
    return pool && pool.games >= MIN_GRADED_GAMES ? [pool] : [];
  });
  // The middle of the group is its typical item, not its typical board: two items on 3,000 boards each do not set it alone
  const weight = (games: number) => (games * prior) / (games + prior);
  const weights = gradedPools.reduce((sum, p) => sum + weight(p.games), 0);
  const baseline = weights > 0 ? gradedPools.reduce((sum, p) => sum + weight(p.games) * (p.place / p.games), 0) / weights : 4.5;

  const graded: Record<ItemTier, SpecialItemStat[]> = { S: [], A: [], B: [], C: [], D: [] };
  const thin: SpecialItemStat[] = [];
  for (const id of ids) {
    const pool = pools.get(id);
    const games = pool?.games ?? 0;
    const avgPlace = pool ? pool.place / pool.games : null;
    const isThin = games < MIN_GRADED_GAMES || avgPlace === null;
    const score = isThin ? null : ((avgPlace - baseline) * games) / (games + prior);
    const stat: SpecialItemStat = {
      id,
      games,
      avgPlace,
      top4Rate: pool ? pool.top4 / pool.games : null,
      winRate: pool ? pool.win / pool.games : null,
      placeHist: pool ? pool.hist.map((sum) => sum / pool.games) : [],
      tier: score === null ? null : tierOfScore(score, kind),
      score,
      holders: holdersOf(pool, answers.length, isChampion),
    };
    if (stat.tier) graded[stat.tier].push(stat);
    else thin.push(stat);
  }
  for (const tier of TIER_ORDER) graded[tier].sort((a, b) => (a.score ?? 0) - (b.score ?? 0) || b.games - a.games);
  thin.sort((a, b) => b.games - a.games || a.id.localeCompare(b.id));
  return { graded, thin, baseline };
}

/* ---------------- RADIANTS WITH TOO FEW HOLDERS OF THEIR OWN ---------------- */

/** Under this the champion places about the same with or without the item */
const CLEAR_GAIN = -0.1;

export interface BaseHolder {
  id: string;
  /** Places gained against the same champion without the item; negative = better */
  delta: number;
}

/**
 * Half of the radiants sit on too few boards of any one champion. A radiant is its normal version with bigger numbers
 * and goes on the same champions (radiant-base.ts), so the page then names who gains most from the normal version.
 * From the stored item-holders insight (each champion with vs without the item), never from topPairings: those rank by
 * plain average place, and there the strongest champion of the patch leads every item (Rakan on 17 of 30, 29/12/2026).
 */
export function baseHolders(
  units: ReadonlyArray<{ unit: string; placeDelta: number }>,
  isChampion: (id: string) => boolean = () => true
): BaseHolder[] {
  return units
    .filter((u) => u.placeDelta <= CLEAR_GAIN && isChampion(u.unit))
    .map((u) => ({ id: u.unit, delta: u.placeDelta }))
    .sort((a, b) => a.delta - b.delta)
    .slice(0, MAX_HOLDERS);
}

/* ---------------- ONE CHAMPION: WHICH OF THEM SUIT IT ---------------- */

/** One server's numbers for the champion: its boards, and its items against the same number of other items */
export interface ChampionItemAnswer {
  championGames: number;
  items: ReadonlyArray<{ id: string; avgPlace: number; placeDelta: number; pickRate: number }>;
}

export interface ChampionPick {
  id: string;
  games: number;
  avgPlace: number;
  /** Places gained against the same champion holding as many other items; negative = better */
  delta: number;
}

export const MIN_PICK_GAMES = 20;
const PICK_PRIOR = 40;
export const MAX_PICKS = 8;

/** Best artifacts / radiants on one champion: only items that place better on it than its other items do */
export function championPicks(answers: readonly ChampionItemAnswer[], ids: readonly string[]): ChampionPick[] {
  const wanted = new Set(ids);
  const sums = new Map<string, { games: number; place: number; delta: number }>();
  for (const answer of answers) {
    for (const item of answer.items) {
      if (!wanted.has(item.id)) continue;
      const games = (answer.championGames * item.pickRate) / 100;
      if (!(games > 0)) continue;
      const sum = sums.get(item.id) ?? { games: 0, place: 0, delta: 0 };
      sum.games += games;
      sum.place += games * item.avgPlace;
      sum.delta += games * item.placeDelta;
      sums.set(item.id, sum);
    }
  }
  return [...sums]
    .map(([id, s]) => ({ id, games: Math.round(s.games), avgPlace: s.place / s.games, delta: s.delta / s.games }))
    .filter((p) => p.games >= MIN_PICK_GAMES && p.delta < 0)
    .sort((a, b) => (a.delta * a.games) / (a.games + PICK_PRIOR) - (b.delta * b.games) / (b.games + PICK_PRIOR))
    .slice(0, MAX_PICKS);
}

/* ---------------- WHAT THE NUMBERS COVER ---------------- */

export interface SampleOfServer {
  rows: ReadonlyArray<Pick<EntityStatRow, 'games' | 'pickRate'>>;
  /** Matches of the server in `windowDays` days (its sync block), to tell how long its newest matches took to play */
  matchesSampled: number;
  windowDays?: number | null;
}

/** Matches behind the list (rounded down to a full 500) and how many days they reach back at most */
export function sampleOf(servers: readonly SampleOfServer[]): { matches: number; days: number } {
  let matches = 0;
  let days = 0;
  for (const server of servers) {
    const top = server.rows.reduce<Pick<EntityStatRow, 'games' | 'pickRate'> | null>(
      (best, r) => (r.pickRate > 0 && r.games > (best?.games ?? 0) ? r : best), null);
    if (!top) continue;
    const own = (top.games * 100) / top.pickRate / 8;
    matches += own;
    if (server.matchesSampled > 0 && server.windowDays) {
      days = Math.max(days, Math.min(server.windowDays, own / (server.matchesSampled / server.windowDays)));
    }
  }
  return { matches: Math.floor((matches + 50) / 500) * 500, days: Math.max(1, Math.ceil(days)) };
}
