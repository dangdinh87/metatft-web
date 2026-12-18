/** Unit tests for the comp "Cấp độ" tab data. Run: npm run test:level-tab */
import test from 'node:test';
import assert from 'node:assert/strict';
import { observedLevels } from '../src/components/comps/level-tab-stats';

test('only observed levels with a lineup of their own, low to high', () => {
  const v = [{ units: ['DA_Ahri19'], stars: [2], games: 5, avgPlace: 4, share: 1 }];
  const lv = observedLevels([
    { level: 9, share: 56, games: 671, avgPlace: 3.69, variants: v },
    { level: 8, share: 29, games: 347, avgPlace: 5.98, variants: v },
    { level: 7, share: 0, games: 0, avgPlace: 0, variants: [] },
    // games but no lineup (Malzahar Garen Lv 10, 9 boards 18/12/2026): no tab, it would show the main board
    { level: 10, share: 9.3, games: 9, avgPlace: 1.78, variants: [] },
  ]);
  assert.deepEqual(lv.map((l) => l.level), [8, 9]);
  assert.deepEqual(observedLevels(undefined), []);
});
