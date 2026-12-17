/** The main board fields who players field (lineup-presence-align.ts). Run: npm run test:lineup-presence-align */
import test from 'node:test';
import assert from 'node:assert/strict';
import { alignLineupWithPresence } from '../src/lib/clustering/lineup-presence-align';
import type { BoardUnit, MetaComp } from '../src/types/tft';

const u = (champId: string, row: number, col: number, items: string[] = []): BoardUnit => ({ champId, row, col, stars: 2, items });

/** True Damage Senna Xayah, GLOBAL 17/12/2026: Amumu on 72% of finished boards, not on the main board */
const trueDamage = {
  id: 's19-truedamage19-xayah19',
  name: 'True Damage Senna Xayah',
  nameEn: 'True Damage Senna Xayah',
  units: [
    u('DA_Ekko19', 0, 3), u('DA_Senna19', 3, 6, ['a', 'b', 'c']), u('DA_Wukong19', 0, 2, ['d', 'e', 'f']),
    u('DA_Xayah19', 3, 0, ['g', 'h', 'i']), u('DA_Yasuo19', 1, 3, ['j', 'k', 'l']), u('DA_Kennen19', 0, 4),
    u('DA_Akali_TrueDamage19', 1, 1), u('DA_Janna19', 3, 3), u('DA_LeeSin19', 0, 5),
  ],
  coreUnits: [
    { champId: 'DA_Senna19', share: 100 }, { champId: 'DA_Ekko19', share: 96.4 }, { champId: 'DA_Xayah19', share: 96.4 },
    { champId: 'DA_Yasuo19', share: 88 }, { champId: 'DA_Akali_TrueDamage19', share: 83.1 },
  ],
  flexUnits: [
    { champId: 'DA_Amumu19', share: 72.3 }, { champId: 'DA_Kennen19', share: 57.8 },
    { champId: 'DA_Yone19', share: 33.7 }, { champId: 'DA_Wukong19', share: 31.3 },
  ],
  starRates: { DA_Amumu19: [{ stars: 2, rate: 20.7, avgPlace: 6.09 }, { stars: 3, rate: 79.3, avgPlace: 3.47 }] },
} as unknown as MetaComp;

test('a unit on most finished boards takes the slot of the least fielded one', () => {
  const out = alignLineupWithPresence(trueDamage);
  const ids = out.units.map((x) => x.champId);
  assert.ok(ids.includes('DA_Amumu19'), ids.join(','));
  assert.equal(out.units.find((x) => x.champId === 'DA_Amumu19')?.stars, 3, 'Amumu 3★ on 79% of its boards');
  assert.equal(out.units.length, trueDamage.units.length, 'board size kept');
  // A unit seen on no listed share (Janna / Lee Sin) leaves before Wukong (31%), and an item holder last
  assert.ok(ids.includes('DA_Wukong19'));
  for (const named of ['DA_Senna19', 'DA_Xayah19']) assert.ok(ids.includes(named), named);
});

test('a board already fielding its regulars is left alone; curated comps are never touched', () => {
  const aligned = alignLineupWithPresence(trueDamage);
  assert.deepEqual(alignLineupWithPresence(aligned).units, aligned.units);
  const curated = { ...trueDamage, curated: true } as MetaComp;
  assert.equal(alignLineupWithPresence(curated), curated);
});
