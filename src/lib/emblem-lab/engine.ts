import { canHold, equipmentSlots, itemSlots } from './placement';
import { emblemUnitAvailability, eligibleUnit } from './availability';
import { buildEmblemProgressions } from './progression';
import { compareOverall, rankedEvidence, scoreBoard, type ScoredPlan } from './scoring';
import { breakpoint, compareId, groupId, makeBudget, makeSearchContext, searchBoards, SEARCH_PROFILES } from './search';
import { EMBLEM_LEVELS } from './types';
import type {
  EmblemControl, EmblemIssue, EmblemPlan, EmblemRequest, EmblemResponse, EmblemRules,
} from './types';

export { EMBLEM_ALGORITHM_VERSION, EMBLEM_LEVELS } from './types';
export { validateProgressionTransition } from './progression';

const byResult = (left: ScoredPlan, right: ScoredPlan) => right.plan.score.total - left.plan.score.total || compareId(left.plan.id, right.plan.id);

function requestIssues(rules: EmblemRules, request: EmblemRequest): { issues: EmblemIssue[]; fatal: boolean } {
  const issues: EmblemIssue[] = [];
  let fatal = false;
  if (!EMBLEM_LEVELS.includes(request.level)) return { issues: [{ code: 'invalid-level' }], fatal: true };
  if (!request.emblemIds.length) { issues.push({ code: 'no-emblems' }); fatal = true; }
  // One planned champion per slot, with at most three supported equipment slots per champion.
  if (request.emblemIds.length > 3 * request.level) { issues.push({ code: 'too-many-emblems' }); fatal = true; }
  if ((request.itemIds?.length ?? 0) > 30) { issues.push({ code: 'too-many-items' }); fatal = true; }
  const emblemSet = new Set(rules.emblems.map(emblem => emblem.id));
  const unknownEmblems = [...new Set(request.emblemIds.filter(id => !emblemSet.has(id)))].sort(compareId);
  if (unknownEmblems.length) { issues.push({ code: 'unknown-emblem', ids: unknownEmblems }); fatal ||= unknownEmblems.length === new Set(request.emblemIds).size; }
  const itemSet = new Set(rules.items.map(item => item.id));
  const unknownItems = [...new Set(request.itemIds?.filter(id => !itemSet.has(id)))].sort(compareId);
  if (unknownItems.length) issues.push({ code: 'unsupported-held-item', ids: unknownItems });
  const units = new Map(rules.units.map(unit => [unit.id, unit]));
  const distinctRequired = [...new Set(request.requiredUnitIds ?? [])];
  const required = distinctRequired.flatMap(id => {
    const unit = units.get(id);
    return unit ? [unit] : [];
  });
  for (const id of distinctRequired) {
    const unit = units.get(id);
    const reason = unit && emblemUnitAvailability(unit, { ...request, excludedUnitIds: [] }, request.level);
    if (unit && !reason) continue;
    fatal = true;
    if (reason === 'minimum-level') issues.push({ code: 'required-unit-level', ids: [id], requiredLevel: unit?.requiredLevel });
    else if (reason === 'locked') issues.push({ code: 'required-unit-locked', ids: [id] });
    else if (reason === 'shop') issues.push({ code: 'required-unit-unavailable', ids: [id] });
    else issues.push({ code: 'invalid-required-unit', ids: [id] });
  }
  const blocked = distinctRequired.filter(id => request.excludedUnitIds?.includes(id));
  if (blocked.length) { issues.push({ code: 'required-unit-conflict', ids: blocked }); fatal = true; }
  const conflictingForms = required.filter(unit => required.some(other => other !== unit && groupId(other) === groupId(unit)));
  if (conflictingForms.length) {
    issues.push({ code: 'required-unit-family-conflict', ids: conflictingForms.map(unit => unit.id) });
    fatal = true;
  }
  if (required.reduce((sum, unit) => sum + unit.slots, 0) > request.level) { issues.push({ code: 'required-units-exceed-level' }); fatal = true; }
  if (request.preferredCarryId) {
    const preferred = units.get(request.preferredCarryId);
    if (!preferred || !eligibleUnit(preferred, request, request.level) || !['carry', 'fighter'].includes(preferred.role)) {
      issues.push({ code: 'invalid-preferred-carry', ids: [request.preferredCarryId] });
    }
  }
  return { issues, fatal };
}

function strategies(sorted: ScoredPlan[]): EmblemResponse['strategies'] {
  const choose = (compare: (left: ScoredPlan, right: ScoredPlan) => number, accepts = (_: ScoredPlan) => true) =>
    sorted.filter(accepts).sort((left, right) => compare(left, right) || byResult(left, right))[0]?.plan.id;
  const complete = (entry: ScoredPlan) => !entry.plan.reasons.includes('partial-board');
  const balanced = (entry: ScoredPlan) => complete(entry) && Boolean(entry.plan.carryId && entry.plan.tankId);
  return {
    overall: choose(compareOverall),
    'emblem-value': choose((left, right) => right.emblemValueCount - left.emblemValueCount
      || right.emblemGain - left.emblemGain || right.emblemCount - left.emblemCount
      || right.plan.score.emblem - left.plan.score.emblem, entry => entry.emblemCount > 0),
    'stable-top-four': choose((left, right) => right.plan.score.achievability - left.plan.score.achievability,
      entry => entry.plan.provenance.kind === 'ranked' && balanced(entry)),
    'high-ceiling': choose((left, right) => right.ceiling - left.ceiling, balanced),
    budget: choose((left, right) => left.totalCost - right.totalCost, entry => balanced(entry) && entry.emblemCount > 0),
    creative: choose(byResult, entry => balanced(entry) && entry.emblemCount > 0 && entry.plan.provenance.kind === 'discovered'),
  };
}

export function recommendEmblemTeams(rules: EmblemRules, request: EmblemRequest, control: EmblemControl = {}): EmblemResponse {
  const profile = SEARCH_PROFILES[request.budget ?? 'standard'];
  const budget = makeBudget(profile.maximum, control);
  const scope = { setNumber: rules.setNumber, patch: rules.patch, rulesVersion: rules.rulesVersion };
  const { issues, fatal } = requestIssues(rules, request);
  const response: EmblemResponse = { scope, plans: [], strategies: {}, progression: [], progressions: {}, budget: budget.snapshot(), issues };

  if (!fatal && !budget.stopped()) {
    budget.phase('seeds');
    const context = makeSearchContext(rules, request, request.level);
    const found: ScoredPlan[] = [];
    for (const board of searchBoards(context, profile, budget)) {
      const mayContinue = budget.visit();
      // Finish at most one candidate if the deadline stopped expansion before any plan was certified.
      if (!mayContinue && (found.length > 0 || budget.snapshot().cancelled)) break;
      const scored = scoreBoard(context, board);
      if (!validateEmblemPlan(rules, request, scored.plan).length) found.push(scored);
      if (!mayContinue) break;
    }
    found.sort(byResult);
    const ranked = strategies(found);
    if (request.mode === 'v1') delete ranked.creative;
    response.strategies = Object.fromEntries(Object.entries(ranked).filter(([, id]) => Boolean(id)));
    const strategyIds = new Set(Object.values(response.strategies));
    response.plans = found.filter(({ plan }, index) => index < 8 || strategyIds.has(plan.id)).map(({ plan }) => plan);
    const target = response.plans.find(plan => plan.id === response.strategies.overall);
    if (target && request.preferredCarryId && target.carryId !== request.preferredCarryId
      && !issues.some(issue => issue.code === 'invalid-preferred-carry')) {
      issues.push({ code: 'preferred-carry-unmet', ids: [request.preferredCarryId] });
    }
    if (target && request.includeProgression !== false) {
      const { paths, budget: pathBudget } = buildEmblemProgressions(rules, request,
        [target, ...response.plans.filter(plan => plan !== target)], profile, control, budget.snapshot(),
        (adjusted, plan) => validateEmblemPlan(rules, adjusted, plan).length === 0);
      response.progressions = paths;
      response.progression = paths[target.id].steps;
      response.progressionBudget = pathBudget;
      if (paths[target.id].missing.length) issues.push({ code: 'progression-incomplete' });
    }
  }
  response.budget = budget.snapshot();
  if (!fatal && !response.plans.length && response.budget.status === 'completed') {
    issues.push({ code: response.budget.reserveReached ? 'search-reserve-reached' : 'no-legal-plan' });
  }
  if (response.budget.exhausted) issues.push({ code: 'budget-exhausted' });
  if (response.budget.timedOut) issues.push({ code: 'search-timeout' });
  if (response.budget.cancelled) issues.push({ code: 'cancelled' });
  if (response.progressionBudget) control.onProgress?.({
    phase: 'done', visited: response.budget.visited + response.progressionBudget.visited,
    maximum: response.budget.visited + response.progressionBudget.maximum,
  });
  else budget.phase('done');
  return response;
}

function inventoryEquals(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && [...left].sort(compareId).join('|') === [...right].sort(compareId).join('|');
}

/** Independent certificate used for fixtures and before returning plans. No ranking logic is needed. */
export function validateEmblemPlan(rules: EmblemRules, request: EmblemRequest, plan: EmblemPlan): string[] {
  const failures = new Set<string>();
  if (plan.level !== request.level || !EMBLEM_LEVELS.includes(plan.level)) failures.add('level');
  const units = new Map(rules.units.map(unit => [unit.id, unit]));
  const emblems = new Map(rules.emblems.map(emblem => [emblem.id, emblem]));
  const items = new Map(rules.items.map(item => [item.id, item]));
  const visited = new Set<string>();
  const usedGroups = new Set<string>();
  const allEmblems = plan.unusedEmblems.map(emblem => emblem.id);
  const allItems = [...plan.unusedItemIds];
  let slots = 0;
  const counts = new Map<string, number>();
  const natives = new Map<string, number>();
  for (const entry of plan.units) {
    const unit = units.get(entry.unitId);
    if (!unit || !eligibleUnit(unit, request, plan.level)) { failures.add('illegal-unit'); continue; }
    if (usedGroups.has(groupId(unit)) || visited.has(unit.id)) failures.add('duplicate-unit');
    visited.add(unit.id);
    usedGroups.add(groupId(unit));
    slots += unit.slots;
    const uniqueTraits = new Set(unit.traitIds);
    for (const id of uniqueTraits) {
      natives.set(id, (natives.get(id) ?? 0) + 1);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    for (const id of entry.emblemIds) {
      const emblem = emblems.get(id);
      allEmblems.push(id);
      if (!emblem || uniqueTraits.has(emblem.traitId) || !canHold(unit, emblem)) failures.add('illegal-emblem');
      if (emblem) {
        uniqueTraits.add(emblem.traitId);
        counts.set(emblem.traitId, (counts.get(emblem.traitId) ?? 0) + 1);
      }
    }
    allItems.push(...entry.itemIds);
    let occupied = entry.emblemIds.length;
    const uniqueItems = new Set<string>();
    for (const id of [...entry.itemIds, ...entry.suggestedItemIds]) {
      const item = items.get(id);
      if (!item || !canHold(unit, item) || (item.unique && uniqueItems.has(id))) failures.add('illegal-item');
      occupied += equipmentSlots(item);
      if (item?.unique) uniqueItems.add(id);
    }
    if (occupied > itemSlots(unit)) failures.add('item-slots');
  }
  if (slots > plan.level || !plan.units.length) failures.add('board-slots');
  if (request.requiredUnitIds?.some(id => !visited.has(id))) failures.add('required-unit');
  if (!inventoryEquals(allEmblems, request.emblemIds)) failures.add('emblem-inventory');
  if (!inventoryEquals(allItems, request.itemIds ?? [])) failures.add('item-inventory');
  if ((plan.carryId && !visited.has(plan.carryId)) || (plan.tankId && !visited.has(plan.tankId)) || (plan.carryId && plan.carryId === plan.tankId)) failures.add('role-unit');

  const rows = new Map(plan.traits.map(trait => [trait.traitId, trait]));
  let expectedRows = 0;
  for (const trait of rules.traits) {
    const count = counts.get(trait.id) ?? 0;
    if (!count) continue;
    expectedRows++;
    const { active, next } = breakpoint(trait, count);
    const row = rows.get(trait.id);
    if (!row || row.count !== count || row.active !== active || row.next !== next || row.baseline !== breakpoint(trait, natives.get(trait.id) ?? 0).active) failures.add('trait-count');
  }
  if (expectedRows !== plan.traits.length) failures.add('trait-count');
  if (plan.provenance.kind === 'ranked') {
    const seed = rules.seeds.find(entry => entry.id === plan.provenance.seedId);
    const evidence = seed && rankedEvidence(rules, seed);
    const attached = plan.provenance.ranked;
    if (!seed || evidence?.exactBoard !== true || !attached || evidence.patch !== attached.patch
      || evidence.setNumber !== attached.setNumber || evidence.region !== attached.region || evidence.rank !== attached.rank
      || evidence.sample !== attached.sample || attached.exactBoard !== true
      || !inventoryEquals(seed.units.map(unit => unit.unitId), plan.units.map(unit => unit.unitId))
      || plan.units.some(unit => !inventoryEquals(seed.units.find(entry => entry.unitId === unit.unitId)?.itemIds ?? [], [...unit.emblemIds, ...unit.itemIds]))) failures.add('ranked-provenance');
  } else if (plan.provenance.ranked) failures.add('ranked-provenance');
  return [...failures];
}
