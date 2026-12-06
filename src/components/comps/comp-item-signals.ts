/**
 * Item signals of a comp, read from its ranked boards (`itemDeltas`: boards holding each item and the
 * average placement with it), never from a hand-made list:
 *
 *   - compItemFit: "Chọn bài theo đồ". The player picks the components / items they hold; each comp gets
 *     a fit level (Cốt lõi / Tốt / Tạm được) from how often its boards use those items, or items built
 *     from those components. Comps with no live boards fall back to their listed build.
 *   - compItemBoosts: "Mạnh lên khi có X". Items whose boards place clearly better than the comp's
 *     average, turned into tier steps (about 0.3 of a placement per tier, see tierFromAvgPlace).
 *
 * Board counts stay internal (hide-sample-size): the UI shows levels, tiers and average placements only.
 */
import { itemById, resolveCanonicalItemId } from '../../data/gameData';
import type { MetaComp, TierRank } from '../../types/tft';

export interface ItemUse {
  /** Share of the comp's boards holding the item (0..1) */
  share: number;
  avgPlace: number;
  placeDelta: number;
  games: number;
}

const canon = (id: string) => resolveCanonicalItemId(id);

/** Item → how the comp's boards use it. Without live boards, the listed build counts as a 60% share. */
export function compItemUsage(comp: MetaComp): Map<string, ItemUse> {
  const out = new Map<string, ItemUse>();
  const total = comp.gamesSampled ?? 0;
  if (comp.itemDeltas?.length && total > 0) {
    for (const d of comp.itemDeltas) {
      out.set(canon(d.itemId), {
        share: Math.min(1, d.games / total),
        avgPlace: d.avgPlace,
        placeDelta: d.placeDelta,
        games: d.games,
      });
    }
  }
  for (const u of comp.units) {
    for (const raw of u.items) {
      const id = canon(raw);
      if (!out.has(id)) out.set(id, { share: 0.6, avgPlace: comp.avgPlace, placeDelta: 0, games: 0 });
    }
  }
  return out;
}

/* ---------------- Chọn bài theo đồ ---------------- */

export type ItemFitLevel = 'core' | 'good' | 'ok';

export interface CompItemFit {
  level: ItemFitLevel;
  score: number;
  /** Picked ids (items or components) this comp uses, in pick order, no repeats */
  hits: string[];
}

/** A component counts at 60% of a full item: it is half an item and could go elsewhere. */
const COMPONENT_WEIGHT = 0.6;
/** Ranking levels: at most this many comps per level, and a floor relative to the best comp's score. */
const LEVELS: Array<[ItemFitLevel, number, number]> = [
  ['core', 5, 0.75],
  ['good', 8, 0.5],
  ['ok', 8, 0.3],
];

export function isComponent(id: string): boolean {
  return itemById.get(canon(id))?.category === 'component';
}

/** How much the comp wants one component: the shares of the items built from it (a 2-of item counts twice). */
function componentDemand(usage: Map<string, ItemUse>, componentId: string): number {
  let demand = 0;
  for (const [itemId, use] of usage) {
    const recipe = itemById.get(itemId)?.composition ?? [];
    const n = recipe.filter((c) => canon(c) === componentId).length;
    if (n) demand += use.share * n;
  }
  return demand;
}

/**
 * Raw fit of one comp to what the player holds: a full item scores its board share plus a little for
 * lifting the comp; each copy of a component scores the comp's demand for it divided by the copy number
 * (a 3rd sword is worth less than the 1st). Averaged over the picks. Levels come from rankCompItemFits.
 */
export function compItemFitScore(usage: Map<string, ItemUse>, picks: readonly string[]): { score: number; hits: string[] } {
  let score = 0;
  let weight = 0;
  const hits: string[] = [];
  const copies = new Map<string, number>();
  for (const raw of picks) {
    const id = canon(raw);
    if (isComponent(id)) {
      const k = (copies.get(id) ?? 0) + 1;
      copies.set(id, k);
      const s = Math.min(3, componentDemand(usage, id) / k);
      score += s * COMPONENT_WEIGHT;
      weight += COMPONENT_WEIGHT;
      if (s >= 0.2 && !hits.includes(id)) hits.push(id);
    } else {
      const use = usage.get(id);
      const s = use ? use.share + Math.max(0, -use.placeDelta) * 0.3 : 0;
      score += s;
      weight += 1;
      if (use && use.share >= 0.08 && !hits.includes(id)) hits.push(id);
    }
  }
  return { score: weight > 0 ? score / weight : 0, hits };
}

/**
 * Ranks every comp against the picks and labels the best ones like a coach would: a handful "Cốt lõi",
 * then "Tốt", then "Tạm được"; the rest get no level (hidden while picking).
 */
export function rankCompItemFits(
  usageById: ReadonlyMap<string, Map<string, ItemUse>>,
  picks: readonly string[]
): Map<string, CompItemFit> {
  const out = new Map<string, CompItemFit>();
  if (picks.length === 0) return out;
  const scored = [...usageById]
    .map(([id, usage]) => ({ id, ...compItemFitScore(usage, picks) }))
    .filter((x) => x.hits.length > 0 && x.score > 0)
    .sort((a, b) => b.score - a.score);
  const best = scored[0]?.score ?? 0;
  let i = 0;
  for (const [level, count, floor] of LEVELS) {
    let taken = 0;
    while (i < scored.length && taken < count && scored[i].score >= best * floor) {
      out.set(scored[i].id, { level, score: Math.round(scored[i].score * 1000) / 1000, hits: scored[i].hits });
      i++;
      taken++;
    }
  }
  return out;
}

export const ITEM_FIT_ORDER: Record<ItemFitLevel, number> = { core: 0, good: 1, ok: 2 };

/* ---------------- Mạnh lên khi có X ---------------- */

export interface CompItemBoost {
  itemId: string;
  /** Average placement of the comp's boards holding the item */
  avgPlace: number;
  /** Shrunk gain in placements (positive = better) */
  gain: number;
  /** Tier steps the item is worth (1 or 2) */
  steps: number;
}

/** Placements per tier step (tierFromAvgPlace bands are ~0.3 wide). */
const TIER_STEP = 0.3;
/** Pull small samples toward "no effect" so a lucky handful of boards can't claim a tier. */
const SHRINK_GAMES = 40;
/** Fewest boards with the item before it is listed at all. */
const BOOST_MIN_GAMES = 10;

const TIER_LADDER: TierRank[] = ['D', 'C', 'B', 'A', 'S'];

/** The comp's tier raised by `steps`, capped at S: S+ is the owner's / daily consensus pick, never earned by an item. */
export function tierAfter(tier: TierRank, steps: number): TierRank {
  if (tier === 'S+') return tier;
  const i = TIER_LADDER.indexOf(tier);
  return i < 0 ? tier : TIER_LADDER[Math.min(TIER_LADDER.length - 1, i + steps)];
}

/** Items that lift the comp by at least one tier step, biggest lift first (components excluded). */
export function compItemBoosts(comp: MetaComp, max = 4): CompItemBoost[] {
  if (!comp.itemDeltas?.length || !comp.isLiveClustered || comp.lowSample) return [];
  const out: CompItemBoost[] = [];
  for (const d of comp.itemDeltas) {
    const id = canon(d.itemId);
    const item = itemById.get(id);
    if (!item || item.category === 'component' || d.games < BOOST_MIN_GAMES) continue;
    const gain = (-d.placeDelta * d.games) / (d.games + SHRINK_GAMES);
    // Two steps only with enough boards behind them
    const steps = Math.min(d.games >= 25 ? 2 : 1, Math.floor(gain / TIER_STEP + 1e-9));
    // Already at the top (S / S+): nothing to climb, so no "+N bậc" claim
    const shown = Math.min(steps, TIER_LADDER.length - 1 - Math.max(0, TIER_LADDER.indexOf(comp.tier === 'S+' ? 'S' : comp.tier)));
    if (shown >= 1) out.push({ itemId: id, avgPlace: d.avgPlace, gain: Math.round(gain * 100) / 100, steps: shown });
  }
  return out.sort((a, b) => b.gain - a.gain).slice(0, max);
}

/** For the picker tiles: how many comps use each item (share ≥ 8%) or want each component. */
export function itemPoolCounts(usages: Iterable<Map<string, ItemUse>>): Map<string, number> {
  const counts = new Map<string, number>();
  const bump = (id: string) => counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const usage of usages) {
    const wanted = new Set<string>();
    for (const [itemId, use] of usage) {
      if (use.share >= 0.08) wanted.add(itemId);
      if (use.share >= 0.1) for (const c of itemById.get(itemId)?.composition ?? []) wanted.add(canon(c));
    }
    wanted.forEach(bump);
  }
  return counts;
}
