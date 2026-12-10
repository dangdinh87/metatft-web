import { placeEquipment } from './placement';
import { breakpoint, compareId, type Board, type SearchContext } from './search';
import type { EmblemPlacedValue, EmblemPlan, EmblemPlanTrait, EmblemPlanUnit, EmblemRankedEvidence, EmblemRules, EmblemScore, EmblemSeed, EmblemUnit } from './types';

export const EMBLEM_SCORE_WEIGHTS = { meta: 0.30, trait: 0.25, emblem: 0.20, balance: 0.15, achievability: 0.10 } as const;

const rankTier = { 'S+': 90, S: 84, A: 73, B: 62, C: 51, D: 40 };

const roundScore = (value: number) => Math.round(10 * Math.max(0, Math.min(100, value))) / 10;

export function rankedEvidence(rules: EmblemRules, seed: EmblemSeed): EmblemRankedEvidence | undefined {
  const { rankedScope } = rules;
  const { ranked } = seed;
  if (!rankedScope || seed.kind !== 'ranked' || !ranked || ranked.setNumber !== rules.setNumber || ranked.patch !== rules.patch
    || ranked.region !== rankedScope.region || ranked.rank !== rankedScope.rank
    || !Number.isSafeInteger(ranked.sample) || ranked.sample <= 0 || ranked.sample < rankedScope.minimumSample) return undefined;
  return ranked;
}

function closestSeed(rules: EmblemRules, board: Board) {
  const ids = new Set(board.units.map(unit => unit.id));
  let best: { seed: EmblemSeed; overlap: number; exact: boolean; merit: number; ranked?: EmblemRankedEvidence } | undefined;
  for (const seed of rules.seeds) {
    const seedIds = new Set(seed.units.map(unit => unit.unitId));
    if (seedIds.size < 2) continue;
    const shared = [...seedIds].filter(id => ids.has(id)).length;
    const overlap = shared / Math.max(ids.size, seedIds.size);
    // Small guide fragments and a single overlapping carry do not make a discovered board a meta variant.
    if (shared < Math.min(3, seedIds.size, ids.size) || overlap < 0.52) continue;
    const exact = shared === ids.size && shared === seedIds.size;
    const ranked = rankedEvidence(rules, seed);
    const anchors = [...(seed.carryIds ?? []).slice(0, 1), ...(seed.tankIds ?? []).slice(0, 1)].filter(id => ids.has(id)).length;
    const merit = 60 * overlap + 8 * anchors + (ranked ? 14 : 0) + (exact ? 8 : 0);
    if (!best || merit > best.merit || (merit === best.merit && compareId(seed.id, best.seed.id) < 0)) {
      best = { seed, overlap, exact, merit, ranked };
    }
  }
  return best;
}

function selectRole(board: Board, native: 'carry' | 'tank', preferredId: string | undefined, guideIds: readonly string[] = []) {
  if (board.units.some(unit => unit.id === preferredId && (unit.role === native || unit.role === 'fighter'))) return preferredId;
  const candidates = board.units.map(unit => {
    const role = unit.role === native ? 40 : unit.role === 'fighter' ? 15 : 0;
    const fit = role + (role > 0 && guideIds.includes(unit.id) ? 12 : 0) + (role > 0 ? Math.min(unit.cost, 5) : 0);
    return { id: unit.id, fit };
  }).filter(unit => unit.fit > 0).sort((left, right) => right.fit - left.fit || compareId(left.id, right.id));
  return candidates[0]?.id;
}

function sameList(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && [...left].sort(compareId).join('|') === [...right].sort(compareId).join('|');
}

function provenance(match: ReturnType<typeof closestSeed>, placed: ReturnType<typeof placeEquipment>): EmblemPlan['provenance'] {
  if (!match) return { kind: 'discovered' };
  const { seed, ranked, exact } = match;
  const exactEquipment = exact && placed.units.every(unit => sameList(
    [...unit.emblemIds, ...unit.itemIds], seed.units.find(source => source.unitId === unit.unitId)?.itemIds ?? [],
  ));
  if (exactEquipment && ranked?.exactBoard === true) return { kind: 'ranked', seedId: seed.id, ranked };
  return { kind: exact && !ranked && seed.kind === 'guide' ? 'guide' : 'meta-variant', seedId: seed.id };
}

function calculateTraitRows(context: SearchContext, board: Board, placed: ReturnType<typeof placeEquipment>): EmblemPlanTrait[] {
  const counts = board.counts.slice();
  const rules = new Map(context.rules.emblems.map(emblem => [emblem.id, emblem]));
  for (const unit of placed.units) {
    for (const id of unit.emblemIds) {
      const traitId = rules.get(id)?.traitId;
      const index = traitId === undefined ? undefined : context.traitIndex.get(traitId);
      if (index !== undefined) counts[index]++;
    }
  }
  return context.traits.flatMap((trait, index) => {
    const count = counts[index];
    if (!count) return [];
    const { active, next } = breakpoint(trait, count);
    return [{ traitId: trait.id, count, active, next, baseline: breakpoint(trait, board.counts[index]).active }];
  }).sort((left, right) => right.active - left.active || right.count - left.count || compareId(left.traitId, right.traitId));
}

function stability(board: Board, context: SearchContext, carry: EmblemUnit | undefined, tank: EmblemUnit | undefined): number {
  const cost = board.units.reduce((total, unit) => total + unit.cost, 0);
  const expensive = board.units.filter(unit => unit.cost >= 4).length;
  const unlocks = board.units.filter(unit => unit.unlockCondition).length;
  const stackedLateUnits = Math.max(0, expensive - (context.level - 5));
  const earlyDependency = [carry, tank].filter(unit => unit && unit.cost >= 4 && context.level <= 6).length;
  return 94 - 5 * unlocks - 6 * stackedLateUnits - 7 * earlyDependency
    - 0.7 * Math.max(0, cost - board.units.length * 2) - 10 * (context.level - board.slots);
}

export interface ScoredPlan {
  plan: EmblemPlan;
  totalCost: number;
  ceiling: number;
  emblemCount: number;
  emblemValueCount: number;
  emblemGain: number;
  preferredCarry: boolean;
  slots: number;
}

export function compareOverall(left: ScoredPlan, right: ScoredPlan): number {
  const combined = (entry: ScoredPlan) => entry.plan.score.total + (entry.slots === entry.plan.level ? 1 : 0);
  return Number(right.emblemValueCount > 0) - Number(left.emblemValueCount > 0)
    || Number(right.preferredCarry) - Number(left.preferredCarry)
    || combined(right) - combined(left)
    || compareId(left.plan.id, right.plan.id);
}

interface BoardContinuity {
  locked?: readonly EmblemPlanUnit[];
  exactLocked?: boolean;
  carryId?: string;
  tankId?: string;
}

function placedEmblemValues(context: SearchContext, board: Board, placed: ReturnType<typeof placeEquipment>, traits: readonly EmblemPlanTrait[]): EmblemPlacedValue[] {
  const definitions = new Map(context.rules.emblems.map(emblem => [emblem.id, emblem]));
  // Of identical copies, only those needed to reach the final active breakpoint contribute to it.
  const contributing = new Map(traits.filter(trait => trait.active > trait.baseline).map(trait => [
    trait.traitId, Math.max(0, trait.active - board.counts[context.traitIndex.get(trait.traitId)!]),
  ]));
  return placed.units.flatMap(unit => unit.emblemIds.map((id): EmblemPlacedValue => {
    const definition = definitions.get(id);
    const needed = definition && (contributing.get(definition.traitId) ?? 0);
    if (definition && needed) {
      contributing.set(definition.traitId, needed - 1);
      return { id, unitId: unit.unitId, value: 'breakpoint' };
    }
    return { id, unitId: unit.unitId, value: definition?.directEffect || definition?.directEffectEn ? 'direct-effect' : 'no-gain' };
  }));
}

export function scoreBoard(context: SearchContext, board: Board, continuity: BoardContinuity = {}): ScoredPlan {
  const match = closestSeed(context.rules, board);
  const preferred = board.units.find(unit => unit.id === context.request.preferredCarryId && (unit.role === 'carry' || unit.role === 'fighter'));
  const carryId = selectRole(board, 'carry', preferred?.id ?? continuity.carryId, match?.seed.carryIds);
  const tankId = selectRole({ ...board, units: board.units.filter(unit => unit.id !== carryId) }, 'tank', continuity.tankId, match?.seed.tankIds);
  const placed = placeEquipment(context.rules, board.units, context.request.emblemIds, context.request.itemIds ?? [], carryId, tankId, match?.seed, continuity);
  const traits = calculateTraitRows(context, board, placed);
  const emblemValues = placedEmblemValues(context, board, placed, traits);
  const emblemValueCount = emblemValues.filter(entry => entry.value !== 'no-gain').length;
  const carry = carryId ? context.byId.get(carryId) : undefined;
  const tank = tankId ? context.byId.get(tankId) : undefined;
  const cast = board.units.filter(unit => unit.role === 'carry' || unit.role === 'fighter');
  const frontline = board.units.filter(unit => unit.role === 'tank' || unit.role === 'fighter');
  const damageTypes = new Set(board.units.flatMap(unit => unit.damage === 'mixed' ? ['physical', 'magic'] : unit.damage ? [unit.damage] : []));
  const utility = new Set(board.units.flatMap(unit => unit.utility ?? []));
  let highTiers = 0;
  let traitValue = 0;
  let emblemGain = 0;
  for (const row of traits) {
    const index = context.traitIndex.get(row.traitId);
    if (index === undefined) continue;
    const trait = context.traits[index];
    // Self-only traits are valid board facts but do not outrank team breakpoints.
    const own = trait.breakpoints.length === 1 && trait.breakpoints[0].count === 1;
    const current = breakpoint(trait, row.count).tier;
    const baseline = breakpoint(trait, row.baseline).tier;
    traitValue += own ? Math.min(1, current) : 5 * current + 1.25 * current ** 2;
    emblemGain += current - baseline;
    if (!own && current >= 3) highTiers += current - 2;
  }
  const used = context.request.emblemIds.length - placed.unusedEmblems.length;
  const totalCost = board.units.reduce((total, unit) => total + unit.cost, 0);
  const hasOwnedFit = placed.ownedFit > 0;
  const preferredCarry = Boolean(preferred);
  const evidenceStrength = match?.ranked ? 82 : match?.seed.tier ? rankTier[match.seed.tier] * 0.78 : 49;
  const scores = {
    meta: roundScore(match ? evidenceStrength * (0.45 + 0.55 * match.overlap) : 21 + Math.min(5, (carry?.cost ?? 0)) + Math.min(5, (tank?.cost ?? 0))),
    trait: roundScore(8 + 76 * traitValue / (traitValue + 41) + 4 * Math.min(4, highTiers)),
    emblem: roundScore((36 * used + 48 * emblemValueCount) / Math.max(1, context.request.emblemIds.length)
      + 8 * Math.min(1, emblemGain / Math.max(1, used)) + 8 * Math.min(1, placed.emblemFit / Math.max(1, used * 2))),
    balance: roundScore((carry ? carry.role === 'carry' ? 29 : 17 : 0) + (tank ? tank.role === 'tank' ? 26 : 16 : 0)
      + 10 * Math.min(2, frontline.length) + 4 * Math.min(2, cast.length) + (preferredCarry ? 8 : 0) + (damageTypes.size === 2 ? 3 : 0)
      + 2 * Math.min(4, utility.size) + Math.min(8, placed.ownedFit * 2)),
    achievability: roundScore(stability(board, context, carry, tank)),
  };
  const score: EmblemScore = { ...scores, total: roundScore(scores.meta * EMBLEM_SCORE_WEIGHTS.meta + scores.trait * EMBLEM_SCORE_WEIGHTS.trait
    + scores.emblem * EMBLEM_SCORE_WEIGHTS.emblem + scores.balance * EMBLEM_SCORE_WEIGHTS.balance + scores.achievability * EMBLEM_SCORE_WEIGHTS.achievability) };
  const reasons: EmblemPlan['reasons'] = [];
  if (match) reasons.push('seed-core');
  if (emblemGain > 0) reasons.push('emblem-breakpoint');
  if (carry && tank) reasons.push('carry-and-tank');
  if (preferredCarry) reasons.push('preferred-carry');
  if (hasOwnedFit) reasons.push('owned-items-fit');
  if (board.units.some(unit => unit.unlockCondition)) reasons.push('unlock-required');
  if (board.slots < context.level) reasons.push('partial-board');
  if (placed.unusedEmblems.length) reasons.push('unused-emblems');
  return {
    plan: {
      id: `L${context.level}:${board.key}`, level: context.level,
      units: placed.units, traits, emblemGain, emblemValues, unusedEmblems: placed.unusedEmblems, unusedItemIds: placed.unusedItemIds,
      carryId, tankId, score, reasons, provenance: provenance(match, placed),
    },
    totalCost, emblemCount: used, emblemGain, emblemValueCount, preferredCarry, slots: board.slots,
    ceiling: 4 * highTiers + 2 * Math.min(5, carry?.cost ?? 0) + Math.min(5, tank?.cost ?? 0),
  };
}
