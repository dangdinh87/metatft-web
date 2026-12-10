/** /tools roll odds: real XP costs, units above 5 gold in the 5-cost tier. Run: npm run test:roll-odds */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playableChampions } from '../src/data/gameData';
import { goldToLevelUp, POOL_SIZE_BY_COST, shopTier, XP_PURCHASE, XP_TO_NEXT_LEVEL } from '../src/lib/tft-shop';
import { SET19_ACADEMY_RULES } from '../src/lib/roll-academy/rules';
import { compareRollOrLevel, computeRollSimulation } from '../src/components/tools/roll-odds';

test('leveling costs the real XP: 7 → 8 is 60 XP, 8 → 9 is 68 XP, 4 gold per 4 XP', () => {
  assert.equal(XP_TO_NEXT_LEVEL[7], 60);
  assert.equal(XP_TO_NEXT_LEVEL[8], 68);
  assert.deepEqual(XP_PURCHASE, { gold: 4, xp: 4 });
  assert.equal(goldToLevelUp(7, 0), 60);
  assert.equal(goldToLevelUp(8, 0), 68);
  assert.equal(goldToLevelUp(8, 30), 40, '38 XP missing rounds up to 10 purchases');
  assert.equal(goldToLevelUp(8, 67), 4);
  assert.equal(goldToLevelUp(10, 0), null);
  // Roll Academy uses the same table
  assert.equal(SET19_ACADEMY_RULES.xpToNextLevel, XP_TO_NEXT_LEVEL);
});

test('roll-or-level never recommends a level the gold cannot buy, and charges the real cost', () => {
  const simAt = (lv: number, g: number) => computeRollSimulation(lv, 5, 0, 0, g, 8);
  const here = simAt(8, 50);
  // The old calculator assumed 24 gold for any level-up and said "level to 9" with 50 gold at 0 XP
  assert.deepEqual(compareRollOrLevel(8, 0, 50, here, simAt), { kind: 'cannotLevel', levelCost: 68 });
  const rich = compareRollOrLevel(8, 0, 100, simAt(8, 100), simAt);
  assert.equal(rich.kind, 'compare');
  if (rich.kind === 'compare') {
    assert.equal(rich.levelCost, 68);
    assert.equal(rich.next.rolls, 16, '100 - 68 = 32 gold left = 16 rolls at level 9');
  }
  const nearly = compareRollOrLevel(8, 60, 50, here, simAt);
  assert.equal(nearly.kind, 'compare');
  if (nearly.kind === 'compare') assert.equal(nearly.levelCost, 8);
  assert.deepEqual(compareRollOrLevel(10, 0, 100, simAt(10, 100), simAt), { kind: 'maxLevel' });
});

test('units above 5 gold roll in the 5-cost tier with the 9-copy pool (Riot 19.1 note)', () => {
  assert.equal(shopTier(7), 5);
  assert.equal(shopTier(5), 5);
  assert.equal(shopTier(1), 1);
  const sevens = playableChampions.filter((c) => c.cost > 5);
  assert.ok(sevens.length > 0, 'Set 19 has 7-gold units');
  for (const c of sevens) assert.ok(c.unlockCondition, `${c.apiName} is an unlock`);
  // A 7-gold unlock has exactly the odds of a 5-gold unlock: no more 0% / missing from the picker
  const seven = computeRollSimulation(9, 7, 0, 0, 60, 8, true);
  const five = computeRollSimulation(9, 5, 0, 0, 60, 8, true);
  assert.deepEqual(seven, five);
  assert.equal(seven.tier, 5);
  assert.equal(seven.totalCopies, POOL_SIZE_BY_COST[5]);
  assert.equal(seven.totalCopies, 9);
  assert.ok(seven.final.p1 > 0);
});

test('the DP still matches the shop: 0% at a level that cannot roll the tier, 3★ impossible with too few copies left', () => {
  assert.equal(computeRollSimulation(3, 4, 0, 0, 100, 13).final.p1, 0);
  const contested = computeRollSimulation(8, 4, 0, 4, 200, 13);
  assert.equal(contested.remainingTarget, 6);
  assert.equal(contested.final.p3Star, 0);
  assert.ok(contested.final.p2Star > 0);
});
