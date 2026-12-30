/** Fast 8 / Fast 9 from the share of ALL boards ending at 8+ / 9+ (comp-signals.ts). Run: npm run test:derived-level-tags */
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDerivedTags } from '../src/lib/clustering/comp-signals';

/** `n` boards per level, placement 1 for level ≥ 9 and 6 below (winners live to level 9) */
function boards(byLevel: Record<number, number>) {
  const out = [];
  for (const [lv, n] of Object.entries(byLevel))
    for (let i = 0; i < n; i++)
      out.push({ matchId: `${lv}-${i}`, placement: +lv >= 9 ? 1 : 6, level: +lv, patch: null, units: [] });
  return out;
}

test('Malzahar Braum VN2 14/12 (8: 47%, 9+: 35%) is Fast 8, not Fast 9 from its winning boards', () => {
  assert.deepEqual(computeDerivedTags(boards({ 7: 17, 8: 47, 9: 29, 10: 6 }), 20), ['level8']);
});

test('Jhin (9+: 70%) is Fast 8 like MetaTFT; Xayah Leona (9+: 77%) is Fast 9', () => {
  assert.deepEqual(computeDerivedTags(boards({ 8: 30, 9: 60, 10: 10 }), 20), ['level8']);
  assert.deepEqual(computeDerivedTags(boards({ 8: 23, 9: 67, 10: 10 }), 20), ['level9']);
});

test('the line between Fast 8 and Fast 9 is 72% of boards at 9+ (Cổ Phong Xayah 74%: Fast 9 on MetaTFT and TFT Academy, 30/12/2026)', () => {
  assert.deepEqual(computeDerivedTags(boards({ 8: 26, 9: 60, 10: 14 }), 20), ['level9']);
  assert.deepEqual(computeDerivedTags(boards({ 8: 29, 9: 60, 10: 11 }), 20), ['level8']);
});

test('mostly level 7 and below: no level tag', () => {
  assert.deepEqual(computeDerivedTags(boards({ 6: 30, 7: 40, 8: 20, 9: 10 }), 20), []);
});
