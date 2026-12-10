import assert from 'node:assert/strict';
import { makeEmblemRules } from '../src/lib/emblem-lab/catalog';
import { EMBLEM_LEVELS, recommendEmblemTeams, validateEmblemPlan } from '../src/lib/emblem-lab/engine';
import type { EmblemControl, EmblemLevel, EmblemPlan, EmblemProgressionStep, EmblemRequest, EmblemRules } from '../src/lib/emblem-lab/types';
import { SHOP_ODDS_BY_LEVEL } from '../src/lib/tft-shop';
import { EMBLEM_FIXTURE_IDS as emblems } from './emblem-lab-fixtures';

const before = process.argv.includes('--before');
const LOAD = 3_000;
const SEED = 0x0e4b19;
const levels: readonly EmblemLevel[] = EMBLEM_LEVELS;
const rules = makeEmblemRules();
assert.ok(rules);
const roster = new Map(rules.units.map(unit => [unit.id, unit]));
const nonUnlocks = rules.units.filter(unit => !unit.unlockCondition);
const carries = nonUnlocks.filter(unit => unit.role === 'carry' || unit.role === 'fighter');
const sampleItems = ['TFT_Item_InfinityEdge', 'TFT_Item_WarmogsArmor', 'TFT_Item_ThiefsGloves', 'TFT_Item_Deathblade']
  .filter(id => rules.items.some(item => item.id === id));

let state = SEED;
function randomIndex(size: number): number {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return (state >>> 0) % size;
}

const sorted = (ids: readonly string[]) => [...ids].sort().join('|');
function subset(before: readonly string[], after: readonly string[]) {
  const remaining = [...after];
  for (const id of before) {
    const index = remaining.indexOf(id);
    if (index === -1) return false;
    remaining.splice(index, 1);
  }
  return true;
}

function illegalShop(plan: EmblemPlan, request: EmblemRequest): boolean {
  return plan.units.some(({ unitId }) => {
    const unit = roster.get(unitId)!;
    // Independent source of odds. Above-five verified unlocks use the Legendary tier.
    const tier = Math.min(unit.cost, 5);
    return SHOP_ODDS_BY_LEVEL[plan.level][tier - 1] <= 0 && !request.ownedUnitIds?.includes(unitId);
  });
}

function certifyInventory(request: EmblemRequest, plan: EmblemPlan) {
  assert.equal(sorted([...plan.units.flatMap(unit => unit.emblemIds), ...plan.unusedEmblems.map(item => item.id)]), sorted(request.emblemIds));
  assert.equal(sorted([...plan.units.flatMap(unit => unit.itemIds), ...plan.unusedItemIds]), sorted(request.itemIds ?? []));
}

function certifyTransition(earlier: EmblemProgressionStep, step: EmblemProgressionStep): boolean {
  let valid = true;
  const current = new Map(step.plan.units.map(unit => [unit.unitId, unit]));
  const sold = earlier.plan.units.filter(unit => !current.has(unit.unitId));
  for (const unit of earlier.plan.units) {
    const retained = current.get(unit.unitId);
    if (retained) valid &&= subset(unit.emblemIds, retained.emblemIds) && subset(unit.itemIds, retained.itemIds);
  }
  if (!before) {
    assert.equal(sorted(step.removedUnitIds), sorted(sold.map(unit => unit.unitId)));
    assert.deepEqual(step.releasedEquipment, sold.filter(unit => unit.emblemIds.length || unit.itemIds.length)
      .map(({ unitId, emblemIds, itemIds }) => ({ unitId, emblemIds, itemIds })));
    for (const [from, to, change] of [
      [earlier.plan.carryId, step.plan.carryId, step.carryChange],
      [earlier.plan.tankId, step.plan.tankId, step.tankChange],
    ] as const) {
      if (from && from !== to) {
        assert.equal(change?.from, from);
        assert.equal(change?.to, to);
        assert.ok(change?.reason);
      }
    }
  }
  return valid;
}

function emblemGain(board: EmblemPlan, rules: EmblemRules) {
  return board.traits.reduce((sum, row) => {
    const trait = rules.traits.find(trait => trait.id === row.traitId);
    return sum + (trait?.breakpoints.filter(step => !step.questOnly && step.count > row.baseline && step.count <= row.active).length ?? 0);
  }, 0);
}

function requestAt(index: number) {
  const level = levels[index % levels.length];
  const includeProgression = index % 13 === 0;
  const emblemCount = 1 + randomIndex(6);
  const emblemIds = Array.from({ length: emblemCount }, () => rules!.emblems[randomIndex(rules!.emblems.length)].id);
  if (index % 4 === 0 && emblemIds.length > 1) emblemIds[1] = emblemIds[0];
  const permitOwnership = index % 37 === 0 && level <= 6;
  const forced = index % 7 === 0 ? nonUnlocks[randomIndex(nonUnlocks.length)].id : undefined;
  const selected = carries[randomIndex(carries.length)].id;
  const excluded = index % 11 === 0 ? nonUnlocks[randomIndex(nonUnlocks.length)].id : undefined;
  const request: EmblemRequest = {
    level, emblemIds, includeProgression,
    mode: Math.floor(index / levels.length) % 2 === 0 ? 'v1' : 'v2',
    budget: Math.floor(index / (2 * levels.length)) % 2 === 0 ? 'low' : 'standard',
    itemIds: Array.from({ length: randomIndex(7) }, () => sampleItems[randomIndex(sampleItems.length)]),
    ...(permitOwnership ? { requiredUnitIds: ['DA_MissFortune19'], ownedUnitIds: ['DA_MissFortune19'] }
      : forced ? { requiredUnitIds: [forced] } : {}),
    ...(index % 9 === 0 ? { preferredCarryId: selected } : {}),
    ...(excluded ? { excludedUnitIds: [excluded] } : {}),
  };
  const cancelled = index % 101 === 0;
  const deadline = !cancelled && index % 103 === 0;
  const control: EmblemControl = cancelled ? { cancelled: () => true }
    : deadline ? { now: () => 0, deadlineMs: 0 } : {};
  return { request, control, interrupted: cancelled || deadline };
}

const lowerCases: { emblemId: string; level: EmblemLevel; plans: number; shopFailures: number; gain: number; placed: number }[] = [];
for (const emblem of rules.emblems) for (const level of levels) {
  const request: EmblemRequest = { level, emblemIds: [emblem.id], includeProgression: false };
  const result = recommendEmblemTeams(rules, request);
  const overall = result.plans.find(plan => plan.id === result.strategies.overall);
  lowerCases.push({ emblemId: emblem.id, level, plans: result.plans.length,
    shopFailures: result.plans.filter(plan => illegalShop(plan, request)).length,
    gain: overall ? emblemGain(overall, rules) : 0,
    placed: overall ? request.emblemIds.length - overall.unusedEmblems.length : 0 });
}

const repros = [
  { emblemIds: [emblems.heartsteel, rules.emblems.find(emblem => emblem.id.includes('Renegade'))!.id], level: 6, budget: 'low' },
  ...([8, 9] as const).flatMap(level => (['v1', 'v2'] as const).flatMap(mode =>
    (['low', 'standard'] as const).map(budget => ({ emblemIds: [emblems.rock, emblems.rock], level, mode, budget })))),
] satisfies EmblemRequest[];
const reproResults = repros.map(request => {
  const response = recommendEmblemTeams(rules, request);
  const top = response.plans.find(plan => plan.id === response.strategies.overall);
  return {
    request, topShopFailure: top ? illegalShop(top, request) : null,
    path: response.progression.map(step => ({
      level: step.level, carry: step.plan.carryId, tank: step.plan.tankId,
      shopFailure: illegalShop(step.plan, request),
      holders: step.plan.units.filter(unit => unit.emblemIds.length).map(unit => ({ unit: unit.unitId, ids: unit.emblemIds })),
    })),
    transitionsInvalid: response.progression.filter((step, index, steps) => index > 0 && !certifyTransition(steps[index - 1], step)).length,
  };
});

const metrics = {
  plans: 0, paths: 0, steps: 0, transitions: 0, boardErrors: 0, shopFailures: 0, invalidTransitions: 0, statusErrors: 0,
  noPlan: 0, reserved: 0, exhausted: 0, timedOut: 0, cancelled: 0, completePaths: 0, impossible: 0,
  preferredEligible: 0, preferredMet: 0, overallUsed: 0, requestedEmblems: 0, overallGain: 0,
};
const latency: Record<string, number[]> = { search: [], progression: [] };
let peakHeapBytes = process.memoryUsage().heapUsed;
for (let index = 0; index < LOAD; index++) {
  const { request, control, interrupted } = requestAt(index);
  const start = performance.now();
  const response = recommendEmblemTeams(rules, request, control);
  const duration = performance.now() - start;
  if (!interrupted) latency[request.includeProgression ? 'progression' : 'search'].push(duration);
  const top = response.plans.find(plan => plan.id === response.strategies.overall);
  if (!top) metrics.noPlan++;
  if (response.budget.reserveReached) metrics.reserved++;
  if (response.budget.exhausted) metrics.exhausted++;
  if (response.budget.timedOut) metrics.timedOut++;
  if (response.budget.cancelled) metrics.cancelled++;
  if (response.issues.some(issue => issue.code.startsWith('required-unit'))) metrics.impossible++;
  if ((response.budget.timedOut || response.budget.cancelled) && response.issues.some(issue => issue.code === 'no-legal-plan')) metrics.statusErrors++;
  if (top) {
    metrics.overallUsed += request.emblemIds.length - top.unusedEmblems.length;
    metrics.requestedEmblems += request.emblemIds.length;
    metrics.overallGain += emblemGain(top, rules);
    const preferred = request.preferredCarryId ? roster.get(request.preferredCarryId) : undefined;
    if (preferred && !request.excludedUnitIds?.includes(preferred.id)
      && (SHOP_ODDS_BY_LEVEL[request.level][preferred.cost - 1] > 0 || request.ownedUnitIds?.includes(preferred.id))) {
      metrics.preferredEligible++;
      metrics.preferredMet += Number(top.carryId === preferred.id);
    }
  }
  const certify = (plan: EmblemPlan) => {
    certifyInventory(request, plan);
    const errors = validateEmblemPlan(rules, { ...request, level: plan.level }, plan);
    if (errors.length) metrics.boardErrors++;
    if (illegalShop(plan, request)) metrics.shopFailures++;
  };
  metrics.plans += response.plans.length;
  response.plans.forEach(certify);
  const paths = before ? (response.progression.length ? [{ planId: response.progression.find(step => step.level === request.level)?.plan.id,
    steps: response.progression, missing: [] }] : []) : Object.values(response.progressions);
  if (request.includeProgression && response.plans.length && !before) assert.equal(paths.length, response.plans.length);
  for (const path of paths) {
    assert.ok(path);
    const target = response.plans.find(plan => plan.id === path.planId);
    assert.ok(target);
    assert.deepEqual(path.steps.find(step => step.level === request.level)?.plan, target);
    if (!before) assert.equal(path.steps.length + path.missing.length, levels.length);
    metrics.paths++;
    metrics.completePaths += Number(path.steps.length === levels.length);
    metrics.steps += path.steps.length;
    for (const [stepIndex, step] of path.steps.entries()) {
      certify(step.plan);
      if (stepIndex === 0) continue;
      metrics.transitions++;
      if (!certifyTransition(path.steps[stepIndex - 1], step)) metrics.invalidTransitions++;
    }
  }
  if (index % 20 === 0) peakHeapBytes = Math.max(peakHeapBytes, process.memoryUsage().heapUsed);
}
if (!before) {
  assert.equal(metrics.boardErrors, 0);
  assert.equal(metrics.shopFailures, 0);
  assert.equal(metrics.invalidTransitions, 0);
  assert.equal(metrics.statusErrors, 0);
  assert.equal(lowerCases.reduce((sum, row) => sum + row.shopFailures, 0), 0);
}
function quantiles(values: number[]) {
  const ordered = [...values].sort((a, b) => a - b);
  const q = (percentile: number) => +(ordered[Math.max(0, Math.ceil(ordered.length * percentile) - 1)] ?? 0).toFixed(2);
  return { count: values.length, p50Ms: q(0.5), p95Ms: q(0.95), p99Ms: q(0.99), maxMs: q(1) };
}
console.log(JSON.stringify({
  seed: SEED, requests: LOAD, before, metrics,
  latency: { search: quantiles(latency.search), withProgression: quantiles(latency.progression) },
  sampledPeakHeapMiB: +(peakHeapBytes / 2 ** 20).toFixed(1), lowerCases, reproResults,
}, null, 2));
