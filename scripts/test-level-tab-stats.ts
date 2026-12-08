/** Unit tests for the comp "Cấp độ" tab data. Run: npm run test:level-tab */
import test from 'node:test';
import assert from 'node:assert/strict';
import { observedLevels } from '../src/components/comps/level-tab-stats';

test('only observed levels, low to high', () => {
  const lv = observedLevels([{ level: 9, share: 56, games: 671, avgPlace: 3.69, variants: [] }, { level: 8, share: 29, games: 347, avgPlace: 5.98, variants: [] }, { level: 7, share: 0, games: 0, avgPlace: 0, variants: [] }]);
  assert.deepEqual(lv.map((l) => l.level), [8, 9]);
  assert.deepEqual(observedLevels(undefined), []);
});
