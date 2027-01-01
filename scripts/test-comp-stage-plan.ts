/** "Lên cấp" and "Lên đồ" of the quick start (owner 31/12/2026: "cần đầy đủ thông tin cho user").
 *  Run: npm run test:comp-stage-plan */
import test from 'node:test';
import assert from 'node:assert/strict';
import comps from '../src/data/meta-comps-set19.json';
import { buildCompItemHolders } from '../src/components/comps/comp-item-holders';
import { PURE_TANK_ITEM_IDS } from '../src/components/comps/ItemBagOptimizer';
import { compCommitUnits } from '../src/components/comps/comp-coaching-lines';
import { getLevelSteps } from '../src/components/comps/comp-detail-data';
import { lockedUnitsOf } from '../src/components/comps/comp-play-notes';
import { buildLevelPlan, plannedUnits } from '../src/components/comps/comp-stage-plan';
import { champById } from '../src/data/gameData';
import type { BoardUnit, MetaComp } from '../src/types/tft';

const all = (comps as unknown as MetaComp[]).filter((c) => !c.offbeat);
const reroll = (n: number) => all.find((c) => c.playstyle === `Slow Roll ${n}`)!;

test('one column a level, in order, each with something to say, and no note twice', () => {
  for (const c of all) {
    const plan = buildLevelPlan(c, 'vi');
    const labels = plan.map((x) => x.levels.join('-'));
    assert.equal(new Set(labels).size, labels.length, `${c.id}: ${labels}`);
    assert.ok(plan.every((x, i) => i === 0 || x.levels[0] >= plan[i - 1].levels[0]), `${c.id}: ${labels}`);
    const rounds = plan.flatMap((x) => x.round ?? []);
    assert.deepEqual(rounds, [...rounds].sort(), c.id);
    const notes = plan.flatMap((x) => x.notes);
    assert.equal(new Set(notes).size, notes.length, `${c.id}: ${notes.join(' | ')}`);
    assert.ok(plan.every((x) => x.notes.length > 0 || x.groups.length > 0 || x.gold), c.id);
  }
});

test('notes are a few words, two lines of a column at most', () => {
  for (const c of all) for (const n of buildLevelPlan(c, 'vi').flatMap((x) => x.notes)) assert.ok(n.length <= 44, `${n.length}: ${n}`);
});

test('a plan that stops at the roll level still reaches stage 5, in one column a level', () => {
  const c = { ...reroll(7), guide: ['Cấp 4 @ 2-3, Cấp 5 @ 3-1, Cấp 6 @ 3-2, Cấp 7 @ 3-5'], levelBoards: undefined } as MetaComp;
  const plan = buildLevelPlan(c, 'vi').filter((x) => x.round);
  assert.deepEqual(plan.map((x) => [x.levels.join('-'), x.round]), [['4', '2-3'], ['5', '3-1'], ['6', '3-2'], ['7', '3-5'], ['8', '5-2']]);
  assert.equal(plan[3].notes.length, 2);
});

test('a guide written for another playstyle never sends the plan back to a level already passed', () => {
  // Encore Ahri on 01/01/2027: the bundled guide rolls at 6 and reaches 7 at 5-1, its ranked games now go fast 8
  for (const playstyle of ['Slow Roll 5', 'Slow Roll 6', 'Slow Roll 7', 'Fast 8', 'Fast 9'] as MetaComp['playstyle'][]) {
    for (const c of all) {
      const levels = buildLevelPlan({ ...c, playstyle }, 'vi').flatMap((x) => x.levels);
      assert.deepEqual(levels, [...new Set(levels)].sort((a, b) => a - b), `${c.id} as ${playstyle}`);
    }
  }
});

test('the units to have stand at the level the comp rolls at, the later ones after it', () => {
  for (const n of [5, 6, 7]) {
    const c = reroll(n);
    if (!c) continue;
    const plan = buildLevelPlan(c, 'vi');
    const need = plan.findIndex((x) => x.groups.some((g) => g.kind === 'need'));
    assert.ok(plan[need].levels.includes(n), c.id);
    assert.ok(plan[need].groups.some((g) => g.units.some((u) => u.stars === 3)), c.id);
    assert.ok(plan.every((x, i) => i > need || x.groups.every((g) => g.kind !== 'add')), c.id);
  }
});

/** Cổ Điển Jhin on 01/01/2027: 9 units shown, rolls at level 8, Smeech unlocks at level 9 */
const jhin = (() => {
  const eight = ['DA_Jhin19', 'DA_Thresh19', 'DA_Vladimir19', 'DA_Nasus19', 'DA_Mel19', 'DA_Galio19', 'DA_Lucian19', 'DA_KSante19'];
  const board = (units: string[], stars: number[], games: number) => ({ units, stars, games, avgPlace: 4 });
  const holds = new Set(['DA_Jhin19', 'DA_Thresh19', 'DA_Vladimir19', 'DA_Smeech19']);
  const items = ['TFT_Item_InfinityEdge', 'TFT_Item_LastWhisper', 'TFT_Item_GuinsoosRageblade'];
  return {
    ...all.find((c) => c.playstyle === 'Fast 8')!,
    id: 'x', name: 'Cổ Điển Jhin', nameEn: 'Classical Jhin', guide: [], offbeat: undefined,
    units: [...eight, 'DA_Smeech19'].map((champId, i) => ({ champId, row: i % 4, col: i % 7, stars: 2, items: holds.has(champId) ? items : [] })),
    levelBoards: [
      { level: 8, share: 33, games: 200, avgPlace: 5, variants: [board(eight, [2, 2, 1, 2, 2, 2, 2, 2], 195)] },
      { level: 9, share: 52, games: 400, avgPlace: 4, variants: [board([...eight, 'DA_Smeech19'], [2, 2, 2, 2, 2, 2, 2, 2, 1], 235)] },
      {
        level: 10, share: 15, games: 100, avgPlace: 2,
        variants: [board([...eight, 'DA_Smeech19', 'DA_Rell19'], Array(10).fill(2), 13), board([...eight, 'DA_Smeech19', 'DA_Rakan19'], Array(10).fill(2), 9)],
      },
    ],
  } as unknown as MetaComp;
})();

test('the units to have are on the board at the level the comp rolls at, at the stars they have there', () => {
  assert.deepEqual(compCommitUnits(jhin).map((u) => [u.champId, u.stars]), [['DA_Jhin19', 2], ['DA_Thresh19', 2]]);
  // The unit the comp is named after stays, 1★ when that is what players have
  const aphelios = { ...jhin, name: 'Cổ Điển Vladimir', nameEn: 'Classical Vladimir' } as MetaComp;
  assert.deepEqual(compCommitUnits(aphelios).map((u) => [u.champId, u.stars])[0], ['DA_Vladimir19', 1]);
});

test('one more unit per level, from the board the page shows, at the stage that reaches the level', () => {
  const adds = buildLevelPlan(jhin, 'vi').flatMap((x) => x.groups.filter((g) => g.kind === 'add').map((g) => [x.levels[0], ...g.units.map((u) => u.champId)]));
  assert.deepEqual(adds, [[9, 'DA_Smeech19'], [10, 'DA_Rell19']]);
});

test('every unit the plan names says how to unlock it', () => {
  for (const c of [...all, jhin]) {
    const shown = new Set(lockedUnitsOf(c, plannedUnits(c, 'vi')).map((x) => x.apiName));
    for (const id of plannedUnits(c, 'vi')) assert.ok(!champById.get(id)?.unlockCondition || shown.has(id), `${c.id}: ${id}`);
  }
});

test('a bài dị keeps its own written steps: only level, round and gold here', () => {
  const c = { ...all[0], offbeat: {} } as unknown as MetaComp;
  const plan = buildLevelPlan(c, 'vi');
  assert.equal(plan.length, new Set(getLevelSteps(c).map((x) => x.levels.join())).size);
  assert.ok(plan.every((x) => x.notes.length === 0 && x.groups.length === 0));
  assert.deepEqual(plannedUnits(c, 'vi'), []);
});

test('a holder played for damage is never told to swap in armour, a tank still is', () => {
  const swaps = (champId: string, items: string[]) => {
    const unit = { champId, row: 3, col: 0, stars: 3, items } as BoardUnit;
    const comp = { ...all[0], id: 'x', name: 'x', nameEn: 'x', units: [unit], bisDeltas: undefined } as unknown as MetaComp;
    return buildCompItemHolders(comp)[0].flexItems.slice(0, 4).map((i) => i.apiName);
  };
  for (const id of ['DA_Olaf19', 'DA_Renekton19', 'DA_Kennen19']) {
    const got = swaps(id, ['TFT_Item_InfinityEdge', 'TFT_Item_PowerGauntlet', 'TFT_Item_LastWhisper']);
    assert.ok(got.length > 0 && got.every((i) => !PURE_TANK_ITEM_IDS.has(i)), `${id}: ${got.join(', ')}`);
  }
  assert.ok(swaps('DA_Olaf19', ['TFT_Item_GargoyleStoneplate', 'TFT_Item_Redemption', 'TFT_Item_Crownguard']).some((i) => PURE_TANK_ITEM_IDS.has(i)));
});
