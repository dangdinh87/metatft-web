/** Tier change log, "Đồ đang có" fit levels and "+N bậc" item boosts (pure). Run: npm run test:comp-signals */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTierChangeLog, sinceMethodEpoch, TIER_METHOD_EPOCH_DAY, tierMovesFromHistory } from '../src/lib/stats/tier-history';
import {
  compItemBoosts,
  compItemUsage,
  itemPoolCounts,
  itemShareBase,
  LISTED_BUILD_SHARE,
  rankCompItemFits,
  tierAfter,
  type ItemUse,
} from '../src/components/comps/comp-item-signals';
import type { MetaComp } from '../src/types/tft';
import { itemHolders } from '../src/lib/clustering/item-holders';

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

test('tier arrows: live tier vs the newest snapshot first, else the newest change-log entry', () => {
  // VN2 12/12/2026 02:52 (before the 06:00 snapshot): the log said Zeri A→S, Xayah Leona B→A, Jhin S+→S,
  // but the list showed Zeri ↓ (back to A) and no arrow on the others
  const history = {
    days: {
      '2026-12-09': { zeri: 'S', leona: 'C', jhin: 'S+' },
      '2026-12-10': { zeri: 'A', leona: 'B', jhin: 'S+', gone: 'B' },
      '2026-12-11': { zeri: 'S', leona: 'A', jhin: 'S', fresh: 'C' },
    },
  } as Parameters<typeof tierMovesFromHistory>[0];
  const live = [
    { id: 'zeri', tier: 'A' },
    { id: 'leona', tier: 'A' },
    { id: 'jhin', tier: 'S' },
    { id: 'fresh', tier: 'C' },
    { id: 'other', tier: 'B' },
    // VN2 12/12 18:10: Prodigy Malzahar B in the 06:00 snapshot, S+ live → up (it had no arrow)
    { id: 'malz', tier: 'S+' },
  ] as unknown as MetaComp[];
  history!.days['2026-12-10'].malz = 'S';
  history!.days['2026-12-11'].malz = 'B';
  const moves = Object.fromEntries(tierMovesFromHistory(history, live).map((c) => [c.id, c.tierMove ?? null]));
  // zeri: logged A→S this morning, back to A live → down (today's move); not in the snapshot → no arrow
  // jhin S+ → S: the daily pick went away, no arrow (owner 14/12/2026: Qiyana first on the list showed ↓)
  assert.deepEqual(moves, { zeri: 'down', leona: 'up', jhin: null, fresh: null, other: null, malz: 'up' });
  // One snapshot (or none): nothing to compare
  assert.equal(tierMovesFromHistory({ days: { '2026-12-11': { jhin: 'S' } } }, live)[2].tierMove, undefined);
  assert.equal(tierMovesFromHistory(null, live)[1].tierMove, undefined);
});

const use = (share: number, placeDelta = 0, holders: string[] = []): ItemUse => ({ share, avgPlace: 4 + placeDelta, placeDelta, games: 100, holders });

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

test('item fit: absolute floors (a component on a third of the boards is never "Rất hợp") + what a component builds', () => {
  // VN2 11/12/2026, 3 Frying Pans: Cổ Điển Jhin wore pan emblems on 38% of its boards and still read "Cốt lõi"
  const jhin = new Map([
    ['DA_Mosher19_Emblem', use(0.19)],
    ['DA_Hitmaker19_Emblem', use(0.19)],
    ['TFT_Item_InfinityEdge', use(0.7)],
  ]);
  const viego = new Map([['DA_Mosher19_Emblem', use(0.36)]]);
  const usages = new Map([['jhin', jhin], ['viego', viego]]);
  const pans = rankCompItemFits(usages, ['TFT_Item_FryingPan', 'TFT_Item_FryingPan', 'TFT_Item_FryingPan']);
  assert.equal(pans.get('jhin')?.level, 'ok');
  assert.equal(pans.get('viego')?.level, 'ok');
  assert.deepEqual(pans.get('jhin')?.builds.TFT_Item_FryingPan?.slice().sort(), ['DA_Hitmaker19_Emblem', 'DA_Mosher19_Emblem']);
  assert.deepEqual(pans.get('viego')?.builds, { TFT_Item_FryingPan: ['DA_Mosher19_Emblem'] });
  // One pan: 38% of boards → "Hợp", not "Rất hợp"
  assert.equal(rankCompItemFits(usages, ['TFT_Item_FryingPan']).get('jhin')?.level, 'good');
  // A full item on 70% of the boards keeps the top level, and full items build nothing
  const ie = rankCompItemFits(usages, ['TFT_Item_InfinityEdge']).get('jhin');
  assert.equal(ie?.level, 'core');
  assert.deepEqual(ie?.builds, {});
  // An emblem on 19% of the boards with a big placement lift: the lift is who wins with a spatula (survivorship), not
  // what the emblem does, so the comp twice as many of whose players wear it leads. A fifth of the boards = Hợp, a
  // third = Rất hợp: a copy is luck, no comp has one on every board
  const emblem = new Map([
    ['jhin', new Map([['DA_Mosher19_Emblem', { share: 0.19, avgPlace: 2.27, placeDelta: -1.72, games: 210, holders: [] }]])],
    ['viego', new Map([['DA_Mosher19_Emblem', { share: 0.37, avgPlace: 4.15, placeDelta: -0.45, games: 93, holders: [] }]])],
  ]);
  const mosher = rankCompItemFits(emblem, ['DA_Mosher19_Emblem']);
  assert.ok((mosher.get('viego')?.score ?? 0) > (mosher.get('jhin')?.score ?? 0));
  assert.equal(mosher.get('viego')?.level, 'core');
  assert.equal(mosher.get('jhin')?.level, 'good');
  assert.deepEqual([...mosher.values()].map((fit) => fit.emblemHits), [1, 1]);
});

test('item holders: every unit carrying the item, most first, noise under 25% / 5 boards dropped', () => {
  const places = (n: number) => Array.from({ length: n }, () => 4);
  const units = new Map([
    ['DA_Lucian19', { singleItemsMap: new Map([['DA_Mosher19_Emblem', places(120)]]) }],
    ['DA_Garen19', { singleItemsMap: new Map([['DA_Mosher19_Emblem', places(60)]]) }],
    ['DA_Thresh19', { singleItemsMap: new Map([['DA_Mosher19_Emblem', places(50)]]) }], // 24% of 210: noise
    ['DA_Jhin19', { singleItemsMap: new Map([['TFT_Item_InfinityEdge', places(200)]]) }],
  ]);
  assert.deepEqual(itemHolders(units, 'DA_Mosher19_Emblem', 210), [
    { champId: 'DA_Lucian19', games: 120 },
    { champId: 'DA_Garen19', games: 60 },
  ]);
  // Thin items still need 5 boards; a 4-of-24 tie is not a wearer (Pentakill Ahri, VN2 08/12)
  assert.deepEqual(itemHolders(new Map([['DA_Jhin19', { singleItemsMap: new Map([['X', places(4)]]) }]]), 'X', 6), []);
  assert.deepEqual(itemHolders(new Map([['DA_Garen19', { singleItemsMap: new Map([['X', places(4)]]) }], ['DA_Mel19', { singleItemsMap: new Map([['X', places(4)]]) }]]), 'X', 24), []);
});

test('item fit: wearers of the picked item, or of what a picked component builds', () => {
  const usages = new Map([
    [
      'jhin',
      new Map([
        ['DA_Mosher19_Emblem', use(0.4, 0, ['DA_Lucian19'])],
        ['DA_Hitmaker19_Emblem', use(0.3, 0, ['DA_Smeech19', 'DA_Jhin19'])],
      ]),
    ],
  ]);
  const pan = rankCompItemFits(usages, ['TFT_Item_FryingPan']).get('jhin');
  assert.deepEqual(pan?.wearers, { DA_Mosher19_Emblem: ['DA_Lucian19'], DA_Hitmaker19_Emblem: ['DA_Smeech19', 'DA_Jhin19'] });
  const emblem = rankCompItemFits(usages, ['DA_Hitmaker19_Emblem']).get('jhin');
  assert.deepEqual(emblem?.wearers, { DA_Hitmaker19_Emblem: ['DA_Smeech19', 'DA_Jhin19'] });
  // Snapshot without holders: no wearers, nothing breaks
  const old = rankCompItemFits(new Map([['x', new Map([['DA_Mosher19_Emblem', use(0.5)]])]]), ['DA_Mosher19_Emblem']).get('x');
  assert.deepEqual(old?.wearers, {});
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

import { computeUnitPresence as presenceWithPlaces, finishedBoards } from '../src/lib/clustering/comp-signals';
import { champById } from '../src/data/gameData';

test('unit presence: avg place with the unit and its difference from the comp average', () => {
  const ids = [...champById.keys()].slice(0, 4);
  const [A, B, C, D] = ids;
  const unit = (champId: string) => ({ champId, stars: 2, items: [] }) as never;
  const boards = [
    // 20 boards with C: place 2; 20 without: place 6 → comp avg 4
    ...Array.from({ length: 20 }, () => ({ placement: 2, level: 8, patch: null, units: [unit(A), unit(B), unit(C)] })),
    ...Array.from({ length: 20 }, () => ({ placement: 6, level: 8, patch: null, units: [unit(A), unit(B)] })),
  ];
  // D on 5 boards (12.5%): an option, but too few boards to get an avg place → not listed
  for (let i = 0; i < 5; i++) boards[20 + i].units.push(unit(D));
  const out = presenceWithPlaces(boards, 20)!;
  assert.deepEqual(out.core.map((u) => [u.champId, u.avgPlace, u.placeDelta]), [[A, 4, 0], [B, 4, 0]].sort((x, y) => String(x[0]).localeCompare(String(y[0]))));
  assert.deepEqual(out.flex.map((u) => [u.champId, u.share, u.avgPlace, u.placeDelta]), [[C, 50, 2, -2]]);
  assert.deepEqual(out.options, []);
});

/*
 * "Đồ đang có" (audit 10/12/2026 P0-3). Fixture = the GLOBAL S comp "Dũng Sĩ Vayne" as /api/tft/comps
 * served it on 10/12/2026 (trimmed): gamesSampled is the recency-weighted season total (16,127), the
 * item deltas come from the 240 newest analysed boards.
 */
const VAYNE_S = {
  id: 's19-demonvision19-vayne19-locke19',
  tier: 'S',
  avgPlace: 4.2,
  gamesSampled: 16127,
  analysedBoards: 240,
  isLiveClustered: true,
  lowSample: false,
  units: [
    { champId: 'DA_Locke19', items: ['TFT_Item_JeweledGauntlet', 'TFT_Item_GuardianAngel'] },
    { champId: 'DA_Vayne19', items: ['TFT_Item_GuinsoosRageblade', 'TFT_Item_RunaansHurricane', 'TFT_Item_InfinityEdge'] },
    { champId: 'DA_Yorick19', items: ['TFT_Item_GargoyleStoneplate', 'TFT_Item_Redemption', 'TFT_Item_FrozenHeart'] },
  ],
  itemDeltas: [
    { itemId: 'TFT_Item_GuinsoosRageblade', games: 199, avgPlace: 4.5, placeDelta: 0.1 },
    { itemId: 'TFT_Item_GargoyleStoneplate', games: 161, avgPlace: 4.19, placeDelta: -0.21 },
    { itemId: 'TFT_Item_Redemption', games: 133, avgPlace: 4.47, placeDelta: 0.07 },
    { itemId: 'TFT_Item_InfinityEdge', games: 127, avgPlace: 4.61, placeDelta: 0.21 },
    { itemId: 'TFT_Item_LastWhisper', games: 115, avgPlace: 4.3, placeDelta: -0.1 },
    { itemId: 'TFT_Item_RunaansHurricane', games: 102, avgPlace: 4.18, placeDelta: -0.22 },
    { itemId: 'TFT_Item_FrozenHeart', games: 89, avgPlace: 3.97, placeDelta: -0.43 },
    { itemId: 'TFT_Item_JeweledGauntlet', games: 47, avgPlace: 3.4, placeDelta: -1 },
  ],
} as unknown as MetaComp;

test('item usage: shares divide by the analysed boards, so a core item of an S comp is >= 0.5', () => {
  assert.equal(itemShareBase(VAYNE_S), 240);
  const usage = compItemUsage(VAYNE_S);
  const guinsoo = usage.get('TFT_Item_GuinsoosRageblade')!;
  assert.ok(guinsoo.share >= 0.5, `Guinsoo share ${guinsoo.share}`);
  assert.ok(Math.abs(guinsoo.share - 199 / 240) < 1e-9);
  // Not the season total: 199 / 16127 = 0.012 put it under the 0.08 hit floor
  assert.ok(guinsoo.share > 199 / 16127 * 10);
  // A listed item the boards don't show is not invented a share
  assert.equal(usage.has('TFT_Item_GuardianAngel'), false);
  // Old payloads without analysedBoards still work
  assert.equal(itemShareBase({ gamesSampled: 300 }), 300);
  assert.equal(itemShareBase({}), 0);
});

test('item fit: the S comp is "Cốt lõi" for its core item and outranks a guide-only comp', () => {
  const guide = {
    id: 'guide-only',
    tier: 'C',
    avgPlace: 4.6,
    units: [{ champId: 'DA_Vayne19', items: ['TFT_Item_GuinsoosRageblade', 'TFT_Item_InfinityEdge'] }],
  } as unknown as MetaComp;
  const guideUsage = compItemUsage(guide);
  assert.equal(guideUsage.get('TFT_Item_GuinsoosRageblade')?.share, LISTED_BUILD_SHARE);
  const fits = rankCompItemFits(
    new Map([
      [VAYNE_S.id, compItemUsage(VAYNE_S)],
      [guide.id, guideUsage],
    ]),
    ['TFT_Item_GuinsoosRageblade']
  );
  assert.equal(fits.get(VAYNE_S.id)?.level, 'core');
  assert.ok((fits.get(VAYNE_S.id)?.score ?? 0) > (fits.get(guide.id)?.score ?? 0));
  // Same with the Guinsoo components: the S comp wants them
  const parts = rankCompItemFits(new Map([[VAYNE_S.id, compItemUsage(VAYNE_S)]]), ['TFT_Item_RecurveBow']);
  assert.equal(parts.get(VAYNE_S.id)?.level, 'core');
});

test('emblemUse fill-ins count for the emblem only: component picks rank, build and name wearers as without them', () => {
  // VN2 22/12/2026: Ấn Pentakill (Kiếm B.F. + Xẻng) and Ấn Hitmaker (Kiếm B.F. + Chảo) filled in on Cổ Điển Jhin raised
  // its demand for Kiếm B.F. and moved it above Cổ Phong Xayah Yuumi; Chảo Vàng found 7 comps instead of 2
  const use = (itemId: string, boards: number, holders: Array<[string, number]>) => ({
    itemId,
    boards,
    copies: boards,
    countedBy: 'board' as const,
    share: boards / 240,
    holders: holders.map(([unitId, copies]) => ({ unitId, copies })),
  });
  const filled = {
    ...VAYNE_S,
    emblemUse: [
      use('DA_Pentakill19_Emblem', 60, [['DA_Locke19', 40]]),
      use('DA_Hitmaker19_Emblem', 50, [['DA_Vayne19', 12], ['DA_Yorick19', 10], ['DA_Kayle19', 9]]),
    ],
  } as MetaComp;
  const plain = new Map([[VAYNE_S.id, compItemUsage(VAYNE_S)]]);
  const withUse = new Map([[VAYNE_S.id, compItemUsage(filled)]]);
  const components = ['TFT_Item_BFSword', 'TFT_Item_Spatula', 'TFT_Item_FryingPan', 'TFT_Item_RecurveBow'];
  for (const picks of [...components.map((c) => [c]), ['TFT_Item_BFSword', 'TFT_Item_FryingPan'], ['TFT_Item_Spatula', 'TFT_Item_Spatula']]) {
    assert.deepEqual(rankCompItemFits(withUse, picks), rankCompItemFits(plain, picks), picks.join('+'));
  }
  for (const id of components) assert.equal(itemPoolCounts(withUse.values()).get(id), itemPoolCounts(plain.values()).get(id), id);
  // The emblem itself is a hit, and its tile counts it
  const penta = rankCompItemFits(withUse, ['DA_Pentakill19_Emblem']).get(VAYNE_S.id);
  assert.deepEqual(penta?.hits, ['DA_Pentakill19_Emblem']);
  assert.deepEqual(penta?.wearers, { DA_Pentakill19_Emblem: ['DA_Locke19'] });
  assert.equal(itemPoolCounts(withUse.values()).get('DA_Pentakill19_Emblem'), 1);
  // Nobody holds a quarter of Ấn Hitmaker: the lineup unit with the most copies (≥ 15%) is named for the emblem itself
  // (Kayle has fewer and is not in the lineup)
  const hit = compItemUsage(filled).get('DA_Hitmaker19_Emblem')!;
  assert.deepEqual([hit.holders, hit.commonHolder], [[], 'DA_Vayne19']);
  assert.deepEqual(rankCompItemFits(withUse, ['DA_Hitmaker19_Emblem']).get(VAYNE_S.id)?.wearers, { DA_Hitmaker19_Emblem: ['DA_Vayne19'] });
  const spread = compItemUsage({ ...filled, emblemUse: [use('DA_Hitmaker19_Emblem', 100, [['DA_Vayne19', 14], ['DA_Yorick19', 13]])] } as MetaComp);
  assert.equal(spread.get('DA_Hitmaker19_Emblem')?.commonHolder, undefined, 'under 15% of the copies: nobody');
  // A malformed entry is skipped, never thrown on (it would take the whole tier list down)
  const broken = { ...VAYNE_S, emblemUse: [{ itemId: 'DA_Hitmaker19_Emblem', boards: 50, copies: 50 }, { boards: 9 }, null] } as unknown as MetaComp;
  assert.doesNotThrow(() => compItemUsage(broken));
  assert.deepEqual(compItemUsage(broken).get('DA_Hitmaker19_Emblem')?.holders, []);
});

test('item fit: a comp with a handful of analysed boards never outranks the S comp on its core item', () => {
  // VN2 10/12/2026: D Ionic Spark Shyvana (4 boards, all with Guinsoo) scored 1.0 and C Ionic Spark Annie
  // (1 board) scored 2.25 on Rod + Rod and 3 on Chain Vest, both above S comps with hundreds of boards
  for (const boards of [1, 2, 4]) {
    const thin = {
      id: `thin-${boards}`,
      tier: 'D',
      avgPlace: 3,
      gamesSampled: boards,
      analysedBoards: boards,
      isLiveClustered: true,
      lowSample: true,
      units: [],
      itemDeltas: ['TFT_Item_GuinsoosRageblade', 'TFT_Item_RunaansHurricane', 'TFT_Item_JeweledGauntlet', 'TFT_Item_GargoyleStoneplate'].map(
        (itemId) => ({ itemId, games: boards, avgPlace: 1, placeDelta: -2 })
      ),
    } as unknown as MetaComp;
    const usages = new Map([
      [VAYNE_S.id, compItemUsage(VAYNE_S)],
      [thin.id, compItemUsage(thin)],
    ]);
    for (const picks of [['TFT_Item_GuinsoosRageblade'], ['TFT_Item_RecurveBow'], ['TFT_Item_GargoyleStoneplate']]) {
      const fits = rankCompItemFits(usages, picks);
      const s = fits.get(VAYNE_S.id)?.score ?? 0;
      const t = fits.get(thin.id)?.score ?? 0;
      assert.ok(s > t, `${boards} boards, ${picks}: S ${s} vs thin ${t}`);
      assert.equal(fits.get(VAYNE_S.id)?.level, 'core', `${boards} boards, ${picks}`);
    }
    // The share is out of ITEM_DELTA_MIN_GAMES boards, not out of the handful
    assert.equal(compItemUsage(thin).get('TFT_Item_GuinsoosRageblade')?.share, boards / 20);
  }
});

test('item deltas: rows from fewer than ITEM_DELTA_MIN_GAMES boards never make the better/worse lists', async () => {
  const { splitItemDeltas, ITEM_DELTA_MIN_GAMES } = await import('../src/components/comps/comp-item-signals');
  const rows = [
    { itemId: 'TFT_Item_FrozenHeart', games: 89, avgPlace: 3.97, placeDelta: -0.43 },
    { itemId: 'TFT_Item_JeweledGauntlet', games: 47, avgPlace: 3.4, placeDelta: -1 },
    { itemId: 'TFT_Item_InfinityEdge', games: 127, avgPlace: 4.61, placeDelta: 0.21 },
    // VN2 Ionic Spark Shyvana: "Cung Xanh 6.00 (−1.00)" from one board
    { itemId: 'TFT_Item_RecurveBow', games: 1, avgPlace: 6, placeDelta: -1 },
    { itemId: 'TFT_Item_Bloodthirster', games: ITEM_DELTA_MIN_GAMES - 1, avgPlace: 5.9, placeDelta: 0.9 },
    { itemId: 'TFT_Item_Redemption', games: 133, avgPlace: 4.43, placeDelta: 0.03 },
  ];
  const { lift, drag } = splitItemDeltas(rows);
  assert.deepEqual(lift.map((r) => r.itemId), ['TFT_Item_JeweledGauntlet', 'TFT_Item_FrozenHeart']);
  assert.deepEqual(drag.map((r) => r.itemId), ['TFT_Item_InfinityEdge']);
});

test('core / flex is read on boards whose main carry is built; too few of them: every board', () => {
  const [ASHE, LULU, TARIC, ZOE] = [...champById.keys()].slice(0, 4);
  const u = (champId: string, items = 0) => ({ champId, stars: 2, items: Array.from({ length: items }, (_, i) => `I${i}`) }) as never;
  // 30 built boards (Ashe 3 items) all with Lulu; 20 half-built or look-alike boards without Lulu
  const built = Array.from({ length: 30 }, () => ({ placement: 3, level: 8, patch: null, units: [u(ASHE, 3), u(LULU, 3), u(TARIC)] }));
  const other = Array.from({ length: 20 }, () => ({ placement: 7, level: 7, patch: null, units: [u(ASHE, 1), u(TARIC), u(ZOE)] }));
  const boards = [...built, ...other];
  // On every board Lulu is on 60% → flex; on the built boards 100% → core
  assert.ok(presenceWithPlaces(boards, 20)!.flex.some((x) => x.champId === LULU));
  const done = finishedBoards(boards, ASHE, 20);
  assert.equal(done.length, 30);
  assert.ok(presenceWithPlaces(done, 20)!.core.some((x) => x.champId === LULU));
  // Not enough built boards, or no carry: every board
  assert.equal(finishedBoards(boards, ASHE, 31).length, 50);
  assert.equal(finishedBoards(boards, undefined, 20).length, 50);
});

import { rerollEndLevel } from '../src/lib/reroll-end-level';
test('a reroll badge names the level most games end at when it is above the roll level', () => {
  // Ngoại Đạo Qiyana 12/12/2026: Slow Roll 6, 34% end at 8, 49% at 9, 13% at 10
  assert.equal(rerollEndLevel('Slow Roll 6', [{ level: 8, share: 33.6 }, { level: 9, share: 48.8 }, { level: 10, share: 12.6 }]), 9);
  // Most games end where the comp rolls: nothing to add
  assert.equal(rerollEndLevel('Slow Roll 7', [{ level: 7, share: 60 }, { level: 8, share: 40 }]), null);
  assert.equal(rerollEndLevel('Fast 9', [{ level: 9, share: 80 }]), null);
  assert.equal(rerollEndLevel('Slow Roll 6', undefined), null);
});

test('arrows ignore snapshots taken before the change of method; one snapshot after it shows moves since it', () => {
  const before = '2026-12-14';
  assert.ok(before < TIER_METHOD_EPOCH_DAY);
  const history = { days: { [before]: { jhin: 'S+', ashe: 'S+' }, [TIER_METHOD_EPOCH_DAY]: { jhin: 'B', ashe: 'A' } } } as Parameters<typeof tierMovesFromHistory>[0];
  const live = [{ id: 'jhin', tier: 'B' }, { id: 'ashe', tier: 'S' }] as unknown as MetaComp[];
  const moves = tierMovesFromHistory(sinceMethodEpoch(history), live).map((c) => c.tierMove ?? null);
  // jhin: S+ → B happened across the method change: no arrow; ashe moved A → S since the first new snapshot: ↑
  assert.deepEqual(moves, [null, 'up']);
  assert.deepEqual(Object.keys(sinceMethodEpoch(history)!.days), [TIER_METHOD_EPOCH_DAY]);
  assert.deepEqual(tierMovesFromHistory(sinceMethodEpoch({ days: { [before]: { jhin: 'S+' } } }), live).map((c) => c.tierMove ?? null), [null, null]);
});

import { computePatchTrend, isRealPatchTrend } from '../src/lib/clustering/comp-signals';

test('patch trend: game counts are stored and a gap inside placement noise is not a trend (Kayle ▲0.06, 16/12)', () => {
  const pair = { current: '19.2', previous: '19.1' };
  const boards = (patch: string, places: number[]) => places.map((placement) => ({ patch, placement, level: 8, units: [] }));
  // 20 games a side, 4.15 vs 4.25: listed by computePatchTrend (≥ 20 a side) but far inside the ±0.72 noise band
  const small = computePatchTrend(
    [...boards('19.2', Array.from({ length: 20 }, (_, i) => (i % 8) + 1).map((p, i) => (i < 1 ? 1 : p))), ...boards('19.1', Array.from({ length: 20 }, (_, i) => (i % 8) + 1))],
    pair,
    20
  )!;
  assert.equal(small.games, 20);
  assert.equal(small.prevGames, 20);
  assert.equal(isRealPatchTrend(small), false);
  // the same 0.06 on 1,000 games a side is still noise (needs ≈0.20)
  assert.equal(isRealPatchTrend({ ...small, delta: -0.06, games: 1000, prevGames: 1000 }), false);
  // a 0.3 drop on 1,000 games a side is real, either way
  assert.equal(isRealPatchTrend({ ...small, delta: -0.3, games: 1000, prevGames: 1000 }), true);
  assert.equal(isRealPatchTrend({ ...small, delta: 0.3, games: 1000, prevGames: 1000 }), true);
  // payloads built before the counts were stored show nothing
  assert.equal(isRealPatchTrend({ patch: '19.2', prevPatch: '19.1', avgPlace: 4, prevAvgPlace: 4.6, delta: -0.6 }), false);
  assert.equal(isRealPatchTrend(undefined), false);
});

import { compHeroAugment, heroAugmentShare, isDamageItem } from '../src/lib/hero-augment';

test('hero augment: a hero unit holding two damage items (no Thief’s Gloves) is read as its Hero Augment comp', () => {
  // Hát Chính Renekton (16/12/2026): Renekton 3★ with Infinity Edge, Sterak, Hand of Justice = MetaTFT's Renekton Hero Augment cluster
  const renekton = compHeroAugment([
    { champId: 'DA_Ashe19', items: [] },
    { champId: 'DA_Renekton19', items: ['TFT_Item_InfinityEdge', 'TFT_Item_SteraksGage', 'TFT_Item_UnstableConcoction'] },
  ]);
  assert.equal(renekton?.champId, 'DA_Renekton19');
  assert.equal(renekton?.augment.apiName, 'DA_Renekton19_HeroAugment');
  assert.deepEqual(renekton?.damageItems, ['TFT_Item_InfinityEdge', 'TFT_Item_UnstableConcoction']);
  // the same unit as a tank, or holding Thief's Gloves (random items), is not
  assert.equal(compHeroAugment([{ champId: 'DA_Annie19', items: ['TFT_Item_GargoyleStoneplate', 'TFT_Item_SpiritVisage'] }]), null);
  assert.equal(compHeroAugment([{ champId: 'DA_Lillia19', items: ['TFT_Item_ThiefsGloves', 'TFT_Item_Bloodthirster', 'TFT_Item_JeweledGauntlet'] }]), null);
  // a carry without a Hero Augment is never one
  assert.equal(compHeroAugment([{ champId: 'DA_Kayle19', items: ['TFT_Item_GuinsoosRageblade', 'TFT_Item_JeweledGauntlet'] }]), null);
  // radiant items count like their base item
  assert.equal(isDamageItem('DA_InfinityEdgeRadiant'), true);
  assert.equal(isDamageItem('TFT_Item_WarmogsArmor'), false);
});

test('hero augment share: the hero unit\'s damage items over twice the analysed boards (Hát Chính Renekton 16/12/2026)', () => {
  const R = 'DA_Renekton19';
  const delta = (itemId: string, games: number, holders: Array<[string, number]>) => ({
    itemId, games, avgPlace: 4.5, placeDelta: 0, holders: holders.map(([champId, g]) => ({ champId, games: g })),
  });
  // Live VN2 numbers of the comp: 330 boards, Renekton on Infinity Edge 99, Hand of Justice 104, Bloodthirster 37,
  // Titan's 26, Guardian Angel 8 → 274 / 660 ≈ 42% (45% counted board by board the day before). Steadfast Heart
  // (NightHarvester) is a durability item since 21/12/2026: its 9 do not count
  const comp = {
    analysedBoards: 330,
    itemDeltas: [
      delta('TFT_Item_InfinityEdge', 254, [['DA_Ashe19', 155], [R, 99]]),
      delta('TFT_Item_UnstableConcoction', 131, [[R, 104]]),
      delta('TFT_Item_Bloodthirster', 80, [[R, 37]]),
      delta('TFT_Item_TitansResolve', 55, [[R, 26]]),
      delta('TFT_Item_NightHarvester', 29, [[R, 9]]),
      delta('TFT_Item_GuardianAngel', 15, [[R, 8]]),
      // Sterak and tank items are not damage items: not counted
      delta('TFT_Item_SteraksGage', 138, [[R, 118]]),
      delta('TFT_Item_GargoyleStoneplate', 258, [['DA_Illaoi19', 100]]),
    ],
  };
  const got = heroAugmentShare(comp, R);
  assert.equal(got?.boards, 330);
  assert.ok(Math.abs((got?.share ?? 0) - 274 / 660) < 1e-9);
  // Ashe's Infinity Edge does not count for Renekton
  assert.ok(Math.abs((heroAugmentShare(comp, 'DA_Ashe19')?.share ?? 0) - 155 / 660) < 1e-9);
  // No item data, no boards, or the unit holds no damage item: no estimate
  assert.equal(heroAugmentShare({ analysedBoards: 330 }, R), null);
  assert.equal(heroAugmentShare({ analysedBoards: 0, itemDeltas: comp.itemDeltas }, R), null);
  assert.equal(heroAugmentShare(comp, 'DA_Illaoi19'), null);
  // Capped at 100%
  assert.equal(heroAugmentShare({ analysedBoards: 10, itemDeltas: [delta('TFT_Item_InfinityEdge', 10, [[R, 30]])] }, R)?.share, 1);
});

import { isOffbeatCurrent } from '../src/lib/offbeat/offbeat-current';

test('bài dị stay listed through their set, hidden once a newer set is live (owner 16/12/2026: 19.2 emptied /bai-di)', () => {
  const at = (addedPatch?: string) => ({ offbeat: addedPatch ? ({ addedPatch } as never) : undefined });
  assert.equal(isOffbeatCurrent(at('19.1'), '19.1'), true);
  assert.equal(isOffbeatCurrent(at('19.1'), '19.2'), true); // a later patch of the same set
  assert.equal(isOffbeatCurrent(at('19.1'), '19.10'), true);
  assert.equal(isOffbeatCurrent(at('19.2'), '19.1'), true); // stale bundle label
  assert.equal(isOffbeatCurrent(at('19.3'), '20.1'), false); // a new set
  assert.equal(isOffbeatCurrent(at(), '20.1'), true); // unknown patch: listed
  assert.equal(isOffbeatCurrent(at('19.1'), null), true);
});
