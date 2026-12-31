/** "Cách chơi từng giai đoạn" and "Ai cầm đồ" of the quick start (owner 31/12/2026: "cần đầy đủ thông tin cho user").
 *  Run: npm run test:comp-stage-plan */
import test from 'node:test';
import assert from 'node:assert/strict';
import comps from '../src/data/meta-comps-set19.json';
import { buildCompItemHolders } from '../src/components/comps/comp-item-holders';
import { PURE_TANK_ITEM_IDS } from '../src/components/comps/ItemBagOptimizer';
import { buildStagePlan, UNITS_SLOT } from '../src/components/comps/comp-stage-plan';
import type { BoardUnit, MetaComp } from '../src/types/tft';

const all = (comps as unknown as MetaComp[]).filter((c) => !c.offbeat);
const reroll = (n: number) => all.find((c) => c.playstyle === `Slow Roll ${n}`)!;

test('each stage once, in order, and no sentence twice', () => {
  for (const c of all) {
    const plan = buildStagePlan(c, 'vi');
    const stages = plan.map((s) => s.stage);
    assert.deepEqual(stages, [...new Set(stages)].sort((a, b) => a - b), c.id);
    const said = plan.flatMap((s) => s.lines).filter((l) => !l.units).map((l) => l.text);
    assert.equal(new Set(said).size, said.length, `${c.id}: ${said.join(' | ')}`);
    assert.ok(plan.every((s) => s.lines.length > 0), c.id);
  }
});

test('a plan that stops at the roll level still reaches stage 5, and later units wait for it', () => {
  const c = { ...reroll(7), guide: ['Cấp 4 @ 2-3, Cấp 5 @ 3-1, Cấp 6 @ 3-2, Cấp 7 @ 3-5'], levelBoards: undefined } as MetaComp;
  const plan = buildStagePlan(c, 'vi');
  assert.deepEqual(plan.map((s) => s.stage), [2, 3, 4, 5]);
  const unitLines = plan.flatMap((s) => s.lines.filter((l) => l.units && /^Cấp/.test(l.text)).map(() => s.stage));
  assert.ok(unitLines.every((s) => s === 5));
});

test('the units to have are named before the line that says they are done', () => {
  const lines = buildStagePlan(reroll(5) ?? reroll(6), 'vi').flatMap((s) => s.lines.map((l) => l.text));
  const need = lines.findIndex((l) => l.includes(`Cần có ${UNITS_SLOT}`));
  const done = lines.findIndex((l) => /Đã đủ 3★|Có chủ lực 3★ rồi/.test(l));
  assert.ok(need >= 0 && (done < 0 || need < done), lines.join(' | '));
});

test('a bài dị keeps its own steps', () => {
  assert.deepEqual(buildStagePlan({ ...all[0], offbeat: {} } as unknown as MetaComp, 'vi'), []);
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
