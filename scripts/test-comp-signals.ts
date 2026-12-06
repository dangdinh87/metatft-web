/** Tier change log, "Đồ đang có" fit levels and "+N bậc" item boosts (pure). Run: npm run test:comp-signals */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTierChangeLog } from '../src/lib/stats/tier-history';
import { compItemBoosts, rankCompItemFits, tierAfter, type ItemUse } from '../src/components/comps/comp-item-signals';
import type { MetaComp } from '../src/types/tft';

test('change log: up, down, new, gone per snapshot day, newest first, quiet days skipped', () => {
  const log = buildTierChangeLog({
    days: {
      '2026-12-04': { a: 'B', b: 'A', c: 'C' },
      '2026-12-05': { a: 'B', b: 'A', c: 'C' },
      '2026-12-06': { a: 'A', b: 'B', d: 'S' },
    },
    avg: { '2026-12-05': { a: 4.3, b: 3.9, c: 4.6 }, '2026-12-06': { a: 4.0, b: 4.2, d: 3.6 } },
    names: { a: { vi: 'A vi', en: 'A en' }, b: { vi: 'B', en: 'B' }, c: { vi: 'C', en: 'C' } },
  });
  assert.equal(log.length, 1);
  assert.equal(log[0].day, '2026-12-06');
  assert.deepEqual(log[0].changes.map((c) => [c.id, c.kind]), [['a', 'up'], ['d', 'new'], ['b', 'down'], ['c', 'gone']]);
  const a = log[0].changes[0];
  assert.deepEqual([a.from, a.to, a.avgFrom, a.avgTo, a.name], ['B', 'A', 4.3, 4.0, 'A vi']);
  const d = log[0].changes[1];
  assert.equal(d.avgFrom, null);
  assert.equal(d.name, ''); // no stored name: the page fills it
  assert.deepEqual(buildTierChangeLog(null), []);
});

const use = (share: number, placeDelta = 0): ItemUse => ({ share, avgPlace: 4 + placeDelta, placeDelta, games: 100 });

test('item fit: comps ranked into core / good / ok, components weigh by recipe demand', () => {
  const usages = new Map<string, Map<string, ItemUse>>([
    ['ad', new Map([['TFT_Item_InfinityEdge', use(0.8)], ['TFT_Item_LastWhisper', use(0.6)]])],
    ['ap', new Map([['TFT_Item_JeweledGauntlet', use(0.7)], ['TFT_Item_ArchangelsStaff', use(0.6)]])],
    ['tank', new Map([['TFT_Item_GargoyleStoneplate', use(0.9)]])],
  ]);
  const ie = rankCompItemFits(usages, ['TFT_Item_InfinityEdge']);
  assert.equal(ie.get('ad')?.level, 'core');
  assert.equal(ie.has('ap'), false);
  const sword = rankCompItemFits(usages, ['TFT_Item_BFSword', 'TFT_Item_BFSword']);
  assert.equal(sword.get('ad')?.level, 'core');
  assert.deepEqual(sword.get('ad')?.hits, ['TFT_Item_BFSword']);
  assert.equal(rankCompItemFits(usages, []).size, 0);
});

test('item boosts: shrunk gain → tier steps, capped at S, two steps need enough boards', () => {
  const comp = {
    tier: 'A',
    avgPlace: 4.2,
    isLiveClustered: true,
    lowSample: false,
    itemDeltas: [
      { itemId: 'TFT_Item_SpearOfShojin', games: 60, avgPlace: 3.4, placeDelta: -0.8 },
      { itemId: 'TFT_Item_Bloodthirster', games: 12, avgPlace: 3.0, placeDelta: -1.2 },
      { itemId: 'TFT_Item_InfinityEdge', games: 200, avgPlace: 4.1, placeDelta: -0.1 },
    ],
  } as unknown as MetaComp;
  const b = compItemBoosts(comp);
  assert.deepEqual(b.map((x) => [x.itemId, x.steps]), [['TFT_Item_SpearOfShojin', 1]]);
  assert.equal(tierAfter('A', 2), 'S');
  assert.equal(tierAfter('S+', 1), 'S+');
  assert.deepEqual(compItemBoosts({ ...comp, tier: 'S' } as MetaComp), []);
});
