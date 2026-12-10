import assert from 'node:assert/strict';
import test from 'node:test';
import { makeEmblemRules } from '../src/lib/emblem-lab/catalog';
import { recommendEmblemTeams, validateEmblemPlan } from '../src/lib/emblem-lab/engine';
import { placeEquipment } from '../src/lib/emblem-lab/placement';
import type { EmblemRequest, EmblemRules, EmblemUnit } from '../src/lib/emblem-lab/types';
import { EMBLEM_FIXTURE_IDS, reducedEmblemRules } from './emblem-lab-fixtures';

const live = makeEmblemRules()!;
const ids = EMBLEM_FIXTURE_IDS;

function overall(rules: EmblemRules, request: EmblemRequest) {
  const response = recommendEmblemTeams(rules, { includeProgression: false, ...request });
  const plan = response.plans.find(candidate => candidate.id === response.strategies.overall);
  assert.ok(plan);
  assert.deepEqual(validateEmblemPlan(rules, request, plan), []);
  return { plan, response };
}

test('overall single-emblem Set 19 plans each reach an otherwise inactive trait tier at level 8', () => {
  assert.equal(live.emblems.length, 21);
  for (const emblem of live.emblems) {
    const { plan } = overall(live, { level: 8, emblemIds: [emblem.id] });
    const row = plan.traits.find(trait => trait.traitId === emblem.traitId);
    assert.ok(row && row.active > row.baseline, emblem.id);
    assert.ok(plan.emblemGain > 0, emblem.id);
    assert.deepEqual(plan.emblemValues.map(entry => [entry.id, entry.value]), [[emblem.id, 'breakpoint']], emblem.id);
  }
});

test('unused, surplus, effective and verified direct-effect copies are distinguishable', () => {
  for (const emblemIds of [
    [ids.heartsteel, ids.illbeats, ids.prodigy],
    [ids.kda, ids.arcanist, ids.classical],
    [ids.rock, ids.rock],
    Array<string>(12).fill(ids.rock),
  ]) {
    const { plan } = overall(live, { level: 8, emblemIds });
    const actual = plan.units.flatMap(unit => unit.emblemIds.map(id => `${unit.unitId}:${id}`));
    assert.deepEqual(plan.emblemValues.map(({ id, unitId }) => `${unitId}:${id}`).sort(), actual.sort());
    assert.equal(plan.emblemValues.length + plan.unusedEmblems.length, emblemIds.length);
    assert.ok(plan.emblemValues.some(entry => entry.value === 'breakpoint'));
    if (emblemIds.length > 3) assert.ok(plan.unusedEmblems.length > 0);
  }
  const reduced = reducedEmblemRules();
  const tiny = { ...reduced, units: reduced.units.slice(0, 2) };
  const request: EmblemRequest = { level: 5, emblemIds: ['green-emblem'] };
  const fallback = overall(tiny, request).plan;
  assert.equal(fallback.emblemGain, 0);
  assert.deepEqual(fallback.emblemValues.map(entry => entry.value), ['no-gain']);
  const reviewed = { ...tiny, emblems: tiny.emblems.map(emblem => emblem.id === 'green-emblem'
    ? { ...emblem, directEffectEn: 'Synthetic standalone effect for the fixture' } : emblem) };
  const direct = overall(reviewed, request).plan;
  assert.equal(direct.emblemGain, 0);
  assert.deepEqual(direct.emblemValues.map(entry => entry.value), ['direct-effect']);
});

test('Hitmaker level 5 assigns the Radiant Thief’s Gloves and all eight single-slot items', () => {
  const itemIds = [
    'DA_ThiefsGlovesRadiant', 'DA_Artifact_ZhonyasParadox', 'DA_Artifact_ZhonyasParadox', 'DA_Artifact_ZhonyasParadox',
    'DA_Artifact_GoldCollector', 'DA_Artifact_GoldCollector', 'DA_Artifact_DeathsDefiance', 'DA_Artifact_DeathsDefiance',
    'DA_Artifact_VoidGauntlet',
  ];
  const { plan } = overall(live, { level: 5, emblemIds: [ids.hitmaker], itemIds });
  const gloveUser = plan.units.find(unit => unit.itemIds.includes('DA_ThiefsGlovesRadiant'));
  assert.ok(gloveUser);
  assert.deepEqual(gloveUser.itemIds, ['DA_ThiefsGlovesRadiant']);
  assert.deepEqual(gloveUser.emblemIds, []);
  assert.deepEqual(gloveUser.suggestedItemIds, []);
  assert.deepEqual(plan.unusedItemIds, []);
  assert.deepEqual(plan.units.flatMap(unit => unit.itemIds).sort(), itemIds.sort());
});

function oracle(rules: EmblemRules, board: readonly EmblemUnit[], emblemIds: readonly string[], itemIds: readonly string[]) {
  const equipment = [...emblemIds.map(id => rules.emblems.find(emblem => emblem.id === id)!),
    ...itemIds.map(id => rules.items.find(item => item.id === id)!)];
  const available = board.map(unit => unit.itemSlots ?? 3);
  const assigned = board.map(() => new Set<number>());
  const emblemBase = 10_000;
  const gearBase = 100;
  const valueOf = (index: number, holder: number) => {
    const item = equipment[index];
    const unit = board[holder];
    const fit = item.preferredUnitIds?.includes(unit.id) ? 2 : Number(item.preferredRoles?.includes(unit.role) ?? false);
    return ('traitId' in item ? emblemBase : gearBase) + fit;
  };
  function best(index: number): number {
    if (index === equipment.length) return 0;
    const item = equipment[index];
    const slots = 'slots' in item ? item.slots ?? 1 : 1;
    let value = best(index + 1);
    for (const [holder, unit] of board.entries()) {
      if (available[holder] < slots || item.excludedUnitIds?.includes(unit.id)
        || (item.allowedUnitIds && !item.allowedUnitIds.includes(unit.id))) continue;
      const holding = [...assigned[holder]].map(assignedIndex => equipment[assignedIndex]);
      if (('traitId' in item && (unit.traitIds.includes(item.traitId) || holding.some(entry => 'traitId' in entry && entry.traitId === item.traitId)))
        || ('unique' in item && item.unique && holding.some(entry => entry.id === item.id))) continue;
      assigned[holder].add(index);
      available[holder] -= slots;
      value = Math.max(value, valueOf(index, holder) + best(index + 1));
      available[holder] += slots;
      assigned[holder].delete(index);
    }
    return value;
  }
  return best(0);
}

test('multi-slot reservation and min-cost flow match independent exhaustive count and role fit', () => {
  const base = reducedEmblemRules();
  const rules = { ...base, items: base.items.concat([
    { id: 'glove', name: 'Glove', slots: 3, preferredUnitIds: ['b'], preferredRoles: ['carry'] },
    { id: 'radiant-glove', name: 'Radiant Glove', slots: 3, preferredUnitIds: ['c'], preferredRoles: ['tank'] },
    { id: 'sniper', name: 'Sniper', unique: true, preferredUnitIds: ['c'], allowedUnitIds: ['c', 'd'] },
  ]) };
  const board = rules.units.slice(0, 4);
  const emblemIds = ['amber-emblem', 'green-emblem', 'green-emblem'];
  for (const itemIds of [
    ['glove', 'glove', 'gear'],
    ['glove', 'radiant-glove', 'double', 'sniper', 'gear'],
    ['glove', 'double', 'gear', 'gear', 'sniper', 'sniper'],
    ['radiant-glove', 'sniper', 'sniper', 'gear', 'gear', 'gear'],
  ]) {
    const placed = placeEquipment(rules, board, emblemIds, itemIds, undefined, undefined);
    const value = placed.units.reduce((sum, unit) => sum + 10_000 * unit.emblemIds.length + 100 * unit.itemIds.length, 0)
      + placed.emblemFit + placed.ownedFit;
    assert.equal(value, oracle(rules, board, emblemIds, itemIds), itemIds.join(', '));
  }
});

test('fighter carry preference keeps Jax and finds Briar in their reported cases', () => {
  for (const [requested, level] of [['DA_Jax19', 8], ['DA_Briar19', 6]] as const) {
    for (const mode of ['v1', 'v2'] as const) {
      const { plan } = overall(live, { level, mode, emblemIds: [ids.rock], preferredCarryId: requested });
      assert.equal(plan.carryId, requested);
      assert.ok(plan.reasons.includes('preferred-carry'));
    }
  }
});

test('Hitmaker overall fills the ninth slot when the comparable full board is legal', () => {
  const { plan } = overall(live, { level: 9, emblemIds: [ids.hitmaker] });
  const units = new Map(live.units.map(unit => [unit.id, unit]));
  const slots = plan.units.reduce((sum, entry) => sum + (units.get(entry.unitId)?.slots ?? 0), 0);
  assert.equal(slots, 9);
});
