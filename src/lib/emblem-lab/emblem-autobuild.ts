/**
 * Emblem Lab "Tự xếp đội" › "Máy ráp": comps assembled for 1-3 emblems (owner 22/12/2026: "vì game có map chọn 3 ấn,
 * cần cho user biết chọn ấn thì chơi được team nào tốt hơn chứ, ko cần dựa vào số liệu hiện có. thêm 1 tab tự web
 * sinh ra đội hình phù hợp"). Tab 1 lists the comps players already run with the emblems; this one answers when none
 * does (Cây Tộc/Hệ hands three random emblems).
 *
 * It never builds from breakpoints alone: the solver removed on 21/12/2026 did, and put Rock Gnar first for 10 of
 * 20 emblem picks (docs/emblem-lab.md). Every answer starts from a real tier-list comp of the page's server and rank
 * (one of its real level-8 lineups, its items) and changes as little as it can (≤ 2 swaps, 3 for three emblems) so
 * that every picked copy does something: lifts a trait to a new tier, or puts the emblem's own bonus on a unit built
 * for it (an item holder of the bonus' role). The score is in "places better than an average board", from the same
 * payload (docs/emblem-lab.md, "Tự xếp đội"):
 * - the seed's own avg place (shrunk toward 4.5 by its sample): how strong the frame is in real games;
 * - each trait tier's value, from the real lineups of every comp's levelBoards (`buildEvidence`), shrunk toward a small
 *   prior and kept rising; the emblems' traits count in full, another trait for what a swap loses and, when the unit
 *   brought in has one of the emblems' traits, for what it opens (a swap is there to make the copies work, never to
 *   "improve" a real comp on paper);
 * - bonuses where players already wear the emblem on this comp (emblemUse, tab 1's data) or its trait is one of the
 *   comp's own; costs for each swap (more for a unit on most of the comp's boards), for stacking 5-costs at level 8,
 *   for losing the frontline, for tiers a swap takes from the comp (never from the trait it is named after), for a
 *   comp that loses on average, for a damage emblem on a tank.
 * Pure: the page runs it in the browser (lazy chunk).
 */
import { compItemUsage, ITEM_HIT_SHARE, namedHolders } from '../../components/comps/comp-item-signals';
import { rankCarries } from '../clustering/comp-real-carry';
import { isHeroCompId } from '../hero-comp-id';
import type { BoardUnit, MetaComp } from '../../types/tft';
import {
  activeBreakpoint,
  canonicalEmblemId,
  isEmblemItem,
  isLateGameOnly,
  itemSlotsOf,
  ITEM_SLOTS,
  traitCounts,
  type EmblemRules,
  type PlacedUnit,
} from './emblem-rules';
import { HOLDER_FIT, holderFitOf, isDamageEmblem, roleRankOf, type HolderFit } from './emblem-holder-fit';
import type { EmblemBoardUnit, EmblemTraitStep } from './types';

export const AUTOBUILD = {
  /** Board size the answer is built for: the level most comps spend the mid game at */
  level: 8,
  /** Comps returned, at most */
  maxComps: 3,
  /** Units swapped out of the seed lineup, at most (one more with three distinct emblems) */
  maxSwaps: 2,
  /** 5-costs on a level-8 board before each extra one costs */
  maxFiveCosts: 2,
  /** Boards kept per seed between swap rounds */
  beam: 6,
  /** Units tried in per swap, most relevant first */
  maxCandidates: 14,
  /** Sample (games) that weighs as much as the prior when shrinking a comp's avg place */
  compPriorGames: 300,
  /** Listed avg place from which a frame is a losing comp (AUTOBUILD_WEIGHTS.weakFrame) */
  weakFrom: 4.55,
  /** Boards that weigh as much as the prior for a trait tier's value */
  tierPriorGames: 400,
  /** Prior value of one more trait tier, in places */
  tierPriorStep: 0.12,
  /** A tier's step over the one below, after shrinking: never under / over these */
  tierStepMin: 0.04,
  tierStepMax: 0.22,
} as const;

/** Score weights, in places better than an average board (see the file comment) */
export const AUTOBUILD_WEIGHTS = {
  /** The seed's own strength (4.5 − its shrunk avg place) */
  base: 1.0,
  /** Each place the comp's listed avg place is worse than AUTOBUILD.weakFrom, on top of `base`: the shrinking hides a bad
   *  comp with few games (Heartsteel Lucian, 5.47, was a first suggestion), and the row names the comp */
  weakFrame: 1.5,
  /** A copy that lifts a trait to a new tier (on top of that tier's value) */
  liftBonus: 0.15,
  /** A copy whose own bonus sits on a unit built for it, lifting nothing: it counts as doing something, but a stat
   *  stick ("Ấn Pháp Sư on Jinx") is the answer a player takes only when no comp lifts a tier with it */
  ownBonus: -0.5,
  /** A copy on a unit the emblem does not suit, times 1 − its fit (emblem-holder-fit.ts) */
  misfit: 0.35,
  /** ...and flat when it is the wrong holder: the board is refused, the beam may still walk through it */
  wrongHolder: 0.4,
  /** A damage emblem on a tank players do put it on (Ngoại Đạo on Ekko): a swap that brings a damage dealer to wear it
   *  comes first (owner 31/12/2026: "tank mà đeo ấn dame") */
  damageOnTank: 0.5,
  /** Players already wear the emblem on this comp (tab 1 data) */
  usedBonus: 0.45,
  /** A copy lifting one of the seed's own traits (going deeper into the comp's vertical) */
  identityBonus: 0.3,
  /** A copy doing nothing, per unit still missing to its next tier (lets the beam walk toward it) */
  deadPerMissing: 0.32,
  deadFlat: 0.25,
  /** Each swap, plus this much times the swapped-out unit's presence on the comp's boards (0..1) */
  swapBase: 0.09,
  swapPresence: 0.12,
  /**
   * Unit edge difference of a swap (in − out), scaled: 0 since 24/12/2026. Backtest on 213 real board pairs that differ
   * by one unit (levelBoards of VN2 / KR / EUW1 / NA1, each region scored with the other three's evidence): the edge
   * called the better board 50.9% of the time, a coin flip; the old score (0.35 × edge + trait losses only) 53.0%,
   * 41.5% on the 36 pairs whose two units cost the same. Trait tiers both ways (what a swap opens too, edge dropped):
   * 56.0%, 63.2% on the same-cost pairs; every cross-validation fold (fit on three regions, tested on the fourth)
   * chose edge 0 and gains in full. Without any unit term the search then traded a 4-cost for a 1-cost of the
   * emblem's trait (Mel → Kayn), so a swap also weighs the units' strength as this file stars them (`starsOnArrival`:
   * cost × 3 per star above 1, a 4–5 cost at 1★): log ratio in / out × powerEdge, 64.6% overall, 64.7% on same-star
   * pairs, 58.7% cross-validated (folds chose 0.15–0.5). Raw cost scored alike but stuffed boards with 5-costs.
   * Owner: "phải tìm luật phù hợp cho đại đa số" (K/DA Aphelios brought Annie over Mel on 0.004 points of edge, Mel's
   * R&B uncounted).
   */
  unitEdge: 0,
  /** log(strength in / strength out) of a swap, strength = cost × 3^(stars − 1) at the stars a newcomer arrives with */
  powerEdge: 0.15,
  /**
   * Each tier a swap takes from the comp's own play: a trait it is named after or its first carry's trait, then any
   * other trait it runs (on top of the tier's value). A rule, not a measurement (31/12/2026): the pool holds 56 pairs of
   * real lineups of one comp, too few to price a lost tier. The board is refused when the main trait drops a tier
   * (Pentakill Kayle without Pentakill, the first suggestion for some pairs until then).
   */
  lostCore: 0.3,
  lostSide: 0.08,
  /** Each 5-cost over AUTOBUILD.maxFiveCosts */
  extraFiveCost: 0.3,
  /** Fewer than this many tanks on the board, per missing one */
  minTanks: 2,
  missingTank: 0.2,
} as const;
const W = AUTOBUILD_WEIGHTS;

/** What a picked copy does on the board */
export type AutoCopyEffect = 'breakpoint' | 'own' | 'none';

export interface AutoCopy {
  emblemId: string;
  holderId?: string;
  effect: AutoCopyEffect;
}

export interface AutoSwap {
  /** Absent: a free slot of a seed lineup shorter than the level filled */
  outId?: string;
  inId: string;
}

export interface AutoBuildComp {
  /** Stable for the same seed and lineup: `auto-<seed id>-<lineup hash>` */
  id: string;
  seed: MetaComp;
  /** The level-8 board with the copies on their holders (EmblemBoardUnit: the row's rings and "Mở Xếp bài") */
  board: EmblemBoardUnit[];
  copies: AutoCopy[];
  /** Emblem traits the placed copies lift: the board without the copies against the board with them */
  steps: EmblemTraitStep[];
  swaps: AutoSwap[];
  /** The unit to add at level 9, and the tiers it opens with the copies on (empty: a body only) */
  addAt9?: { champId: string; steps: EmblemTraitStep[] };
  /** Item holders, carry first */
  carries: string[];
  score: number;
}

export type AutoBuildStatus = 'ok' | 'none' | 'no-data';

export interface AutoBuildResult {
  comps: AutoBuildComp[];
  /** 'none': no frame lets every picked copy do something; 'no-data': no live comp to start from */
  status: AutoBuildStatus;
}

// ---- set data, indexed (the search evaluates thousands of boards) ----

interface FastRules {
  traitIds: string[];
  traitIndex: Map<string, number>;
  /** Tier reached at count n, per trait index (n capped at the table's end) */
  tierAt: Int16Array[];
  /** How many tiers are on at count n, per trait index */
  tierRank: Int16Array[];
  /** More than a one-unit tier (a single champion's own trait says nothing about the team) */
  isTeam: boolean[];
  starCounted: boolean[];
  unitTraits: Map<string, number[]>;
  emblemTrait: Map<string, number>;
}

const fastCache = new WeakMap<EmblemRules, FastRules>();
const MAX_COUNT = 24;

function fastRules(rules: EmblemRules): FastRules {
  const hit = fastCache.get(rules);
  if (hit) return hit;
  const traitIds = [...rules.traits.keys()];
  const traitIndex = new Map(traitIds.map((id, i) => [id, i]));
  const tierAt = traitIds.map((id) => {
    const table = new Int16Array(MAX_COUNT + 1);
    for (let n = 0; n <= MAX_COUNT; n++) table[n] = activeBreakpoint(rules, id, n);
    return table;
  });
  const breakpoints = traitIds.map((id) => rules.traits.get(id)!.breakpoints);
  const fast: FastRules = {
    traitIds,
    traitIndex,
    tierAt,
    tierRank: breakpoints.map((list) => Int16Array.from({ length: MAX_COUNT + 1 }, (_, n) => list.filter((bp) => bp <= n).length)),
    isTeam: breakpoints.map((list) => list.length > 1 || (list[0] ?? 1) > 1),
    starCounted: traitIds.map((id) => rules.traits.get(id)!.countsStars),
    unitTraits: new Map([...rules.units.values()].map((unit) => [unit.id, unit.traitIds.flatMap((id) => traitIndex.get(id) ?? [])])),
    emblemTrait: new Map(rules.emblems.map((emblem) => [emblem.id, traitIndex.get(emblem.traitId)!])),
  };
  fastCache.set(rules, fast);
  return fast;
}

const tierOf = (fast: FastRules, t: number, n: number) => fast.tierAt[t][Math.max(0, Math.min(MAX_COUNT, n))];

// ---- evidence from the payload ----

export interface AutoBuildEvidence {
  /** Value of a trait at an active tier (0 = inactive → 0), in places */
  tierValue(traitId: string, tier: number): number;
  /** Unit's edge: 4.5 − avg place of the comps fielding it, weighted by boards (0 when unseen) */
  unitEdge(unitId: string): number;
  /** tierValue at a unit count, per trait index (FastRules order) */
  valueAt: Float64Array[];
}

const evidenceCache = new WeakMap<EmblemRules, WeakMap<readonly MetaComp[], AutoBuildEvidence>>();

/** Seed-able comps: listed, not bài dị, not a Hero Augment comp (its lineup needs the augment), with a lineup */
export function autoBuildSeeds(pool: readonly MetaComp[]): MetaComp[] {
  return pool.filter((comp) => !comp.offbeat && !isHeroCompId(comp.id) && comp.units.length >= 5);
}

/** Real-data tables for the score, built once per payload (memoized on the pool array) */
export function buildEvidence(pool: readonly MetaComp[], rules: EmblemRules): AutoBuildEvidence {
  let byPool = evidenceCache.get(rules);
  if (!byPool) evidenceCache.set(rules, (byPool = new WeakMap()));
  const hit = byPool.get(pool);
  if (hit) return hit;
  const fast = fastRules(rules);

  // Trait tiers: every real lineup of every comp (levelBoards variants), its edge over its level's mean
  const variants = pool.flatMap((comp) =>
    (comp.levelBoards ?? []).flatMap((level) => (level.variants ?? []).map((variant) => ({ level: level.level, variant }))),
  );
  const levelMean = new Map<number, { sum: number; games: number }>();
  for (const { level, variant } of variants) {
    if (!(variant.games > 0) || !Number.isFinite(variant.avgPlace)) continue;
    const m = levelMean.get(level) ?? { sum: 0, games: 0 };
    m.sum += variant.avgPlace * variant.games;
    m.games += variant.games;
    levelMean.set(level, m);
  }
  const tierAcc = new Map<string, { sum: number; games: number }>();
  for (const { level, variant } of variants) {
    const mean = levelMean.get(level);
    if (!mean?.games || !(variant.games > 0) || !Number.isFinite(variant.avgPlace)) continue;
    const edge = mean.sum / mean.games - variant.avgPlace;
    const board = variant.units.map((champId, i) => ({ champId, stars: variant.stars?.[i] ?? 2 }));
    for (const [traitId, count] of traitCounts(rules, board)) {
      const key = `${traitId}:${activeBreakpoint(rules, traitId, count)}`;
      const acc = tierAcc.get(key) ?? { sum: 0, games: 0 };
      acc.sum += edge * variant.games;
      acc.games += variant.games;
      tierAcc.set(key, acc);
    }
  }
  // A tier's edge over the trait's inactive boards (boards fielding a unit of it below its first tier)
  const rawEdge = (traitId: string, tier: number): { edge: number; games: number } => {
    const at = tierAcc.get(`${traitId}:${tier}`);
    const off = tierAcc.get(`${traitId}:0`);
    if (!at?.games) return { edge: 0, games: 0 };
    return { edge: at.sum / at.games - (off?.games ? off.sum / off.games : 0), games: at.games };
  };
  // Each tier = the tier below + the real step shrunk toward the prior's step, clamped: a higher tier is never worth
  // less (the lineups behind a tier are confounded by who plays it), one step never worth a whole comp
  const tierValues = new Map<string, Map<number, number>>();
  for (const [traitId, trait] of rules.traits) {
    const values = new Map<number, number>();
    tierValues.set(traitId, values);
    // A one-unit trait is always on: it says nothing about the board
    if (trait.breakpoints.length <= 1 && (trait.breakpoints[0] ?? 1) <= 1) continue;
    let prevRaw = 0;
    let value = 0;
    for (const tier of trait.breakpoints) {
      const { edge, games } = rawEdge(traitId, tier);
      const blended = (games * (edge - prevRaw) + AUTOBUILD.tierPriorGames * AUTOBUILD.tierPriorStep) / (games + AUTOBUILD.tierPriorGames);
      value += Math.min(AUTOBUILD.tierStepMax, Math.max(AUTOBUILD.tierStepMin, blended));
      prevRaw = games ? edge : prevRaw + AUTOBUILD.tierPriorStep;
      values.set(tier, value);
    }
  }
  const tierValue = (traitId: string, tier: number): number => (tier <= 0 ? 0 : tierValues.get(traitId)?.get(tier) ?? 0);
  const valueAt = fast.traitIds.map((traitId, t) => {
    const table = new Float64Array(MAX_COUNT + 1);
    for (let n = 0; n <= MAX_COUNT; n++) table[n] = tierValue(traitId, fast.tierAt[t][n]);
    return table;
  });

  // Units: avg place of the comps fielding them (presence × pick rate as the weight)
  const unitAcc = new Map<string, { sum: number; w: number }>();
  for (const comp of pool) {
    if (comp.offbeat || !(comp.gamesSampled ?? 0) || !Number.isFinite(comp.avgPlace)) continue;
    for (const [unitId, share] of presenceOf(comp)) {
      const w = share * Math.max(0.05, comp.pickRate);
      const acc = unitAcc.get(unitId) ?? { sum: 0, w: 0 };
      acc.sum += (4.5 - shrunkAvgPlace(comp)) * w;
      acc.w += w;
      unitAcc.set(unitId, acc);
    }
  }
  const unitEdge = (unitId: string) => {
    const acc = unitAcc.get(unitId);
    return acc?.w ? acc.sum / acc.w : 0;
  };

  const evidence = { tierValue, unitEdge, valueAt };
  byPool.set(pool, evidence);
  return evidence;
}

/** The comp's avg place shrunk toward 4.5 by its sample (a 40-game comp at 3.9 is no 3.9) */
function shrunkAvgPlace(comp: MetaComp): number {
  const games = Math.max(0, comp.gamesSampled ?? 0);
  if (!Number.isFinite(comp.avgPlace)) return 4.5;
  return (games * comp.avgPlace + AUTOBUILD.compPriorGames * 4.5) / (games + AUTOBUILD.compPriorGames);
}

/** Units' presence on the comp's boards (0..1); a unit only on its listed board counts as on half of them */
function presenceOf(comp: MetaComp): Map<string, number> {
  const out = new Map<string, number>();
  for (const unit of [...(comp.coreUnits ?? []), ...(comp.flexUnits ?? []), ...(comp.optionUnits ?? [])]) {
    if (!out.has(unit.champId)) out.set(unit.champId, Math.min(1, unit.share / 100));
  }
  const measured = out.size > 0;
  for (const unit of comp.units) if (!out.has(unit.champId)) out.set(unit.champId, measured ? 0.5 : 1);
  return out;
}

// ---- boards ----

/** One unit of a lineup being built */
export interface Slot {
  champId: string;
  stars: 1 | 2 | 3;
  row: number;
  col: number;
  /** Non-emblem items (the seed's build; none for a swapped-in unit) */
  items: string[];
}

/** Seed lineup at AUTOBUILD.level: the most played real level-8 lineup, else the comp's board trimmed */
export function seedLineup(rules: EmblemRules, comp: MetaComp): Slot[] {
  return seedLineups(rules, comp)[0];
}

/** Every real level-8 lineup of the comp, most played first (one may take the emblem with no swap), else its board */
export function seedLineups(rules: EmblemRules, comp: MetaComp): Slot[][] {
  const level = comp.levelBoards?.find((entry) => entry.level === AUTOBUILD.level);
  const real = (level?.variants ?? []).filter((v) => v.units.length === AUTOBUILD.level && v.units.every((id) => rules.units.has(id) && !isLateGameOnly(rules, id)));
  return real.length ? real.map((variant) => lineupOf(rules, comp, variant)) : [lineupOf(rules, comp)];
}

function lineupOf(rules: EmblemRules, comp: MetaComp, variant?: { units: readonly string[]; stars?: readonly number[] }): Slot[] {
  const byId = new Map<string, BoardUnit>();
  for (const unit of comp.units) if (!byId.has(unit.champId)) byId.set(unit.champId, unit);
  const clean = (items: readonly string[]) => items.filter((id) => !isEmblemItem(rules, id));
  const used = new Set<string>();
  const taken = new Set<string>();
  const out: Slot[] = [];
  const push = (champId: string, stars: number) => {
    const unit = rules.units.get(champId);
    if (!unit || used.has(unit.rosterKey)) return;
    used.add(unit.rosterKey);
    const own = byId.get(champId);
    const pos = own && !taken.has(`${own.row}:${own.col}`) ? { row: own.row, col: own.col } : freeHex(champId, taken);
    taken.add(`${pos.row}:${pos.col}`);
    out.push({ champId, stars: clampStars(stars), ...pos, items: clean(own?.items ?? []) });
  };
  if (variant) {
    variant.units.forEach((id, i) => push(id, variant.stars?.[i] ?? byId.get(id)?.stars ?? 2));
    return out;
  }
  // No real level-8 lineup: the comp's board, late-game units out, the least present out first
  const presence = presenceOf(comp);
  comp.units
    .filter((unit) => rules.units.has(unit.champId) && !isLateGameOnly(rules, unit.champId))
    .map((unit, i) => ({ unit, i }))
    .sort((a, b) => (presence.get(b.unit.champId) ?? 0) - (presence.get(a.unit.champId) ?? 0)
      || clean(b.unit.items).length - clean(a.unit.items).length || a.i - b.i)
    .forEach(({ unit }) => {
      if (out.length < AUTOBUILD.level) push(unit.champId, unit.stars);
    });
  return out;
}

function clampStars(stars: number): 1 | 2 | 3 {
  return stars >= 3 ? 3 : stars <= 1 ? 1 : 2;
}

/** A free hex for a unit with no seed position: tanks front row, fighters second, carries back */
export function freeHex(champId: string, taken: ReadonlySet<string>): { row: number; col: number } {
  const rows = [[0, 1, 2, 3], [1, 0, 2, 3], [3, 2, 1, 0]][roleRankOf(champId)];
  for (const row of rows) for (const col of [3, 2, 4, 1, 5, 0, 6]) if (!taken.has(`${row}:${col}`)) return { row, col };
  return { row: 3, col: 6 };
}

// ---- emblem placement ----

/** Whether `slot` makes use of the emblem's own bonus: an item holder of the kind that wears it (HOLDER_FIT.good) */
export function suitsOwnBonus(rules: EmblemRules, slot: Pick<Slot, 'champId' | 'items'>, emblemId: string, fit: HolderFit = holderFitOf(rules)): boolean {
  if (!rules.emblemById.get(emblemId)?.ownEffect || slot.items.filter((id) => !isEmblemItem(rules, id)).length < 2) return false;
  return fit(emblemId, slot.champId) >= HOLDER_FIT.good;
}

export interface PlacedCopies {
  copies: AutoCopy[];
  /** unit id → emblems it wears (selection order) */
  held: Map<string, string[]>;
}

/**
 * Puts each copy on a legal holder of `slots` (not in the trait, never two of one trait, ≤ 3 emblems, no Thief's
 * Gloves wearer): copies players give to a unit of this lineup first (`preferred`), then
 * own-bonus emblems on an item holder that uses them (carry order, one bonus per unit first), then the unit the emblem
 * fits best (emblem-holder-fit.ts), one with a free slot before one that gives an item up, the stronger one on a tie.
 * Trait counts do not depend on which legal unit holds a trait-only copy (K/DA aside: a higher star level counts
 * more). Then says what each copy does.
 */
export function placeCopies(
  rules: EmblemRules,
  slots: readonly Slot[],
  picked: readonly string[],
  carries: readonly string[] = [],
  preferred: ReadonlyMap<string, readonly string[]> = new Map(),
  fit: HolderFit = holderFitOf(rules),
): PlacedCopies {
  const fast = fastRules(rules);
  const holders = placeFast(rules, fast, slots, picked, carries, preferred, fit);
  const counts = baseCounts(fast, slots);
  addCopies(fast, slots, picked, holders, counts);
  const held = new Map<string, string[]>();
  const copies = picked.map((emblemId, i): AutoCopy => {
    const at = holders[i];
    if (at < 0) return { emblemId, effect: 'none' };
    held.set(slots[at].champId, [...(held.get(slots[at].champId) ?? []), emblemId]);
    return { emblemId, holderId: slots[at].champId, effect: copyEffect(rules, fast, slots, picked, holders, counts, i, fit) };
  });
  return { copies, held };
}

const GLOVES = new WeakMap<EmblemRules, Map<string, boolean>>();
function wearsAllSlots(rules: EmblemRules, items: readonly string[]): boolean {
  let memo = GLOVES.get(rules);
  if (!memo) GLOVES.set(rules, (memo = new Map()));
  return items.some((id) => {
    let full = memo!.get(id);
    if (full === undefined) memo!.set(id, (full = itemSlotsOf(rules, id) >= ITEM_SLOTS));
    return full;
  });
}

/** Holder index per copy (−1: no legal unit) */
function placeFast(
  rules: EmblemRules,
  fast: FastRules,
  slots: readonly Slot[],
  picked: readonly string[],
  carries: readonly string[],
  preferred: ReadonlyMap<string, readonly string[]>,
  fit: HolderFit,
): number[] {
  const holders = picked.map(() => -1);
  const heldTraits = slots.map(() => [] as number[]);
  const order = picked
    .map((emblemId, i) => ({
      emblemId,
      i,
      rank: (preferred.get(emblemId) ?? []).some((id) => slots.some((slot) => slot.champId === id)) ? 0 : rules.emblemById.get(emblemId)?.ownEffect ? 1 : 2,
    }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i);
  for (const { emblemId, i } of order) {
    const t = fast.emblemTrait.get(emblemId);
    if (t === undefined) continue;
    let best = -1;
    let bestKey = Infinity;
    const wants = preferred.get(emblemId) ?? [];
    const own = rules.emblemById.get(emblemId)!.ownEffect;
    for (let s = 0; s < slots.length; s++) {
      const slot = slots[s];
      if ((fast.unitTraits.get(slot.champId) ?? []).includes(t) || heldTraits[s].includes(t) || heldTraits[s].length >= ITEM_SLOTS) continue;
      if (wearsAllSlots(rules, slot.items)) continue;
      // Lower key = better: players' holder, own bonus on a unit built for it, then the unit it fits
      const wanted = wants.indexOf(slot.champId);
      const alreadyThisEmblem = holders.some((h, j) => h === s && picked[j] === emblemId);
      let key: number;
      // Players' tank for a damage emblem waits: a damage dealer on this board comes first (Senna before Ekko, Ngoại Đạo)
      const lastResort = roleRankOf(slot.champId) === 0 && isDamageEmblem(rules, emblemId);
      if (wanted >= 0 && !alreadyThisEmblem && !lastResort) key = wanted;
      else if (own && suitsOwnBonus(rules, slot, emblemId, fit)) {
        const carry = carries.indexOf(slot.champId);
        // Ấn Vệ Sĩ to the tank before the fighter who carries: the fit first, the carry order on a near tie
        key = 100 + heldTraits[s].length * 20 + (1 - fit(emblemId, slot.champId)) * 60 + (carry < 0 ? 10 : carry);
      } else {
        const full = Number(slot.items.length + heldTraits[s].length >= ITEM_SLOTS);
        const holder = Number(slot.items.length >= 2);
        const suits = fit(emblemId, slot.champId);
        key = 1000 + (suits < HOLDER_FIT.wrong ? 5000 : 0) + (1 - suits) * 150 + (fast.starCounted[t] ? (3 - slot.stars) * 100 : 0)
          + full * 40 + holder * 20 - 8 * Math.log(unitPower(rules, slot.champId, slot.stars));
      }
      if (key < bestKey) {
        bestKey = key;
        best = s;
      }
    }
    if (best >= 0) {
      holders[i] = best;
      heldTraits[best].push(t);
    }
  }
  return holders;
}

function baseCounts(fast: FastRules, slots: readonly Slot[]): Int16Array {
  const counts = new Int16Array(fast.traitIds.length);
  for (const slot of slots) for (const t of fast.unitTraits.get(slot.champId) ?? []) counts[t] += fast.starCounted[t] ? slot.stars : 1;
  return counts;
}

function addCopies(fast: FastRules, slots: readonly Slot[], picked: readonly string[], holders: readonly number[], counts: Int16Array): void {
  picked.forEach((emblemId, i) => {
    if (holders[i] < 0) return;
    const t = fast.emblemTrait.get(emblemId)!;
    counts[t] += fast.starCounted[t] ? slots[holders[i]].stars : 1;
  });
}

function copyEffect(
  rules: EmblemRules,
  fast: FastRules,
  slots: readonly Slot[],
  picked: readonly string[],
  holders: readonly number[],
  counts: Int16Array,
  i: number,
  fit: HolderFit,
): AutoCopyEffect {
  if (holders[i] < 0) return 'none';
  const t = fast.emblemTrait.get(picked[i])!;
  const slot = slots[holders[i]];
  const contribution = fast.starCounted[t] ? slot.stars : 1;
  if (tierOf(fast, t, counts[t]) > tierOf(fast, t, counts[t] - contribution)) return 'breakpoint';
  // Hitmaker's Big Shot, Quản Lý's Spotlight: a bonus made of the trait does nothing while the trait is off
  if (rules.emblemById.get(picked[i])?.ownNeedsTrait && tierOf(fast, t, counts[t]) === 0) return 'none';
  return suitsOwnBonus(rules, slot, picked[i], fit) ? 'own' : 'none';
}

/** Units still missing for trait t to reach its next tier at `count` */
function missingForNextTier(rules: EmblemRules, fast: FastRules, t: number, count: number): number {
  const next = rules.traits.get(fast.traitIds[t])?.breakpoints.find((bp) => bp > count);
  return next === undefined ? 3 : next - count;
}

// ---- the search ----

interface Candidate {
  slots: Slot[];
  swaps: AutoSwap[];
  score: number;
  holders: number[];
  valid: boolean;
}

interface SeedContext {
  rules: EmblemRules;
  fast: FastRules;
  evidence: AutoBuildEvidence;
  fit: HolderFit;
  comp: MetaComp;
  picked: string[];
  base: number;
  /** Trait counts of the seed lineup, no emblem */
  baseline: Int16Array;
  emblemTraits: Set<number>;
  presence: Map<string, number>;
  carries: string[];
  /** Units that never leave: the lineup's item holders (the comp's carries and main tank) */
  locked: Set<string>;
  /** Stars of the seed lineup's units: a unit swapped out is weighed as it stands, not as a newcomer would arrive */
  seedStars: Map<string, number>;
  usedShare: Map<string, number>;
  preferred: Map<string, string[]>;
  identity: Set<number>;
  /** Last resort, when no frame gains a tier from every copy: a copy may stand in for a native swapped out */
  allowEven: boolean;
  /** The trait the comp is named after first: no swap lowers its tier */
  main?: number;
  /** The comp's own traits and its first carry's: a tier lost there costs W.lostCore */
  core: Set<number>;
}

function evaluate(ctx: SeedContext, slots: Slot[], swaps: AutoSwap[]): Candidate {
  const { rules, fast, evidence, picked } = ctx;
  const holders = placeFast(rules, fast, slots, picked, ctx.carries, ctx.preferred, ctx.fit);
  const counts = baseCounts(fast, slots);
  addCopies(fast, slots, picked, holders, counts);
  // The emblems' traits count in full. Another trait counts what the swaps lose, and what they open when a unit that
  // brings it is there for the emblems (one of their traits): Mel's R&B next to her Pháp Sư (backtest:
  // AUTOBUILD_WEIGHTS.unitEdge). A swap made only to open other traits stays unrewarded: a swap is there to make the
  // copies work, never to "improve" a real comp on paper (crediting every gain: 32% of the units brought in had none of
  // the emblems' traits, 9% before)
  const forEmblems = (id: string) => (fast.unitTraits.get(id) ?? []).some((t) => ctx.emblemTraits.has(t));
  const opened = new Set(swaps.filter((swap) => forEmblems(swap.inId)).flatMap((swap) => fast.unitTraits.get(swap.inId) ?? []));
  let score = W.base * ctx.base;
  for (let t = 0; t < counts.length; t++) {
    if (counts[t] === ctx.baseline[t]) continue;
    const delta = evidence.valueAt[t][Math.min(MAX_COUNT, counts[t])] - evidence.valueAt[t][Math.min(MAX_COUNT, ctx.baseline[t])];
    score += ctx.emblemTraits.has(t) || opened.has(t) ? delta : Math.min(0, delta);
  }
  let valid = true;
  for (let t = 0; t < counts.length; t++) {
    if (counts[t] >= ctx.baseline[t] || !fast.isTeam[t]) continue;
    const lost = fast.tierRank[t][Math.min(MAX_COUNT, ctx.baseline[t])] - fast.tierRank[t][Math.min(MAX_COUNT, counts[t])];
    if (!lost) continue;
    score -= lost * (ctx.core.has(t) ? W.lostCore : W.lostSide);
    if (t === ctx.main) valid = false;
  }
  const credited = new Set<string>();
  picked.forEach((emblemId, i) => {
    const t = fast.emblemTrait.get(emblemId)!;
    const effect = copyEffect(rules, fast, slots, picked, holders, counts, i, ctx.fit);
    // A native of the trait swapped out for the copy: the comp stands on the tier it already had without the emblem
    // (Ngoại Đạo Qiyana −Aurora +Kai'Sa wearing Ấn Ngoại Đạo: 4 before, 4 after), a wasted emblem
    const gainsNothing = effect === 'breakpoint' && tierOf(fast, t, counts[t]) <= tierOf(fast, t, ctx.baseline[t]);
    if (effect === 'none' || (gainsNothing && !ctx.allowEven)) {
      valid = false;
      score -= W.deadFlat + W.deadPerMissing * (holders[i] >= 0 ? missingForNextTier(rules, fast, t, counts[t]) : 3);
      return;
    }
    // A damage emblem on a tank opens the tier and wastes the rest: never an answer (owner: "tank mà đeo ấn dame")
    const suits = ctx.fit(emblemId, slots[holders[i]].champId);
    if (suits < HOLDER_FIT.wrong) valid = false;
    score -= W.misfit * (1 - suits) + (suits < HOLDER_FIT.wrong ? W.wrongHolder : 0);
    if (roleRankOf(slots[holders[i]].champId) === 0 && isDamageEmblem(rules, emblemId)) score -= W.damageOnTank;
    // A tier the holder carries alone (Heartsteel 1 from the emblem on Jinx) is a stat stick too
    const alone = effect === 'breakpoint' && counts[t] === (fast.starCounted[t] ? slots[holders[i]].stars : 1);
    score += effect === 'breakpoint' && !alone ? W.liftBonus : W.ownBonus;
    if (credited.has(emblemId)) return;
    credited.add(emblemId);
    if ((ctx.usedShare.get(emblemId) ?? 0) >= ITEM_HIT_SHARE) score += W.usedBonus;
    if (effect === 'breakpoint' && ctx.identity.has(t)) score += W.identityBonus;
  });
  for (const swap of swaps) {
    score -= W.swapBase + (swap.outId ? W.swapPresence * (ctx.presence.get(swap.outId) ?? 0) : 0);
    score += W.unitEdge * (evidence.unitEdge(swap.inId) - (swap.outId ? evidence.unitEdge(swap.outId) : 0));
    // Stronger unit in: credited for a unit there for the emblems; a weaker one always costs (never a reason to swap)
    if (swap.outId) {
      const power = Math.log(unitPower(rules, swap.inId) / unitPower(rules, swap.outId, ctx.seedStars.get(swap.outId)));
      score += W.powerEdge * (forEmblems(swap.inId) ? power : Math.min(0, power));
    }
  }
  let fives = 0;
  let tanks = 0;
  for (const slot of slots) {
    if ((rules.units.get(slot.champId)?.cost ?? 0) >= 5) fives += 1;
    if (roleRankOf(slot.champId) === 0) tanks += 1;
  }
  score -= W.extraFiveCost * Math.max(0, fives - AUTOBUILD.maxFiveCosts);
  score -= W.missingTank * Math.max(0, W.minTanks - tanks);
  return { slots, swaps, score, holders, valid };
}

function seedContext(rules: EmblemRules, evidence: AutoBuildEvidence, fit: HolderFit, comp: MetaComp, picked: string[], slots: Slot[], allowEven: boolean): SeedContext {
  const fast = fastRules(rules);
  const usage = compItemUsage(comp);
  const usedShare = new Map<string, number>();
  const preferred = new Map<string, string[]>();
  for (const emblemId of new Set(picked)) {
    for (const [itemId, use] of usage) {
      if (canonicalEmblemId(rules, itemId) !== emblemId) continue;
      usedShare.set(emblemId, Math.max(usedShare.get(emblemId) ?? 0, use.share));
      if (use.share >= ITEM_HIT_SHARE && namedHolders(use).length) preferred.set(emblemId, namedHolders(use));
    }
  }
  const baseline = baseCounts(fast, slots);
  const named = comp.tags.flatMap((tag) => fast.traitIndex.get(rules.traitByName.get(tag)?.apiName ?? '') ?? []);
  const carries = rankCarries({ units: comp.units, bisDeltas: comp.bisDeltas }).map((unit) => unit.champId);
  return {
    rules,
    fast,
    evidence,
    fit,
    comp,
    picked,
    base: 4.5 - shrunkAvgPlace(comp) - W.weakFrame * Math.max(0, (Number.isFinite(comp.avgPlace) ? comp.avgPlace : 4.5) - AUTOBUILD.weakFrom),
    baseline,
    emblemTraits: new Set(picked.map((id) => fast.emblemTrait.get(id)!)),
    presence: presenceOf(comp),
    carries,
    locked: new Set(slots.filter((slot) => slot.items.length >= 2).map((slot) => slot.champId)),
    seedStars: new Map(slots.map((slot) => [slot.champId, slot.stars])),
    usedShare,
    preferred,
    identity: new Set(named),
    allowEven,
    main: named.find((t) => fast.isTeam[t] && tierOf(fast, t, baseline[t]) > 0),
    core: new Set([...named, ...(fast.unitTraits.get(carries[0]) ?? [])]),
  };
}

/**
 * Units worth trying in: the emblems' trait units first, then the comp's own flex/option units, then units sharing a
 * multi-unit trait the seed lineup has on; never one on the lineup or a level-9+ unit
 */
function candidatesIn(ctx: SeedContext, slots: readonly Slot[]): string[] {
  const { rules, fast } = ctx;
  const onBoard = new Set(slots.map((slot) => rules.units.get(slot.champId)?.rosterKey));
  const counts = baseCounts(fast, slots);
  const flex = new Set([...(ctx.comp.flexUnits ?? []), ...(ctx.comp.optionUnits ?? [])].map((unit) => unit.champId));
  const scored: Array<{ id: string; rank: number }> = [];
  for (const unit of rules.units.values()) {
    if (onBoard.has(unit.rosterKey) || unit.lateGame) continue;
    const traits = fast.unitTraits.get(unit.id) ?? [];
    const emblem = traits.filter((t) => ctx.emblemTraits.has(t)).length;
    const shared = traits.filter((t) => tierOf(fast, t, counts[t]) > 0 && rules.traits.get(fast.traitIds[t])!.breakpoints.length > 1).length;
    if (!emblem && !flex.has(unit.id) && !shared) continue;
    scored.push({ id: unit.id, rank: 4 * emblem + 2 * Number(flex.has(unit.id)) + shared + ctx.evidence.unitEdge(unit.id) });
  }
  return scored.sort((a, b) => b.rank - a.rank || a.id.localeCompare(b.id)).slice(0, AUTOBUILD.maxCandidates).map((entry) => entry.id);
}

/** Stars a unit joins a level-8 board with: a 4–5 cost at 1★, cheaper ones at 2★ */
function starsOnArrival(rules: EmblemRules, champId: string): 1 | 2 {
  return (rules.units.get(champId)?.cost ?? 1) >= 4 ? 1 : 2;
}

/** A unit's strength, cost × 3 per star above 1, at `stars` (default: as it arrives) (AUTOBUILD_WEIGHTS.powerEdge) */
function unitPower(rules: EmblemRules, champId: string, stars: number = starsOnArrival(rules, champId)): number {
  return Math.max(1, rules.units.get(champId)?.cost ?? 1) * 3 ** (stars - 1);
}

function swapIn(slots: readonly Slot[], outId: string | undefined, inId: string, rules: EmblemRules): Slot[] {
  const out = outId ? slots.find((slot) => slot.champId === outId) : undefined;
  const rest = slots.filter((slot) => slot !== out);
  const taken = new Set(rest.map((slot) => `${slot.row}:${slot.col}`));
  // The newcomer takes the hex it frees when its role suits that row, else a free hex of its own role
  const pos = out && Math.abs(roleRankOf(out.champId) - roleRankOf(inId)) <= 1 ? { row: out.row, col: out.col } : freeHex(inId, taken);
  const stars = starsOnArrival(rules, inId);
  return [...rest, { champId: inId, stars, ...pos, items: [] }];
}

const keyOf = (slots: readonly Slot[]) => slots.map((slot) => slot.champId).sort().join(',');

/** Best valid board for one seed (every copy does something), or undefined */
function searchSeed(ctx: SeedContext, seed: Slot[]): Candidate | undefined {
  const maxSwaps = AUTOBUILD.maxSwaps + (new Set(ctx.picked).size >= 3 ? 1 : 0);
  const fill = Math.max(0, AUTOBUILD.level - seed.length);
  const seen = new Set<string>([keyOf(seed)]);
  const ins = candidatesIn(ctx, seed);
  let best: Candidate | undefined;
  const consider = (cand: Candidate) => {
    if (cand.valid && cand.slots.length >= AUTOBUILD.level && (!best || cand.score > best.score)) best = cand;
  };
  let beam: Candidate[] = [evaluate(ctx, seed, [])];
  consider(beam[0]);
  // A lineup shorter than the level fills its free slots first (no swap penalty beyond the base)
  for (let step = 0; step < maxSwaps + fill; step++) {
    const next: Candidate[] = [];
    for (const cand of beam) {
      const short = cand.slots.length < AUTOBUILD.level;
      if (!short && cand.swaps.filter((swap) => swap.outId).length >= maxSwaps) continue;
      const outs: Array<string | undefined> = short ? [undefined] : cand.slots.filter((slot) => !ctx.locked.has(slot.champId)).map((slot) => slot.champId);
      for (const outId of outs) {
        for (const inId of ins) {
          const rosterKey = ctx.rules.units.get(inId)?.rosterKey;
          if (cand.slots.some((slot) => slot.champId !== outId && ctx.rules.units.get(slot.champId)?.rosterKey === rosterKey)) continue;
          const slots = swapIn(cand.slots, outId, inId, ctx.rules);
          const key = keyOf(slots);
          if (seen.has(key)) continue;
          seen.add(key);
          const result = evaluate(ctx, slots, [...cand.swaps, { outId, inId }]);
          next.push(result);
          consider(result);
        }
      }
    }
    if (!next.length) break;
    beam = next.sort((a, b) => b.score - a.score).slice(0, AUTOBUILD.beam);
  }
  return best;
}

/**
 * Comps for the picked emblems (≤ 3 ids, a repeat = a second copy; aliases resolved, unknown ids dropped), best
 * first, at most AUTOBUILD.maxComps, each from a different real comp and with a different lineup. Every copy of
 * every comp does something (copy.effect ≠ 'none'); no such board at all = status 'none'.
 */
export function autoBuildComps(pool: readonly MetaComp[], rules: EmblemRules, selection: readonly string[]): AutoBuildResult {
  const picked = selection.flatMap((id) => canonicalEmblemId(rules, id) ?? []).slice(0, 3);
  const seeds = autoBuildSeeds(pool);
  if (!seeds.length) return { comps: [], status: 'no-data' };
  if (!picked.length) return { comps: [], status: 'ok' };
  const evidence = buildEvidence(pool, rules);
  const fit = holderFitOf(rules, pool);

  const search = (allowEven: boolean) => seeds.flatMap((comp) => {
    let best: { cand: Candidate; ctx: SeedContext } | undefined;
    for (const seed of seedLineups(rules, comp)) {
      if (seed.length < 5) continue;
      const ctx = seedContext(rules, evidence, fit, comp, picked, seed, allowEven);
      const cand = searchSeed(ctx, seed);
      if (cand && (!best || cand.score > best.cand.score)) best = { cand, ctx };
    }
    return best ?? [];
  });
  let found = search(false);
  if (!found.length) found = search(true);
  found.sort((a, b) => b.cand.score - a.cand.score || a.ctx.comp.id.localeCompare(b.ctx.comp.id));

  const chosen: typeof found = [];
  for (const entry of found) {
    if (chosen.length >= AUTOBUILD.maxComps) break;
    const ids = new Set(entry.cand.slots.map((slot) => slot.champId));
    // Two frames ending on (almost) the same lineup are one answer
    if (chosen.some((other) => other.cand.slots.filter((slot) => ids.has(slot.champId)).length >= AUTOBUILD.level - 1)) continue;
    chosen.push(entry);
  }
  const comps = chosen.map(({ cand, ctx }) => toComp(ctx, cand));
  return { comps, status: comps.length ? 'ok' : 'none' };
}

// ---- output ----

/** Items of a holder: its build without emblems and without an all-slots item, up to the slots its copies leave */
export function holderItems(rules: EmblemRules, items: readonly string[], emblems: readonly string[]): string[] {
  const others = items.filter((id) => !isEmblemItem(rules, id) && itemSlotsOf(rules, id) < ITEM_SLOTS);
  return [...others.slice(0, Math.max(0, ITEM_SLOTS - emblems.length)), ...emblems];
}

/** Emblem traits the copies lift on `slots`: without the copies against with them */
export function liftSteps(rules: EmblemRules, slots: readonly PlacedUnit[], held: ReadonlyMap<string, readonly string[]>, picked: readonly string[]): EmblemTraitStep[] {
  const before = traitCounts(rules, slots.map((slot) => ({ champId: slot.champId, stars: slot.stars })));
  const after = traitCounts(rules, slots.map((slot) => ({ champId: slot.champId, stars: slot.stars, emblemIds: held.get(slot.champId) ?? [] })));
  return [...new Set(picked.map((id) => rules.emblemById.get(id)!.traitId))].flatMap((traitId) => {
    const from = activeBreakpoint(rules, traitId, before.get(traitId) ?? 0);
    const to = activeBreakpoint(rules, traitId, after.get(traitId) ?? 0);
    return to > from ? [{ traitId, from, to }] : [];
  });
}

/** The board with the copies on (items capped at three: an added emblem takes the last item's place) */
export function boardWithCopies(rules: EmblemRules, slots: readonly Slot[], held: ReadonlyMap<string, readonly string[]>): EmblemBoardUnit[] {
  return slots.map((slot) => {
    const emblemIds = [...(held.get(slot.champId) ?? [])];
    return {
      champId: slot.champId,
      row: slot.row,
      col: slot.col,
      stars: slot.stars,
      items: emblemIds.length ? holderItems(rules, slot.items, emblemIds) : [...slot.items],
      emblemIds,
    };
  });
}

function toComp(ctx: SeedContext, cand: Candidate): AutoBuildComp {
  const { rules, picked } = ctx;
  const held = new Map<string, string[]>();
  const copies = picked.map((emblemId, i): AutoCopy => {
    const at = cand.holders[i];
    if (at < 0) return { emblemId, effect: 'none' };
    const holderId = cand.slots[at].champId;
    held.set(holderId, [...(held.get(holderId) ?? []), emblemId]);
    const counts = baseCounts(ctx.fast, cand.slots);
    addCopies(ctx.fast, cand.slots, picked, cand.holders, counts);
    return { emblemId, holderId, effect: copyEffect(rules, ctx.fast, cand.slots, picked, cand.holders, counts, i, ctx.fit) };
  });
  const carries = [
    ...ctx.carries.filter((id) => cand.slots.some((slot) => slot.champId === id && slot.items.length >= 2)),
    ...cand.slots.filter((slot) => slot.items.length >= 2 && !ctx.carries.includes(slot.champId)).map((slot) => slot.champId),
  ];
  return {
    id: `auto-${ctx.comp.id}-${hash(keyOf(cand.slots))}`,
    seed: ctx.comp,
    board: boardWithCopies(rules, cand.slots, held),
    copies,
    steps: liftSteps(rules, cand.slots, held, picked),
    swaps: cand.swaps,
    addAt9: levelNineAdd(ctx, cand, held),
    carries,
    score: Math.round(cand.score * 1000) / 1000,
  };
}

/**
 * The unit to add at level 9: the seed's real level-9 lineup first (what players add, in its order), else the
 * candidate whose tiers gain the most. Steps = multi-unit tiers it opens with the copies on.
 */
function levelNineAdd(ctx: SeedContext, cand: Candidate, held: ReadonlyMap<string, readonly string[]>): AutoBuildComp['addAt9'] {
  const { rules, evidence } = ctx;
  const onBoard = new Set(cand.slots.map((slot) => rules.units.get(slot.champId)?.rosterKey));
  const real = ctx.comp.levelBoards?.find((entry) => entry.level === AUTOBUILD.level + 1)?.variants?.[0]?.units ?? [];
  const fromReal = real.filter((id) => rules.units.has(id) && !onBoard.has(rules.units.get(id)!.rosterKey));
  const pool = fromReal.length ? fromReal : candidatesIn(ctx, cand.slots);
  const counted = (slots: readonly Slot[]) =>
    traitCounts(rules, slots.map((slot) => ({ champId: slot.champId, stars: slot.stars, emblemIds: held.get(slot.champId) ?? [] })));
  const before = counted(cand.slots);
  const worth = (counts: ReadonlyMap<string, number>) => {
    let sum = 0;
    for (const [traitId, n] of counts) sum += evidence.tierValue(traitId, activeBreakpoint(rules, traitId, n));
    return sum;
  };
  let best: { champId: string; value: number; steps: EmblemTraitStep[] } | undefined;
  pool.forEach((champId, i) => {
    const after = counted(swapIn(cand.slots, undefined, champId, rules));
    const steps: EmblemTraitStep[] = [];
    for (const [traitId, count] of after) {
      const from = activeBreakpoint(rules, traitId, before.get(traitId) ?? 0);
      const to = activeBreakpoint(rules, traitId, count);
      if (to > from && (rules.traits.get(traitId)?.breakpoints.length ?? 0) > 1) steps.push({ traitId, from, to });
    }
    // Players add the first missing unit of the real level-9 lineup: its order counts most
    const value = worth(after) - worth(before) + 0.3 * evidence.unitEdge(champId) + (fromReal.length ? 0.5 - 0.1 * i : 0);
    if (!best || value > best.value) best = { champId, value, steps };
  });
  return best && { champId: best.champId, steps: best.steps };
}

function hash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}
