import assert from 'node:assert/strict';
import { test } from 'node:test';
import set from '../src/data/tft-set19.json';
import { augmentPickReason, augmentPicks, withAugmentPicks, withoutRepeatedVersions } from '../src/lib/augment-comps';

const augments = new Set(set.augments.map((a) => a.apiName));
const cost = new Map(set.champions.map((c) => [c.apiName, c.cost]));
const recipe = new Map(set.items.map((i) => [i.apiName, ('composition' in i ? i.composition : []) as string[]]));

test('every pick names real augments, champions and items, and a true reason', () => {
  for (const [id, list] of Object.entries(augmentPicks)) {
    assert.ok(augments.has(id), id);
    assert.ok(list.length >= 1 && list.length <= 3, id);
    assert.equal(new Set(list.map((p) => p.comp)).size, list.length, `${id}: a comp listed twice`);
    for (const p of list) {
      const at = `${id} → ${p.comp}`;
      assert.ok(p.units.length > 0 && p.units.every((u) => cost.has(u)), at);
      for (const item of p.items ?? []) assert.ok(recipe.has(item), `${at}: ${item}`);
      if (p.why === 'builds') for (const item of p.items!) assert.ok(recipe.get(item)!.includes(p.from as string), `${at}: ${item} is not made from ${p.from}`);
      if (p.why === 'fourCosts') assert.ok(p.units.every((u) => cost.get(u) === 4), at);
      if (p.why === 'threeCosts') assert.ok(p.units.every((u) => cost.get(u) === 3), at);
      if (p.why === 'front') assert.ok(cost.has(p.carry!), at);
      if (['builds', 'alone', 'long', 'holds'].includes(p.why)) assert.ok(p.items?.length, at);
    }
  }
});

test('a comp keeps its own augments first and gains the listed ones once', () => {
  const got = withAugmentPicks({ id: 's19-virtuosos19-jhin19-vladimir19', bestAugments: ['DA_Swordsmith'] });
  assert.equal(got[0], 'DA_Swordsmith');
  assert.ok(got.includes('DA_SwordOverflow'));
  assert.equal(new Set(got).size, got.length);
});

test('a comp folded into another keeps its picks; an unlisted comp gets none', () => {
  assert.ok(withAugmentPicks({ id: 'new-home', mergedIds: ['s19-bodyguard19-jax19'], bestAugments: [] }).includes('DA_BoxingLessons'));
  assert.deepEqual(withAugmentPicks({ id: 'unlisted', bestAugments: [] }), []);
});

test('version I points to the same comps as version II, and a comp page lists the family once', () => {
  assert.deepEqual(augmentPicks.DA_StaffSmith1, augmentPicks.DA_Staffsmith);
  assert.deepEqual(withoutRepeatedVersions(['DA_StaffSmith1', 'DA_Staffsmith']), ['DA_Staffsmith']);
  assert.deepEqual(withoutRepeatedVersions(['DA_StaffSmith1']), ['DA_StaffSmith1']);
});

test('a reason goes away when the board no longer bears it out', () => {
  const pick = augmentPicks.DA_Ascension.find((p) => p.why === 'long')!;
  const unit = (items: string[]) => ({ champId: pick.units[0], row: 3, col: 0, stars: 2 as const, items });
  assert.ok(augmentPickReason('DA_Ascension', { id: pick.comp, units: [unit(pick.items!)] }));
  assert.equal(augmentPickReason('DA_Ascension', { id: pick.comp, units: [unit([])] }), undefined);
  assert.equal(augmentPickReason('DA_Ascension', { id: pick.comp, units: [] }), undefined);
});
