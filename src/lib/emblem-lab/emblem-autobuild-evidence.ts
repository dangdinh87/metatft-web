/**
 * Set data indexed for the suggestion search, and the numbers it scores with, read from the page's own payload: how
 * strong a comp is, how much one more tier of a trait is worth, how often a unit is on a comp's boards
 * (emblem-autobuild.ts).
 */
import { isHeroCompId } from '../hero-comp-id';
import type { MetaComp } from '../../types/tft';
import { AUTOBUILD } from './emblem-autobuild-config';
import { activeBreakpoint, traitCounts, type EmblemRules } from './emblem-rules';

// ---- set data, indexed (the search evaluates thousands of boards) ----

export interface FastRules {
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
export const MAX_COUNT = 24;

export function fastRules(rules: EmblemRules): FastRules {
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

export const tierOf = (fast: FastRules, t: number, n: number) => fast.tierAt[t][Math.max(0, Math.min(MAX_COUNT, n))];

// ---- evidence from the payload ----

export interface AutoBuildEvidence {
  /** Value of a trait at an active tier (0 = inactive → 0), in places */
  tierValue(traitId: string, tier: number): number;
  /** 4.5 − avg place of the comps fielding the unit, weighted by boards (0 when unseen): orders the units tried in */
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
export function shrunkAvgPlace(comp: MetaComp): number {
  const games = Math.max(0, comp.gamesSampled ?? 0);
  if (!Number.isFinite(comp.avgPlace)) return 4.5;
  return (games * comp.avgPlace + AUTOBUILD.compPriorGames * 4.5) / (games + AUTOBUILD.compPriorGames);
}

/** Units' presence on the comp's boards (0..1); a unit only on its listed board counts as on half of them */
export function presenceOf(comp: MetaComp): Map<string, number> {
  const out = new Map<string, number>();
  for (const unit of [...(comp.coreUnits ?? []), ...(comp.flexUnits ?? []), ...(comp.optionUnits ?? [])]) {
    if (!out.has(unit.champId)) out.set(unit.champId, Math.min(1, unit.share / 100));
  }
  const measured = out.size > 0;
  for (const unit of comp.units) if (!out.has(unit.champId)) out.set(unit.champId, measured ? 0.5 : 1);
  return out;
}
