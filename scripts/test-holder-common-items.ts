import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commonHolderItems, shareRange, showCommonItemsInstead } from '../src/lib/holder-common-items';

// Vệ Sĩ Jax VN2 20/12/2026, 919 analysed boards: Nasus's most played build on 19 games (2%)
const rows = [
  { itemId: 'Redemption', holders: [{ champId: 'Nasus', games: 340 }] },
  { itemId: 'WarmogsArmor', holders: [{ champId: 'Nasus', games: 331 }, { champId: 'Leona', games: 20 }] },
  { itemId: 'Crownguard', holders: [{ champId: 'Nasus', games: 312 }] },
  { itemId: 'GargoyleStoneplate', holders: [{ champId: 'Nasus', games: 248 }] },
  { itemId: 'BrambleVest', holders: [{ champId: 'Nasus', games: 40 }] },
  { itemId: 'SpearOfShojin', holders: [{ champId: 'Jax', games: 782 }] },
];

test('a tank with no common build lists its single most held items', () => {
  const common = commonHolderItems(rows, 'Nasus', 919);
  assert.deepEqual(common.map((c) => c.itemId), ['Redemption', 'WarmogsArmor', 'Crownguard']);
  assert.equal(shareRange(common), '34–37');
  assert.equal(showCommonItemsInstead((19 / 919) * 100, common), true);
});

test('a common build stays a build; thin data stays as it was', () => {
  const jax = commonHolderItems(rows, 'Jax', 919);
  assert.equal(showCommonItemsInstead(60, jax), false); // Jax's build is on 60% of games
  assert.equal(showCommonItemsInstead(5, jax), false); // one item is not a set to show instead
  // items under 10% of games are left out (Bramble Vest 4%)
  assert.ok(!commonHolderItems(rows, 'Nasus', 919).some((c) => c.itemId === 'BrambleVest'));
  assert.deepEqual(commonHolderItems(undefined, 'Nasus', 919), []);
  assert.deepEqual(commonHolderItems(rows, 'Nasus', 0), []);
  assert.equal(shareRange([{ itemId: 'a', pct: 37.2 }, { itemId: 'b', pct: 36.9 }]), '37');
});
