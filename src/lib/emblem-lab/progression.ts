import { scoreBoard, type ScoredPlan } from './scoring';
import { compareId, makeBudget, makeSearchContext, searchBoards, type SearchProfile } from './search';
import {
  EMBLEM_LEVELS,
  type EmblemControl, type EmblemLevel, type EmblemPlan, type EmblemProgression,
  type EmblemProgressionStep, type EmblemRequest, type EmblemRules, type EmblemSearchBudget,
} from './types';

function containsCopies(available: readonly string[], needed: readonly string[]): boolean {
  const stock = new Map<string, number>();
  for (const copy of available) stock.set(copy, (stock.get(copy) ?? 0) + 1);
  for (const copy of needed) {
    const count = stock.get(copy) ?? 0;
    if (count === 0) return false;
    stock.set(copy, count - 1);
  }
  return true;
}

function sameStock(previous: readonly string[], next: readonly string[]): boolean {
  return previous.length === next.length && containsCopies(previous, next);
}

function inventory(plan: EmblemPlan) {
  return {
    emblems: [...plan.units.flatMap(unit => unit.emblemIds), ...plan.unusedEmblems.map(item => item.id)],
    items: [...plan.units.flatMap(unit => unit.itemIds), ...plan.unusedItemIds],
  };
}

/** Independent state transition certificate. Equipment can only leave a holder when that unit is sold. */
export function validateProgressionTransition(previous: EmblemPlan, next: EmblemPlan): string[] {
  const errors: string[] = [];
  if (next.level <= previous.level) errors.push('progression-level-order');
  const start = inventory(previous);
  const end = inventory(next);
  if (!sameStock(start.emblems, end.emblems)) errors.push('progression-emblem-inventory');
  if (!sameStock(start.items, end.items)) errors.push('progression-item-inventory');
  const nextHolders = new Map(next.units.map(unit => [unit.unitId, unit]));
  for (const unit of previous.units) {
    const kept = nextHolders.get(unit.unitId);
    if (!kept) continue;
    if (!containsCopies(kept.emblemIds, unit.emblemIds)) errors.push(`retained-emblems:${unit.unitId}`);
    if (!containsCopies(kept.itemIds, unit.itemIds)) errors.push(`retained-items:${unit.unitId}`);
  }
  return errors;
}

function describeStep(plan: EmblemPlan, previous?: EmblemPlan): EmblemProgressionStep {
  const oldUnits = previous?.units ?? [];
  const previousIds = new Set(oldUnits.map(unit => unit.unitId));
  const currentIds = new Set(plan.units.map(unit => unit.unitId));
  const earlier = new Map(previous?.traits.map(trait => [trait.traitId, trait.active]));
  const later = new Map(plan.traits.map(trait => [trait.traitId, trait.active]));
  const sold = oldUnits.filter(unit => !currentIds.has(unit.unitId));
  const roleChange = (from?: string, to?: string) => from && from !== to
    ? { from, to, reason: currentIds.has(from) ? 'role-reassigned' as const : 'target-lineup' as const } : undefined;
  return {
    level: plan.level,
    plan,
    keptUnitIds: plan.units.map(unit => unit.unitId).filter(id => previousIds.has(id)),
    addedUnitIds: plan.units.map(unit => unit.unitId).filter(id => !previousIds.has(id)),
    removedUnitIds: sold.map(unit => unit.unitId),
    releasedEquipment: sold.filter(unit => unit.emblemIds.length || unit.itemIds.length)
      .map(({ unitId, emblemIds, itemIds }) => ({ unitId, emblemIds, itemIds })),
    carryChange: roleChange(previous?.carryId, plan.carryId),
    tankChange: roleChange(previous?.tankId, plan.tankId),
    traitChanges: [...new Set([...earlier.keys(), ...later.keys()])].sort(compareId).flatMap(traitId => {
      const from = earlier.get(traitId) ?? 0;
      const to = later.get(traitId) ?? 0;
      return from === to ? [] : [{ traitId, from, to }];
    }),
  };
}

function anchorPriority(plan: EmblemPlan): string[] {
  return [...new Set([
    plan.carryId, plan.tankId,
    ...[...plan.units].sort((left, right) => right.emblemIds.length - left.emblemIds.length
      || right.itemIds.length - left.itemIds.length || compareId(left.unitId, right.unitId)).map(unit => unit.unitId),
  ])].filter((id): id is string => id !== undefined);
}

function continuity(plan: EmblemPlan, anchor: EmblemPlan, reverse: boolean) {
  const retainedIds = new Set(anchor.units.map(unit => unit.unitId));
  const currentTiers = new Map(plan.traits.map(trait => [trait.traitId, trait.active]));
  return {
    carry: Number(Boolean(anchor.carryId && plan.carryId === anchor.carryId)),
    tank: Number(Boolean(anchor.tankId && plan.tankId === anchor.tankId)),
    lost: reverse ? 0 : anchor.traits.reduce((sum, trait) => sum + Number(trait.active > (currentTiers.get(trait.traitId) ?? 0)), 0),
    retained: plan.units.filter(unit => retainedIds.has(unit.unitId)).length,
  };
}

export function buildEmblemProgressions(
  rules: EmblemRules, request: EmblemRequest, targets: readonly EmblemPlan[], profile: SearchProfile,
  control: EmblemControl, searchBudget: EmblemSearchBudget,
  isLegal: (request: EmblemRequest, plan: EmblemPlan) => boolean,
): { paths: Record<string, EmblemProgression>; budget: EmblemSearchBudget } {
  const paths = targets.map(target => ({
    target, boards: new Map<EmblemLevel, EmblemPlan>([[target.level, target]]),
    missing: [] as EmblemProgression['missing'], higher: target, lower: target,
  }));
  const order = [
    ...EMBLEM_LEVELS.filter(level => level > request.level),
    ...EMBLEM_LEVELS.filter(level => level < request.level).reverse(),
  ];
  const maximum = profile.progression * order.length * targets.length;
  let visited = 0;
  let timedOut = false;
  let cancelled = false;
  let exhausted = false;
  const progress = (stepVisits = 0) => control.onProgress?.({
    phase: 'progression', visited: searchBudget.visited + visited + stepVisits, maximum: searchBudget.visited + maximum,
  });
  progress();
  for (const level of order) {
    const adjusted = { ...request, level };
    const reverse = level < request.level;
    const context = makeSearchContext(rules, adjusted, level);
    const required = [...context.requiredIds].map(id => context.byId.get(id));
    const fits = required.every(Boolean) && required.reduce((n, unit) => n + (unit?.slots ?? 0), 0) <= level;
    for (const path of paths) {
      if (!fits) { path.missing.push({ level, reason: 'constraints' }); continue; }
      const budget = makeBudget(profile.progression, {
        ...control,
        onProgress: ({ visited: stepVisits }) => progress(stepVisits),
      });
      const anchor = reverse ? path.lower : path.higher;
      const options: { scored: ScoredPlan; stability: ReturnType<typeof continuity> }[] = [];
      if (!budget.stopped()) for (const board of searchBoards(context, profile, budget, anchorPriority(anchor))) {
        if (!budget.visit()) break;
        const scored = scoreBoard(context, board, {
          locked: anchor.units,
          exactLocked: reverse,
          carryId: anchor.carryId,
          tankId: anchor.tankId,
        });
        const { plan } = scored;
        if (!isLegal(adjusted, plan) || (reverse
          ? validateProgressionTransition(plan, anchor)
          : validateProgressionTransition(anchor, plan)).length) continue;
        options.push({ scored, stability: continuity(plan, anchor, reverse) });
      }
      const usage = budget.snapshot();
      visited += usage.visited;
      timedOut ||= usage.timedOut;
      cancelled ||= usage.cancelled;
      exhausted ||= usage.exhausted;
      options.sort((left, right) => right.stability.carry - left.stability.carry || right.stability.tank - left.stability.tank
        || left.stability.lost - right.stability.lost || right.scored.slots - left.scored.slots
        || right.stability.retained - left.stability.retained
        || right.scored.plan.score.total - left.scored.plan.score.total || compareId(left.scored.plan.id, right.scored.plan.id));
      const best = options[0]?.scored.plan;
      if (!best) {
        path.missing.push({ level, reason: usage.cancelled ? 'cancelled' : usage.timedOut ? 'timeout'
          : usage.exhausted ? 'progression-budget' : 'no-legal-plan' });
        continue;
      }
      path.boards.set(level, best);
      if (reverse) path.lower = best;
      else path.higher = best;
    }
    progress();
  }
  const byTarget = Object.fromEntries(paths.map(path => {
    const steps: EmblemProgressionStep[] = [];
    for (const level of EMBLEM_LEVELS) {
      const plan = path.boards.get(level);
      if (plan) steps.push(describeStep(plan, steps.at(-1)?.plan));
    }
    return [path.target.id, { planId: path.target.id, steps, missing: path.missing }];
  }));
  return {
    paths: byTarget,
    budget: { visited, maximum, exhausted, timedOut, cancelled, reserveReached: false,
      status: cancelled ? 'cancelled' : timedOut ? 'timed-out' : exhausted ? 'exhausted' : 'completed' },
  };
}
