// Role-pooled flex items (src/lib/stats/role-item-insights.ts).
// Run: npm run test:role-items
import assert from 'node:assert/strict';
import test from 'node:test';
import { aggregateRoleItems, itemHolders, type RoleItemSource } from '../src/lib/stats/role-item-insights';

const unit = (id: string, games: number, items: Array<[string, number, number, number]>): RoleItemSource => ({
  games,
  insight: {
    unit: id,
    avgPlace: 4.5,
    builds: [],
    items: items.map(([itemId, pickRate, placeDelta, top4Rate]) => ({ id: itemId, pickRate, placeDelta, top4Rate, avgPlace: 4.5 + placeDelta })),
  },
});

test('weights each champion by how often it held the item', () => {
  const out = aggregateRoleItems([
    unit('A', 1000, [['IE', 20, -1, 70]]), // weight 200
    unit('B', 1000, [['IE', 5, 1, 40]]), // weight 50
    unit('C', 500, [['IE', 10, 0, 50]]), // weight 50
  ]);
  assert.ok(out);
  const ie = out.items.find((i) => i.id === 'IE');
  assert.ok(ie);
  // (200·-1 + 50·1 + 50·0) / 300 = -0.5 ; top4 (200·70 + 50·40 + 50·50) / 300 = 61.7
  assert.equal(ie.placeDelta, -0.5);
  assert.equal(ie.top4Rate, 61.7);
});

test('drops items seen on fewer than three champions or in too few boards', () => {
  const out = aggregateRoleItems([
    unit('A', 2000, [['TWO', 50, -2, 90], ['THIN', 1, -2, 90]]),
    unit('B', 2000, [['TWO', 50, -2, 90], ['THIN', 1, -2, 90]]),
    unit('C', 2000, [['THIN', 1, -2, 90], ['OK', 10, -0.1, 55]]),
    unit('D', 2000, [['OK', 10, -0.3, 60]]),
    unit('E', 2000, [['OK', 10, -0.2, 58]]),
  ]);
  assert.ok(out);
  assert.deepEqual(out.items.map((i) => i.id), ['OK']);
});

test('best first, null when nothing qualifies, never exposes sample sizes', () => {
  assert.equal(aggregateRoleItems([]), null);
  const out = aggregateRoleItems(
    ['A', 'B', 'C'].map((u) => unit(u, 1000, [['GOOD', 20, -0.6, 70], ['MEH', 20, 0.2, 45]]))
  );
  assert.ok(out);
  assert.deepEqual(out.items.map((i) => i.id), ['GOOD', 'MEH']);
  assert.deepEqual(Object.keys(out.items[0]).sort(), ['id', 'placeDelta', 'top4Rate']);
});

test('item holders: best placement change first, thin holders dropped, no counts served', () => {
  const out = itemHolders(
    [
      unit('A', 1000, [['BT', 20, -0.4, 66]]), // 200 boards
      unit('B', 1000, [['BT', 10, -0.6, 70]]), // 100 boards
      unit('C', 1000, [['BT', 3, -2, 99]]), // 30 boards: too thin
      unit('D', 1000, [['IE', 50, -1, 80]]), // other item
    ],
    'BT'
  );
  assert.ok(out);
  assert.deepEqual(out.units.map((u) => u.unit), ['B', 'A']);
  assert.deepEqual(Object.keys(out.units[0]).sort(), ['pickRate', 'placeDelta', 'top4Rate', 'unit']);
  assert.equal(itemHolders([unit('A', 1000, [['IE', 50, -1, 80]])], 'BT'), null);
});
