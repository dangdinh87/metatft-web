/** "Gần với đội nào": the comps a few placed units point to. Run: npm run test:nearest-comps */
import test from 'node:test';
import assert from 'node:assert/strict';
import { META_COMPS } from '../src/data/metaComps';
import { champById } from '../src/data/gameData';
import { MIN_UNITS, nearestComps, type ComparableComp } from '../src/lib/comps/nearest-comps';
import type { BoardUnit } from '../src/types/tft';

const U = (champId: string, items: string[] = []) => ({ champId, row: 0, col: 0, stars: 2, items }) as BoardUnit;
const comp = (id: string, units: BoardUnit[], pickRate = 1, flexUnits: BoardUnit[] = []): ComparableComp => ({ id, units, flexUnits, pickRate }) as ComparableComp;

const COMPS = [
  comp('a', [U('tank'), U('carryA', ['i1', 'i2']), U('a1'), U('a2'), U('a3', ['i3'])]),
  comp('b', [U('tank'), U('carryB'), U('b1'), U('b2')]),
  comp('c', [U('tank'), U('b1'), U('c1'), U('c2')], 1, [U('a1')]),
  comp('d', [U('x1'), U('x2'), U('x3')]),
];

test('nothing before three different units, and never one single answer dressed as the truth', () => {
  assert.equal(MIN_UNITS, 3);
  assert.deepEqual(nearestComps(['tank', 'carryA', 'tank'], COMPS), []);
  assert.ok(nearestComps(['tank', 'carryA', 'b1'], COMPS).length > 1);
});

test('a unit few comps field weighs more than one everybody fields', () => {
  const ids = nearestComps(['tank', 'carryA', 'a1'], COMPS).map((x) => x.comp.id);
  assert.equal(ids[0], 'a');
  assert.ok(!ids.includes('d'), 'one shared unit or none is no direction');
});

test('says what is there and what is missing, item holders first', () => {
  const [first] = nearestComps(['tank', 'a1', 'a2'], COMPS);
  assert.equal(first.have, 3);
  assert.deepEqual(first.missing.map((u) => u.champId), ['carryA', 'a3']);
});

test('ties go to the comp played more; no more than the limit', () => {
  const twins = [comp('rare', [U('p'), U('q'), U('r')], 0.5), comp('common', [U('p'), U('q'), U('r')], 4), comp('third', [U('p'), U('q'), U('z')], 9)];
  assert.deepEqual(nearestComps(['p', 'q', 'r'], twins, 2).map((x) => x.comp.id), ['common', 'rare']);
});

test("real comps: a whole lineup points back to its own comp, summons don't count as units", () => {
  const live = META_COMPS.filter((c) => c.units.length >= 6);
  assert.ok(live.length >= 10);
  let own = 0;
  for (const c of live) {
    const ids = c.units.map((u) => u.champId).filter((id) => !champById.get(id)?.isSummon);
    const [first] = nearestComps(ids, live, 1);
    if (first.missing.length === 0) own++;
  }
  assert.ok(own / live.length > 0.95, `${own}/${live.length}`);
});
