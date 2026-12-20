import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeUnitItemInsights } from '../src/lib/stats/insights-compute';

const u = (champId: string, items: string[], stars: 1 | 2 | 3 = 2) => ({ champId, stars, cost: 5, items, row: 0, col: 0 });
const board = (placement: number, units: ReturnType<typeof u>[]) => ({ placement, clusterId: 'x', augments: [], units });
const IE = 'TFT_Item_InfinityEdge', GS = 'TFT_Item_MadredsBloodrazor', DB = 'TFT_Item_Deathblade', BT = 'TFT_Item_Bloodthirster';

test('an item is measured against the champion holding as many items, not its overall average (21/12)', () => {
  const boards = [
    // 40 boards with no items: 6th
    ...Array.from({ length: 40 }, () => board(6, [u('DA_Jinx19', [])])),
    // 40 boards with three items, IE + GS + DB: 2nd; 40 with IE + GS + BT: 3rd
    ...Array.from({ length: 40 }, () => board(2, [u('DA_Jinx19', [IE, GS, DB])])),
    ...Array.from({ length: 40 }, () => board(3, [u('DA_Jinx19', [IE, GS, BT])])),
  ];
  const [jinx] = computeUnitItemInsights(boards, 20);
  assert.equal(jinx.adjusted, true);
  assert.equal(jinx.avgPlace, 3.67);
  const ie = jinx.items.find((i) => i.id === IE)!;
  // IE is on every 3-item board: no better than the champion with three items (2.5), whatever the overall 3.67
  assert.equal(ie.avgPlace, 2.5);
  assert.equal(ie.placeDelta, 0);
  assert.equal(jinx.items.find((i) => i.id === DB)!.placeDelta, -0.5);
  assert.equal(jinx.items.find((i) => i.id === BT)!.placeDelta, 0.5);
  assert.deepEqual(jinx.itemCounts, [{ key: 0, share: 33.3, avgPlace: 6 }, { key: 3, share: 66.7, avgPlace: 2.5 }]);
  assert.deepEqual(jinx.builds.map((b) => b.placeDelta), [-0.5, 0.5]);
  // pairs: IE+GS on every 3-item board (delta 0), IE+DB / GS+DB better, IE+BT / GS+BT worse
  const pair = (a: string, b: string) => jinx.pairs!.find((p) => p.items.join('+') === [a, b].sort().join('+'))!;
  assert.equal(pair(IE, GS).placeDelta, 0);
  assert.equal(pair(GS, DB).placeDelta, -0.5);
});

test('star levels and the most-itemed copy of a champion on one board', () => {
  const boards = [
    ...Array.from({ length: 30 }, () => board(5, [u('DA_Nasus19', [], 2), u('DA_Nasus19', [BT], 1)])),
    ...Array.from({ length: 10 }, () => board(1, [u('DA_Nasus19', [BT, GS], 3)])),
  ];
  const [nasus] = computeUnitItemInsights(boards, 5);
  // the copy holding items is the one counted (1★ with BT), once per board
  assert.deepEqual(nasus.stars, [{ key: 1, share: 75, avgPlace: 5 }, { key: 3, share: 25, avgPlace: 1 }]);
  assert.deepEqual(nasus.itemCounts?.map((c) => c.key), [1, 2]);
});
