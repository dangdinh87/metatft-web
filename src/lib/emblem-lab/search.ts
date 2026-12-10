import { canHold, itemSlots } from './placement';
import { eligibleUnit } from './availability';
import type { EmblemControl, EmblemLevel, EmblemProgress, EmblemRequest, EmblemRules, EmblemSearchBudget, EmblemSeed, EmblemTrait, EmblemUnit } from './types';

export { eligibleUnit } from './availability';

export const compareId = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;
export const groupId = (unit: EmblemUnit): string => unit.uniqueGroup ?? unit.id;

export const SEARCH_PROFILES = {
  low: { maximum: 720, width: 12, candidates: 7, depth: 4, finalists: 18, seeds: 24, progression: 30 },
  standard: { maximum: 2_250, width: 22, candidates: 11, depth: 6, finalists: 34, seeds: 40, progression: 60 },
};

export type SearchProfile = (typeof SEARCH_PROFILES)[keyof typeof SEARCH_PROFILES];

export function makeBudget(maximum: number, control: EmblemControl) {
  const now = control.now ?? (() => performance.now());
  let visited = 0;
  let exhausted = false;
  let reserveReached = false;
  let timedOut = false;
  let cancelled = false;
  let phase: EmblemProgress['phase'] = 'seeds';
  const report = () => control.onProgress?.({ phase, visited, maximum });
  function stopped(): boolean {
    if (exhausted || timedOut || cancelled) return true;
    if (control.cancelled?.()) cancelled = true;
    else if (visited >= maximum) exhausted = true;
    else if (control.deadlineMs !== undefined && now() >= control.deadlineMs) timedOut = true;
    return exhausted || timedOut || cancelled;
  }
  return {
    stopped,
    remaining: () => maximum - visited,
    capSearch: () => { reserveReached = true; },
    visit() {
      if (stopped()) return false;
      visited++;
      if (visited % 64 === 0) report();
      return true;
    },
    phase(next: EmblemProgress['phase']) { phase = next; report(); },
    snapshot: (): EmblemSearchBudget => ({
      visited, maximum, exhausted, timedOut, cancelled, reserveReached,
      status: cancelled ? 'cancelled' : timedOut ? 'timed-out' : exhausted ? 'exhausted' : 'completed',
    }),
  };
}

type Budget = ReturnType<typeof makeBudget>;

export interface Board {
  units: EmblemUnit[];
  key: string;
  counts: Uint8Array;
  slots: number;
  potential: number;
}

export interface SearchContext {
  rules: EmblemRules;
  request: EmblemRequest;
  level: EmblemLevel;
  units: EmblemUnit[];
  byId: Map<string, EmblemUnit>;
  requiredIds: Set<string>;
  traits: EmblemTrait[];
  traitIndex: Map<string, number>;
  native: Map<string, number[]>;
  wanted: Map<number, number>;
  wantedEmblems: Map<number, EmblemRules['emblems'][number]>;
  seedPopularity: Map<string, number>;
}

export function makeSearchContext(rules: EmblemRules, request: EmblemRequest, level: EmblemLevel): SearchContext {
  const units = rules.units.filter(unit => eligibleUnit(unit, request, level)).sort((left, right) => compareId(left.id, right.id));
  const traits = rules.traits.map(trait => ({ ...trait, breakpoints: trait.breakpoints.filter(step => !step.questOnly).sort((a, b) => a.count - b.count) }));
  const traitIndex = new Map(traits.map((trait, index) => [trait.id, index]));
  const emblems = new Map(rules.emblems.map(emblem => [emblem.id, emblem]));
  const wanted = new Map<number, number>();
  const wantedEmblems = new Map<number, EmblemRules['emblems'][number]>();
  for (const id of request.emblemIds) {
    const emblem = emblems.get(id);
    const index = emblem && traitIndex.get(emblem.traitId);
    if (index === undefined || !emblem) continue;
    wanted.set(index, (wanted.get(index) ?? 0) + 1);
    wantedEmblems.set(index, emblem);
  }
  const seedPopularity = new Map<string, number>();
  for (const seed of rules.seeds) {
    for (const { unitId } of seed.units) seedPopularity.set(unitId, Math.min(12, (seedPopularity.get(unitId) ?? 0) + 1));
  }
  return {
    rules, request, units, level, byId: new Map(units.map(unit => [unit.id, unit])),
    requiredIds: new Set(request.requiredUnitIds), traits, traitIndex, wanted, wantedEmblems, seedPopularity,
    native: new Map(units.map(unit => [unit.id, [...new Set(unit.traitIds)].flatMap(id => {
      const index = traitIndex.get(id);
      return index === undefined ? [] : [index];
    })])),
  };
}

export function breakpoint(trait: EmblemTrait, count: number): { active: number; next: number | null; tier: number } {
  let active = 0;
  let tier = 0;
  let next: number | null = null;
  for (const step of trait.breakpoints) {
    if (step.questOnly) continue;
    if (step.count > count) next = Math.min(next ?? Infinity, step.count);
    else {
      active = Math.max(active, step.count);
      tier++;
    }
  }
  return { active, next, tier };
}

function estimateBoard(context: SearchContext, board: Board): number {
  let score = board.slots * 10;
  let carries = 0;
  let tanks = 0;
  let recipientSlots = 0;
  for (const unit of board.units) {
    recipientSlots += itemSlots(unit);
    if (unit.role === 'carry') carries++;
    if (unit.role === 'tank' || unit.role === 'fighter') tanks++;
    score += 0.22 * Math.min(unit.cost, 5) + 0.11 * (context.seedPopularity.get(unit.id) ?? 0);
    if (unit.id === context.request.preferredCarryId) score += 4;
    if (unit.unlockCondition) score -= 0.65;
  }
  score += 3 * Math.min(carries, 2) + 2.5 * Math.min(tanks, 3);
  for (const [index, trait] of context.traits.entries()) {
    const current = board.counts[index];
    const requested = context.wanted.get(index) ?? 0;
    const emblem = context.wantedEmblems.get(index);
    if (!current && !requested) continue;
    const holders = emblem && board.units.filter(unit => itemSlots(unit) > 0 && !unit.traitIds.includes(trait.id) && canHold(unit, emblem)).length;
    const boost = Math.min(requested, holders ?? 0, recipientSlots);
    const possible = breakpoint(trait, current + boost);
    if (trait.breakpoints.length > 1) {
      const naturalTier = requested ? breakpoint(trait, current).tier : possible.tier;
      score += 3 * naturalTier + 8 * (possible.tier - naturalTier);
    }
    if (possible.next !== null && (current > 0 || boost > 0)) score += (current + boost) / possible.next * (requested ? 3.5 : 0.7);
    if (requested) score += 2.2 * boost;
  }
  return Math.round(score * 1_000);
}

function makeBoard(context: SearchContext, units: EmblemUnit[], counts?: Uint8Array): Board {
  const ordered = units.sort((left, right) => compareId(left.id, right.id));
  const slots = ordered.reduce((total, unit) => total + unit.slots, 0);
  const tallies = counts ?? new Uint8Array(context.traits.length);
  if (!counts) for (const unit of ordered) for (const index of context.native.get(unit.id) ?? []) tallies[index]++;
  const board: Board = { units: ordered, key: ordered.map(unit => unit.id).join('|'), slots, counts: tallies, potential: 0 };
  board.potential = estimateBoard(context, board);
  return board;
}

/** Build a deterministic one-star board from known eligible IDs for oracle fixtures. */
export function boardFromUnitIds(context: SearchContext, ids: readonly string[]): Board {
  const units = ids.map(id => context.byId.get(id));
  if (units.some(unit => !unit)) throw new RangeError('Unknown or ineligible board identity');
  const members = units.filter((unit): unit is EmblemUnit => unit !== undefined);
  if (new Set(members.map(groupId)).size !== members.length || members.reduce((slots, unit) => slots + unit.slots, 0) > context.level) {
    throw new RangeError('Board identities or occupied slots are invalid');
  }
  return makeBoard(context, members);
}

function adjustBoard(context: SearchContext, board: Board, add?: EmblemUnit, remove?: EmblemUnit): Board {
  const counts = board.counts.slice();
  if (remove) for (const index of context.native.get(remove.id) ?? []) counts[index]--;
  if (add) for (const index of context.native.get(add.id) ?? []) counts[index]++;
  const members = board.units.filter(unit => unit.id !== remove?.id);
  if (add) members.push(add);
  return makeBoard(context, members, counts);
}

function addWithinLevel(context: SearchContext, incoming: readonly string[], initial: readonly EmblemUnit[] = []): Board {
  const units = [...initial];
  const seen = new Set(units.map(groupId));
  let slots = units.reduce((total, unit) => total + unit.slots, 0);
  for (const id of incoming) {
    const candidate = context.byId.get(id);
    if (!candidate || slots + candidate.slots > context.level || seen.has(groupId(candidate))) continue;
    units.push(candidate);
    seen.add(groupId(candidate));
    slots += candidate.slots;
  }
  return makeBoard(context, units);
}

const boardOrder = (a: Board, b: Board) => b.potential - a.potential || compareId(a.key, b.key);

function prioritize(context: SearchContext, board: Board, unit: EmblemUnit): number {
  let score = (context.seedPopularity.get(unit.id) ?? 0) * 0.22 + Math.min(5, unit.cost) * 0.32;
  if (unit.id === context.request.preferredCarryId) score += 12;
  if (!board.units.some(existing => existing.role === unit.role) && (unit.role === 'tank' || unit.role === 'carry')) score += 4;
  for (const index of context.native.get(unit.id) ?? []) {
    const trait = context.traits[index];
    const count = board.counts[index] + (context.wanted.get(index) ?? 0);
    const active = breakpoint(trait, count);
    if (active.next === count + 1) score += 4.2;
    if (context.wanted.has(index)) score += 3;
    if (count > 0) score += 0.8;
  }
  return score;
}

function candidatePool(context: SearchContext, board: Board, limit: number, eligible: (unit: EmblemUnit) => boolean = () => true): EmblemUnit[] {
  const current = new Set(board.units.map(unit => unit.id));
  return context.units.filter(unit => !current.has(unit.id) && eligible(unit)).map(unit => ({ unit, score: prioritize(context, board, unit) }))
    .sort((a, b) => b.score - a.score || compareId(a.unit.id, b.unit.id)).slice(0, limit).map(({ unit }) => unit);
}

function grow(context: SearchContext, from: Board, budget: Budget, variation = 0): Board {
  let result = from;
  while (result.slots < context.level && budget.visit()) {
    const used = new Set(result.units.map(groupId));
    const available = candidatePool(context, result, 3, unit => !used.has(groupId(unit)) && result.slots + unit.slots <= context.level);
    const next = available[variation % Math.min(available.length, 3)];
    if (!next) return result;
    result = adjustBoard(context, result, next);
  }
  return result;
}

function seedPriority(context: SearchContext, seed: EmblemSeed): number {
  let priority = 0;
  for (const { unitId } of seed.units) {
    const unit = context.byId.get(unitId);
    if (!unit) continue;
    if (unitId === context.request.preferredCarryId) priority += 5;
    if (context.requiredIds.has(unitId)) priority += 3;
    for (const trait of context.native.get(unitId) ?? []) if (context.wanted.has(trait)) priority += 2;
  }
  return priority;
}

export function searchBoards(
  context: SearchContext, profile: SearchProfile, budget: Budget, progressionAnchor?: readonly string[],
): Board[] {
  const required = [...context.requiredIds].flatMap(id => {
    const unit = context.byId.get(id);
    return unit ? [unit] : [];
  });
  const candidates = new Map<string, Board>();
  const add = (board: Board) => {
    if (board.units.length && !candidates.has(board.key)) candidates.set(board.key, board);
  };
  const minimum = makeBoard(context, required.slice());
  add(minimum);
  if (progressionAnchor) {
    const base = addWithinLevel(context, progressionAnchor, required);
    const grown = grow(context, base, budget);
    add(grown);
    for (const unit of candidatePool(context, grown, profile.candidates > 7 ? 3 : 2)) {
      if (!budget.visit()) break;
      if (grown.slots + unit.slots <= context.level && !grown.units.some(existing => groupId(existing) === groupId(unit))) {
        add(adjustBoard(context, grown, unit));
      }
      for (const removed of grown.units) {
        if (context.requiredIds.has(removed.id) || grown.slots + unit.slots - removed.slots > context.level
          || grown.units.some(existing => existing !== removed && groupId(existing) === groupId(unit))) continue;
        // Keep a small candidate certification allowance for this level.
        if (budget.remaining() <= 3) break;
        if (!budget.visit()) break;
        add(adjustBoard(context, grown, unit, removed));
      }
    }
    // Always score the board that preserves the anchor, even if a swap ranks higher in the heuristic.
    return [grown, ...[...candidates.values()].filter(board => board.key !== grown.key).sort(boardOrder).slice(0, 2)]
      .filter(board => board.units.length > 0);
  }

  const preferred = context.byId.get(context.request.preferredCarryId ?? '');
  const preferredBase = preferred && (preferred.role === 'carry' || preferred.role === 'fighter')
    ? addWithinLevel(context, [preferred.id], required) : undefined;
  if (preferredBase?.units.some(unit => unit.id === preferred?.id)) {
    add(grow(context, preferredBase, budget));
  }
  const seedList = context.rules.seeds.map(seed => ({ seed, priority: seedPriority(context, seed) }))
    .sort((left, right) => right.priority - left.priority || compareId(left.seed.id, right.seed.id)).slice(0, profile.seeds);
  for (const [index, { seed }] of seedList.entries()) {
    if (!budget.visit()) break;
    const core = [...new Set([...(seed.carryIds ?? []).slice(0, 1), ...(seed.tankIds ?? []).slice(0, 1), ...seed.units.map(unit => unit.unitId)])];
    const from = addWithinLevel(context, core, required);
    add(from);
    if (from.slots < context.level) add(grow(context, from, budget));
    if (index < 3 && preferredBase?.units.some(unit => unit.id === preferred?.id) && !from.units.some(unit => unit.id === preferred?.id)) {
      add(grow(context, addWithinLevel(context, core, preferredBase.units), budget));
    }
  }
  if (candidates.size < 2) {
    for (let variation = 0; variation < 3 && !budget.stopped(); variation++) add(grow(context, minimum, budget, variation));
  }
  const sortedSeeds = [...candidates.values()].sort(boardOrder);
  const seedFinalists = sortedSeeds.slice(0, profile.finalists);
  const preferredFinalist = preferred && sortedSeeds.find(board => board.units.some(unit => unit.id === preferred.id));
  if (preferredFinalist && !seedFinalists.includes(preferredFinalist)) seedFinalists.push(preferredFinalist);
  if (context.request.mode === 'v1' || budget.stopped()) return seedFinalists;

  for (let variation = 0; variation < 3 && !budget.stopped(); variation++) add(grow(context, minimum, budget, variation));

  budget.phase('search');
  let beam = [...candidates.values()].sort(boardOrder).slice(0, profile.width);
  let best = beam[0]?.potential ?? 0;
  let plateau = 0;
  // The progression generator has its own budget. Only reserve for shortlist certification here.
  const reserve = 2 * profile.finalists;
  for (let depth = 0; depth < profile.depth && beam.length && plateau < 3; depth++) {
    if (budget.remaining() <= reserve || budget.stopped()) break;
    const neighbors: Board[] = [];
    const depthAllowance = Math.floor((budget.remaining() - reserve) / (profile.depth - depth));
    const perBoard = Math.max(1, Math.ceil(depthAllowance / beam.length));
    for (const board of beam) {
      if (neighbors.length >= depthAllowance) break;
      const cutoff = Math.min(depthAllowance, neighbors.length + perBoard);
      const removals = board.units.filter(unit => !context.requiredIds.has(unit.id))
        .sort((left, right) => prioritize(context, board, left) - prioritize(context, board, right) || compareId(left.id, right.id));
      for (const unit of candidatePool(context, board, profile.candidates)) {
        for (const removed of [undefined, ...removals]) {
          if (neighbors.length >= cutoff || budget.remaining() <= reserve || budget.stopped()) break;
          if (board.slots + unit.slots - (removed?.slots ?? 0) > context.level
            || board.units.some(existing => existing !== removed && groupId(existing) === groupId(unit))) continue;
          const key = [...board.units.filter(existing => existing !== removed).map(existing => existing.id), unit.id].sort(compareId).join('|');
          if (candidates.has(key)) continue;
          if (!budget.visit()) break;
          const result = adjustBoard(context, board, unit, removed);
          candidates.set(key, result);
          neighbors.push(result);
        }
      }
      for (const removed of removals) {
        if (neighbors.length >= cutoff || budget.remaining() <= reserve || budget.stopped()) break;
        const key = board.units.filter(unit => unit !== removed).map(unit => unit.id).join('|');
        if (!key || candidates.has(key)) continue;
        if (!budget.visit()) break;
        const result = adjustBoard(context, board, undefined, removed);
        candidates.set(key, result);
        neighbors.push(result);
      }
    }
    beam = neighbors.sort(boardOrder).slice(0, profile.width);
    const nextBest = beam[0]?.potential ?? 0;
    plateau = nextBest > best ? 0 : plateau + 1;
    best = Math.max(best, nextBest);
  }
  if (budget.remaining() <= reserve) budget.capSearch();
  // Keep V1's shortlist even when incremental estimates favor completely different boards.
  // A completed V2 run can therefore retain any better-scoring certified V1 plan.
  const seedKeys = new Set(seedFinalists.map(board => board.key));
  const optimized = [...candidates.values()].filter(board => !seedKeys.has(board.key)).sort(boardOrder).slice(0, profile.finalists);
  return [...seedFinalists, ...optimized];
}
