import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeEmblemRules, canonicalEmblemLabItemId } from '../src/lib/emblem-lab/catalog';
import { EMBLEM_LEVELS, recommendEmblemTeams, validateEmblemPlan, validateProgressionTransition } from '../src/lib/emblem-lab/engine';
import { SHOP_ODDS_BY_LEVEL } from '../src/lib/tft-shop';
import { boardFromUnitIds, makeSearchContext } from '../src/lib/emblem-lab/search';
import { scoreBoard } from '../src/lib/emblem-lab/scoring';
import type { EmblemPlan, EmblemRequest, EmblemResponse, EmblemRules } from '../src/lib/emblem-lab/types';
import { EMBLEM_FIXTURE_IDS, LIVE_EMBLEM_CASES, reducedEmblemRules } from './emblem-lab-fixtures';

const real = makeEmblemRules();
assert.ok(real, 'reviewed Set 19 playable catalog');

function verifyResponse(rules: EmblemRules, request: EmblemRequest, result: EmblemResponse): void {
  const { setNumber, patch, rulesVersion } = rules;
  assert.deepEqual(result.scope, { setNumber, patch, rulesVersion });
  assert.ok(result.budget.visited <= result.budget.maximum);
  assert.equal(new Set(result.plans.map(plan => plan.id)).size, result.plans.length);
  assert.equal(new Set(result.plans.map(plan => plan.units.map(unit => unit.unitId).sort().join('|'))).size, result.plans.length);
  assert.ok(Object.values(result.strategies).every(id => result.plans.some(plan => plan.id === id)));
  assert.ok(result.plans.every((plan, index) => index === 0 || result.plans[index - 1].score.total >= plan.score.total));
  for (const plan of result.plans) {
    certify(rules, request, plan);
  }
  for (const path of Object.values(result.progressions)) {
    assert.ok(path);
    assert.equal(path.steps.find(step => step.level === request.level)?.plan.id, path.planId);
    assert.ok(result.plans.some(plan => plan.id === path.planId));
    for (const [index, step] of path.steps.entries()) {
      certify(rules, { ...request, level: step.level }, step.plan);
      const previous = path.steps[index - 1]?.plan;
      if (previous) assert.deepEqual(validateProgressionTransition(previous, step.plan), []);
    }
  }
}

function certify(rules: EmblemRules, request: EmblemRequest, plan: EmblemPlan): void {
  assert.deepEqual(validateEmblemPlan(rules, request, plan), [], plan.id);
  const emitted = [...plan.units.flatMap(unit => unit.emblemIds), ...plan.unusedEmblems.map(item => item.id)];
  assert.deepEqual(emitted.sort(), [...request.emblemIds].sort(), plan.id);
  const board = plan.units.map(entry => rules.units.find(unit => unit.id === entry.unitId)!);
  const marks = new Map(rules.emblems.map(emblem => [emblem.id, emblem.traitId]));
  const traitRows = rules.traits.flatMap(trait => {
    const native = board.filter(unit => unit.traitIds.includes(trait.id)).length;
    const granted = plan.units.flatMap(unit => unit.emblemIds).filter(id => marks.get(id) === trait.id).length;
    const count = native + granted;
    const thresholds = trait.breakpoints.filter(entry => !entry.questOnly).map(entry => entry.count).sort((a, b) => a - b);
    const maxThrough = (total: number) => thresholds.filter(threshold => threshold <= total).at(-1) ?? 0;
    return count === 0 ? [] : [{ traitId: trait.id, count, active: maxThrough(count),
      next: thresholds.find(threshold => threshold > count) ?? null, baseline: maxThrough(native) }];
  });
  assert.deepEqual([...plan.traits].sort(sortTraits), traitRows.sort(sortTraits), plan.id);
}

const sortTraits = (left: { traitId: string }, right: { traitId: string }) => left.traitId.localeCompare(right.traitId);

test('Set 19 Live only, verified localized fixtures and Prodigy canonical merge', () => {
  assert.equal(real.setNumber, 19);
  assert.equal(real.patch, '19.1');
  assert.equal(makeEmblemRules(18), null);
  assert.equal(makeEmblemRules(20), null);
  assert.equal(canonicalEmblemLabItemId(19, 'TFT_Emblem_CHANGEME'), EMBLEM_FIXTURE_IDS.prodigy);
  assert.equal(canonicalEmblemLabItemId(18, 'TFT_Emblem_CHANGEME'), 'TFT_Emblem_CHANGEME');
  for (const id of new Set(LIVE_EMBLEM_CASES.flatMap(fixture => fixture.request.emblemIds))) {
    assert.ok(real.emblems.find(emblem => emblem.id === id), id);
  }
  const localized = ['prodigy', 'arcanist', 'classical', 'rock'] as const;
  assert.deepEqual(localized.map(key => real.emblems.find(emblem => emblem.id === EMBLEM_FIXTURE_IDS[key])?.name),
    ['Ấn Phi Thường', 'Ấn Pháp Sư', 'Ấn Cổ Điển', 'Ấn Rock']);
});

for (const fixture of LIVE_EMBLEM_CASES) {
  test(`Live Set 19 ${fixture.name} in V1 and V2`, () => {
    for (const mode of ['v1', 'v2'] as const) {
      const request = { includeProgression: false, ...fixture.request, mode };
      const result = recommendEmblemTeams(real, request);
      verifyResponse(real, request, result);
      assert.ok(result.plans.length > 0, JSON.stringify(result.issues));
      assert.deepEqual(result.issues, result.budget.exhausted ? [{ code: 'budget-exhausted' }] : []);
      assert.ok(result.strategies.overall);
      assert.ok(result.plans.some(plan => plan.units.some(unit => unit.emblemIds.length)));
      assert.equal(result.strategies['stable-top-four'], undefined);
      assert.ok(result.plans.every(plan => !plan.provenance.ranked && plan.provenance.kind !== 'ranked'));
      if (fixture.name === 'two-rock' || fixture.name === 'three-rock') {
        assert.ok(result.plans.some(plan => plan.unusedEmblems.length === 0), `could not use all requested Rock copies in ${mode}`);
      }
      if (fixture.name === 'twenty-seven-rock') {
        assert.ok(result.plans.every(plan => plan.unusedEmblems.length >= 18));
      }
      if (fixture.name === 'four-with-anchors') {
        assert.ok(result.plans.some(plan => plan.carryId === request.preferredCarryId));
        assert.ok(result.plans.some(plan => plan.units.some(unit => unit.itemIds.length > 0)));
      }
      if (request.includeProgression) {
        assert.deepEqual(result.progression.map(step => step.level), EMBLEM_LEVELS);
        for (const [index, current] of result.progression.entries()) {
          const previous = result.progression[index - 1];
          const oldIds = new Set(previous?.plan.units.map(unit => unit.unitId));
          const newIds = new Set(current.plan.units.map(unit => unit.unitId));
          assert.deepEqual(new Set(current.addedUnitIds), new Set([...newIds].filter(id => !oldIds.has(id))));
          assert.deepEqual(new Set(current.removedUnitIds), new Set([...oldIds].filter(id => !newIds.has(id))));
        }
      }
    }
  });
}

test('tracks unmatched whitelist, zero slots, and native-only holders with explicit reasons', () => {
  const rules = reducedEmblemRules();
  const request: EmblemRequest = {
    level: 5, requiredUnitIds: ['a', 'g'], emblemIds: [
      'no-holder', 'no-holder', 'no-holder', 'no-slot', 'no-slot', 'no-slot', 'native-only', 'native-only', 'native-only',
    ], includeProgression: false,
  };
  const result = recommendEmblemTeams(rules, request);
  assert.ok(result.plans.length > 0);
  verifyResponse(rules, request, result);
  for (const plan of result.plans) {
    assert.equal(plan.unusedEmblems.length, 9);
    assert.deepEqual(Object.fromEntries(plan.unusedEmblems.map(({ id, reason }) => [id, reason])), {
      'no-holder': 'no-eligible-holder', 'no-slot': 'no-item-slots', 'native-only': 'native-or-duplicate',
    });
  }
});

test('rejects locked units, ineligible levels, duplicate forms, contradictory exclusions and a board over capacity', () => {
  const base: EmblemRequest = { level: 9, emblemIds: [EMBLEM_FIXTURE_IDS.heartsteel], includeProgression: false };
  const failures: readonly { label: string; request: Partial<EmblemRequest>; code: string }[] = [
    { label: 'locked Sona', request: { level: 10, requiredUnitIds: ['DA_Sona19'], ownedUnitIds: ['DA_Sona19'] }, code: 'required-unit-locked' },
    { label: 'Sona below minimum', request: { level: 8, requiredUnitIds: ['DA_Sona19'], unlockedUnitIds: ['DA_Sona19'], ownedUnitIds: ['DA_Sona19'] }, code: 'required-unit-level' },
    { label: 'two Akali variants', request: { requiredUnitIds: ['DA_AkaliKDA19', 'DA_Akali_TrueDamage19'], unlockedUnitIds: ['DA_AkaliKDA19', 'DA_Akali_TrueDamage19'] }, code: 'required-unit-family-conflict' },
    { label: 'required and excluded', request: { requiredUnitIds: ['DA_Jhin19'], excludedUnitIds: ['DA_Jhin19'] }, code: 'required-unit-conflict' },
    { label: 'Baron takes two slots', request: { level: 5, requiredUnitIds: [
      'DA_BaronNashor19', ...real.units.filter(unit => !unit.unlockCondition && unit.slots === 1).slice(0, 4).map(unit => unit.id),
    ], unlockedUnitIds: ['DA_BaronNashor19'], ownedUnitIds: ['DA_BaronNashor19'] }, code: 'required-units-exceed-level' },
    { label: 'invalid level', request: { level: 4 as EmblemRequest['level'] }, code: 'invalid-level' },
    { label: 'empty input', request: { emblemIds: [] }, code: 'no-emblems' },
    { label: 'over cap', request: { emblemIds: Array<string>(28).fill(EMBLEM_FIXTURE_IDS.rock) }, code: 'too-many-emblems' },
  ];
  for (const { label, request, code } of failures) {
    const result = recommendEmblemTeams(real, { ...base, ...request });
    assert.deepEqual(result.plans, [], label);
    assert.ok(result.issues.some(issue => issue.code === code), `${label} ${JSON.stringify(result.issues)}`);
  }
  const request: EmblemRequest = { ...base, level: 10, requiredUnitIds: ['DA_Sona19'], unlockedUnitIds: ['DA_Sona19'] };
  const result = recommendEmblemTeams(real, request);
  assert.ok(result.plans.length > 0);
  verifyResponse(real, request, result);
  assert.ok(result.plans.every(plan => plan.units.some(unit => unit.unitId === 'DA_Sona19')));
});

test('foreign emblem and unknown gear stay unused, never promoted to the Set 19 catalog', () => {
  const foreign = 'TFT18_Item_UnknownEmblem';
  const identity = 'fixture-not-an-item';
  const request: EmblemRequest = { level: 8, emblemIds: [foreign, EMBLEM_FIXTURE_IDS.rock], itemIds: [identity], includeProgression: false };
  const result = recommendEmblemTeams(real, request);
  assert.ok(result.plans.length > 0);
  assert.deepEqual(result.issues, [{ code: 'unknown-emblem', ids: [foreign] }, { code: 'unsupported-held-item', ids: [identity] }]);
  verifyResponse(real, request, result);
  assert.ok(result.plans.every(plan => plan.unusedEmblems.some(({ id, reason }) => id === foreign && reason === 'unknown-emblem')));
  assert.ok(result.plans.every(plan => plan.unusedItemIds.includes(identity)));
  assert.deepEqual(recommendEmblemTeams(real, { ...request, emblemIds: [foreign] }).plans, []);
});

test('one-slot/unique/eligible gear and emblem inventory are validated independently of scoring', () => {
  const rules = reducedEmblemRules();
  const request: EmblemRequest = {
    level: 5, requiredUnitIds: ['a', 'b', 'c', 'd', 'e'], emblemIds: ['amber-emblem', 'blue-emblem'],
    itemIds: ['gear', 'double', 'unique', 'unique'], includeProgression: false,
  };
  const result = recommendEmblemTeams(rules, request);
  assert.ok(result.plans.length > 0);
  verifyResponse(rules, request, result);
  const legal = result.plans[0];
  assert.ok(legal.unusedItemIds.includes('unique'), 'only one copy of the unique item fits a valid holder');
  const corruption = (mutate: (plan: EmblemPlan) => void, code: string) => {
    const plan = structuredClone(legal);
    mutate(plan);
    assert.ok(validateEmblemPlan(rules, request, plan).includes(code), JSON.stringify(plan));
  };
  const holder = (plan: EmblemPlan, id: string) => plan.units.find(unit => unit.unitId === id)!;
  corruption(plan => holder(plan, 'a').emblemIds.push('amber-emblem'), 'illegal-emblem');
  corruption(plan => holder(plan, 'a').itemIds.push('unique', 'unique'), 'illegal-item');
  corruption(plan => holder(plan, 'a').suggestedItemIds.push('double', 'double'), 'item-slots');
  corruption(plan => holder(plan, 'b').itemIds.push('double'), 'illegal-item');
  corruption(plan => plan.units.push({ ...plan.units[0], unitId: 'g' }), 'board-slots');
  corruption(plan => plan.units.push({ ...plan.units[0], unitId: 'f' }), 'duplicate-unit');
  corruption(plan => plan.units.push({ ...plan.units[0], unitId: 'h' }), 'illegal-unit');
  corruption(plan => plan.traits[0].count++, 'trait-count');
  corruption(plan => plan.unusedItemIds.push('gear'), 'item-inventory');
  corruption(plan => plan.unusedEmblems.push({ id: 'blue-emblem', reason: 'no-item-slots' }), 'emblem-inventory');
});

test('certifies exact synthetic Ranked only in the eligible scope', () => {
  const base = reducedEmblemRules();
  const request: EmblemRequest = { level: 5, requiredUnitIds: ['a', 'b', 'c', 'd', 'e'],
    emblemIds: ['blue-emblem'], includeProgression: false };
  const unranked = recommendEmblemTeams(base, request).plans[0];
  assert.ok(unranked);
  const rankedScope = { region: 'fixture-region', rank: 'fixture-rank', minimumSample: 30 };
  const ranked = { setNumber: base.setNumber, patch: base.patch, region: rankedScope.region, rank: rankedScope.rank, sample: 35, exactBoard: true };
  const seed = { id: 'ranked-fixture', name: 'Synthetic observation', kind: 'ranked' as const,
    units: unranked.units.map(unit => ({ unitId: unit.unitId, itemIds: [...unit.emblemIds, ...unit.itemIds] })), ranked };
  const rules: EmblemRules = { ...base, rankedScope, seeds: [seed] };
  const exact = recommendEmblemTeams(rules, request);
  assert.ok(exact.plans.length > 0);
  verifyResponse(rules, request, exact);
  assert.equal(exact.plans[0].provenance.kind, 'ranked');
  assert.deepEqual(exact.plans[0].provenance.ranked, ranked);
  assert.equal(exact.strategies['stable-top-four'], exact.plans[0].id);
  const wrongData = [
    { patch: 'older' }, { setNumber: 18 }, { region: 'other-region' }, { rank: 'other-rank' }, { sample: 0 }, { sample: 29 },
  ];
  for (const bad of wrongData) {
    const staleRules = { ...rules, seeds: [{ ...seed, ranked: { ...ranked, ...bad } }] };
    const stale = recommendEmblemTeams(staleRules, request);
    assert.ok(stale.plans.length > 0);
    verifyResponse(staleRules, request, stale);
    assert.ok(stale.plans.every(plan => plan.provenance.kind !== 'ranked' && !plan.provenance.ranked));
    assert.equal(stale.strategies['stable-top-four'], undefined);
    const forged = structuredClone(exact.plans[0]);
    Object.assign(forged.provenance.ranked!, bad);
    assert.ok(validateEmblemPlan(rules, request, forged).includes('ranked-provenance'));
  }
  const altered = { ...request, emblemIds: ['green-emblem'] };
  const variant = recommendEmblemTeams(rules, altered);
  assert.ok(variant.plans.length > 0);
  verifyResponse(rules, altered, variant);
  assert.ok(variant.plans.every(plan => plan.provenance.kind === 'meta-variant' && !plan.provenance.ranked));
});

test('honors cancellation, deadline fallback and deterministic progress reporting', () => {
  const request: EmblemRequest = { level: 8, mode: 'v2', emblemIds: [EMBLEM_FIXTURE_IDS.rock], includeProgression: false };
  const cancelled = recommendEmblemTeams(real, request, { cancelled: () => true });
  assert.deepEqual(cancelled.plans, []);
  assert.ok(cancelled.budget.cancelled);
  assert.deepEqual(cancelled.issues, [{ code: 'cancelled' }]);
  const timedOut = recommendEmblemTeams(real, request, { deadlineMs: 0, now: () => 0 });
  assert.deepEqual(timedOut.plans, []);
  assert.equal(timedOut.budget.status, 'timed-out');
  assert.deepEqual(timedOut.issues, [{ code: 'search-timeout' }]);
  let calls = 0;
  const fallback = recommendEmblemTeams(real, request, { deadlineMs: 15, now: () => calls++ });
  assert.ok(!fallback.budget.exhausted && fallback.budget.timedOut && fallback.plans.length === 1);
  verifyResponse(real, request, fallback);
  const visited: number[] = [];
  const again = recommendEmblemTeams(real, request, { onProgress: step => visited.push(step.visited) });
  assert.deepEqual(again, recommendEmblemTeams(real, request));
  assert.ok(visited.length >= 2 && visited.every((count, index) => index === 0 || count >= visited[index - 1]));
  const impossible = recommendEmblemTeams(real, { ...request, excludedUnitIds: real.units.map(unit => unit.id) });
  assert.deepEqual(impossible.issues, [{ code: 'no-legal-plan' }]);
  assert.equal(impossible.budget.status, 'completed');
});

test('every single-emblem level uses shared shop odds; explicit stock is the only zero-odds exception', () => {
  const byId = new Map(real.units.map(unit => [unit.id, unit]));
  const cases = real.emblems.flatMap(emblem => EMBLEM_LEVELS.map(level => ({ emblem, level })));
  assert.equal(cases.length, 126);
  for (const { emblem, level } of cases) {
    const request = { level, emblemIds: [emblem.id], budget: 'low', includeProgression: false } as const;
    const result = recommendEmblemTeams(real, request);
    assert.ok(result.plans.length, `${emblem.id} L${level}`);
    for (const plan of result.plans) for (const entry of plan.units) {
      const unit = byId.get(entry.unitId)!;
      const tier = Math.min(unit.cost, 5);
      assert.ok(SHOP_ODDS_BY_LEVEL[level][tier - 1] > 0, `${level} ${unit.id}`);
    }
  }
  const renegade = real.emblems.find(emblem => emblem.id.includes('Renegade'));
  assert.ok(renegade);
  const request = { level: 6, budget: 'low', emblemIds: [EMBLEM_FIXTURE_IDS.heartsteel, renegade.id] } as const;
  const result = recommendEmblemTeams(real, request);
  for (const path of Object.values(result.progressions)) for (const { plan } of path!.steps) {
    assert.ok(!plan.units.some(unit => plan.level <= 6 && byId.get(unit.unitId)!.cost >= 5));
  }
  const required = { ...request, requiredUnitIds: ['DA_MissFortune19'] };
  assert.deepEqual(recommendEmblemTeams(real, required).issues, [{ code: 'required-unit-unavailable', ids: ['DA_MissFortune19'] }]);
  const owned = { ...required, ownedUnitIds: required.requiredUnitIds };
  const confirmed = recommendEmblemTeams(real, owned);
  assert.ok(confirmed.plans.length);
  assert.ok(confirmed.plans.every(plan => plan.units.some(unit => unit.unitId === 'DA_MissFortune19')));
  assert.ok(confirmed.progression.some(({ level, plan }) => level === 5 && plan.units.some(unit => unit.unitId === 'DA_MissFortune19')));
  assert.ok(recommendEmblemTeams(real, { ...request, level: 7, requiredUnitIds: ['DA_BaronNashor19'],
    unlockedUnitIds: ['DA_BaronNashor19'] }).plans.length);
});

test('each lineup has a level path with its exact loadout, valid sales and preserved equipment', () => {
  const itemIds = ['TFT_Item_InfinityEdge', 'TFT_Item_WarmogsArmor'];
  const emblemIds = [EMBLEM_FIXTURE_IDS.rock, EMBLEM_FIXTURE_IDS.rock];
  for (const level of [8, 9] as const) for (const mode of ['v1', 'v2'] as const) for (const budget of ['low', 'standard'] as const) {
    const request = { level, mode, budget, emblemIds, itemIds };
    const result = recommendEmblemTeams(real, request);
    verifyResponse(real, request, result);
    assert.ok(result.plans.length > 1);
    assert.equal(Object.keys(result.progressions).length, result.plans.length);
    for (const plan of result.plans) {
      const path = result.progressions[plan.id]!;
      assert.deepEqual(path.steps.map(step => step.level), EMBLEM_LEVELS, `${mode} ${budget} L${level}`);
      assert.deepEqual(path.steps.find(step => step.level === level)?.plan, plan);
      for (const [index, step] of path.steps.entries()) {
        const earlier = path.steps[index - 1]?.plan;
        if (!earlier) continue;
        const nextIds = new Set(step.plan.units.map(unit => unit.unitId));
        const holders = earlier.units.filter(unit => !nextIds.has(unit.unitId));
        assert.deepEqual(step.removedUnitIds, holders.map(unit => unit.unitId));
        assert.deepEqual(step.releasedEquipment, holders.filter(unit => unit.emblemIds.length || unit.itemIds.length)
          .map(({ unitId, emblemIds: emblems, itemIds: items }) => ({ unitId, emblemIds: emblems, itemIds: items })));
        if (earlier.carryId && earlier.carryId !== step.plan.carryId) assert.equal(step.carryChange?.from, earlier.carryId);
        if (earlier.tankId && earlier.tankId !== step.plan.tankId) assert.equal(step.tankChange?.from, earlier.tankId);
      }
    }
  }
});

test('the late path retains a Karthus carry and its Pentakill tier while adding slots', () => {
  const request = { level: 8, mode: 'v2', budget: 'low', preferredCarryId: 'DA_Karthus19',
    requiredUnitIds: ['DA_Karthus19'], emblemIds: [EMBLEM_FIXTURE_IDS.rock, EMBLEM_FIXTURE_IDS.rock, EMBLEM_FIXTURE_IDS.pentakill] } as const;
  const result = recommendEmblemTeams(real, request);
  const path = result.progressions[result.strategies.overall!]!;
  const high = path.steps.filter(step => step.level >= request.level);
  const active = (step: typeof high[number]) => step.plan.traits.find(trait => trait.traitId === 'DA_Pentakill19')?.active ?? 0;
  assert.deepEqual(high.map(step => step.level), [8, 9, 10]);
  assert.ok(active(high[0]) >= 2);
  assert.ok(high.every((step, index) => step.plan.carryId === 'DA_Karthus19' && (!index || active(step) >= active(high[index - 1]))));
});

test('independent path validator rejects moves from retained holders even when each board balances inventory', () => {
  const request = { level: 8, emblemIds: [EMBLEM_FIXTURE_IDS.rock, EMBLEM_FIXTURE_IDS.rock] } as const;
  const result = recommendEmblemTeams(real, request);
  const previous = result.progression.find(step => step.level === 8)!.plan;
  const next = structuredClone(result.progression.find(step => step.level === 9)!.plan);
  const held = previous.units.find(old => old.emblemIds.length && next.units.some(unit => unit.unitId === old.unitId));
  assert.ok(held);
  const carrier = next.units.find(unit => unit.unitId === held.unitId)!;
  const removed = carrier.emblemIds.pop()!;
  next.unusedEmblems.push({ id: removed, reason: 'no-item-slots' });
  assert.ok(validateProgressionTransition(previous, next).includes(`retained-emblems:${held.unitId}`));
  assert.ok(!validateProgressionTransition(previous, next).includes('progression-emblem-inventory'));
});

test('progression preserves the target board when its deadline expires and names unavailable early levels', () => {
  const request = { level: 10, emblemIds: [EMBLEM_FIXTURE_IDS.rock], requiredUnitIds: ['DA_Sona19'], unlockedUnitIds: ['DA_Sona19'] } as const;
  const constrained = recommendEmblemTeams(real, request);
  const path = constrained.progressions[constrained.strategies.overall!]!;
  assert.deepEqual(path.steps.map(step => step.level), [10]);
  assert.ok(path.missing.every(missing => missing.reason === 'constraints'));
  let clock = 0;
  const timedOut = recommendEmblemTeams(real, { level: 8, emblemIds: [EMBLEM_FIXTURE_IDS.rock] }, {
    now: () => clock, deadlineMs: 10,
    onProgress: ({ phase }) => { if (phase === 'progression') clock = 10; },
  });
  assert.equal(timedOut.budget.status, 'completed');
  assert.equal(timedOut.progressionBudget?.status, 'timed-out');
  assert.deepEqual(timedOut.progression.map(step => step.level), [8]);
  assert.equal(timedOut.progressions[timedOut.strategies.overall!]!.missing[0].reason, 'timeout');
  assert.ok(!timedOut.issues.some(issue => issue.code === 'no-legal-plan'));
});

test('measures V1 and V2 against independently enumerated rosters over the same score', t => {
  const rules = reducedEmblemRules();
  const cases: EmblemRequest[] = [
    { level: 5, emblemIds: ['amber-emblem', 'blue-emblem'] },
    { level: 5, emblemIds: ['amber-emblem', 'amber-emblem'], requiredUnitIds: ['a'], excludedUnitIds: ['d'] },
    { level: 6, emblemIds: ['blue-emblem', 'green-emblem', 'amber-emblem'], requiredUnitIds: ['g'] },
    { level: 5, emblemIds: ['green-emblem', 'amber-emblem'], itemIds: ['double', 'gear'], budget: 'low' },
  ];
  for (const input of cases) {
    const request = { ...input, includeProgression: false };
    const context = makeSearchContext(rules, request, request.level);
    const subsets: string[][] = [];
    for (let mask = 1; mask < 2 ** rules.units.length; mask++) {
      const board = rules.units.filter((_, index) => Boolean(mask & (1 << index)));
      const ids = board.map(unit => unit.id);
      const groups = new Set(board.map(unit => unit.uniqueGroup ?? unit.id));
      if (groups.size !== board.length || board.some(unit => request.excludedUnitIds?.includes(unit.id) ||
        (unit.requiredLevel ?? 0) > request.level || (unit.unlockCondition && !request.unlockedUnitIds?.includes(unit.id)))) continue;
      if (board.reduce((slots, unit) => slots + unit.slots, 0) > request.level ||
        request.requiredUnitIds?.some(id => !ids.includes(id))) continue;
      subsets.push(ids);
    }
    assert.ok(subsets.length > 2 && subsets.length < 256);
    const exact = Math.max(...subsets.map(ids => {
      const comparable = scoreBoard(context, boardFromUnitIds(context, ids)).plan;
      certify(rules, request, comparable);
      return comparable.score.total;
    }));
    const v1 = recommendEmblemTeams(rules, { ...request, mode: 'v1' });
    const v2 = recommendEmblemTeams(rules, { ...request, mode: 'v2' });
    verifyResponse(rules, request, v1);
    verifyResponse(rules, request, v2);
    const scores = [v1.plans[0].score.total, v2.plans[0].score.total];
    assert.ok(scores.every(score => score <= exact), `result exceeds the enumerated maximum ${exact}`);
    assert.ok(exact - scores[1] <= 5, `V2 missed the tiny-roster score by ${exact - scores[1]} points`);
    t.diagnostic(JSON.stringify({ level: request.level, emblems: request.emblemIds, boards: subsets.length,
      exact, v1: scores[0], v2: scores[1], v1Gap: +(exact - scores[0]).toFixed(1), v2Gap: +(exact - scores[1]).toFixed(1) }));
  }
});
