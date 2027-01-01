import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeUnitItemInsights } from '../src/lib/stats/insights-compute';
import { handleInsightsRequest } from '../src/lib/stats/insights-api';
import { fetchTopItems } from '../src/lib/stats/insights-client';
import { readUnitItems, rebuildInsights } from '../src/lib/stats/insights-store';
import { topPlayedItems } from '../src/lib/game-item-suggestions';
import { NodeSqliteAdapter } from '../src/lib/db/nodeSqlite';
import type { DbAdapter } from '../src/lib/db/adapter';

const u = (champId: string, items: string[], stars: 1 | 2 | 3 = 2) => ({ champId, stars, cost: 5, items, row: 0, col: 0 });
const board = (placement: number, units: ReturnType<typeof u>[]) => ({ placement, clusterId: 'x', augments: [], units });
const IE = 'TFT_Item_InfinityEdge', GS = 'TFT_Item_MadredsBloodrazor', DB = 'TFT_Item_Deathblade', BT = 'TFT_Item_Bloodthirster';

test('an item is measured against the champion holding as many items, not its overall average (21/12)', () => {
  const boards = [
    // 40 boards with no items: 6th
    ...Array.from({ length: 40 }, () => board(6, [u('DA_Jinx19', [])])),
    // 40 boards with three items, IE + GS + DB: 2nd; 40 with IE + GS + BT: 3rd
    ...Array.from({ length: 40 }, () => board(2, [u('DA_Jinx19', [IE, GS, DB])])),
    ...Array.from({ length: 40 }, () => board(3, [u('DA_Jinx19', [IE, GS, BT])])),
  ];
  const [jinx] = computeUnitItemInsights(boards, 20);
  assert.equal(jinx.adjusted, true);
  assert.equal(jinx.avgPlace, 3.67);
  const ie = jinx.items.find((i) => i.id === IE)!;
  // IE is on every 3-item board: no better than the champion with three items (2.5), whatever the overall 3.67
  assert.equal(ie.avgPlace, 2.5);
  assert.equal(ie.placeDelta, 0);
  assert.equal(jinx.items.find((i) => i.id === DB)!.placeDelta, -0.5);
  assert.equal(jinx.items.find((i) => i.id === BT)!.placeDelta, 0.5);
  assert.deepEqual(jinx.itemCounts, [{ key: 0, share: 33.3, avgPlace: 6 }, { key: 3, share: 66.7, avgPlace: 2.5 }]);
  assert.deepEqual(jinx.builds.map((b) => b.placeDelta), [-0.5, 0.5]);
  // pairs: IE+GS on every 3-item board (delta 0), IE+DB / GS+DB better, IE+BT / GS+BT worse
  const pair = (a: string, b: string) => jinx.pairs!.find((p) => p.items.join('+') === [a, b].sort().join('+'))!;
  assert.equal(pair(IE, GS).placeDelta, 0);
  assert.equal(pair(GS, DB).placeDelta, -0.5);
});

test('star levels and the most-itemed copy of a champion on one board', () => {
  const boards = [
    ...Array.from({ length: 30 }, () => board(5, [u('DA_Nasus19', [], 2), u('DA_Nasus19', [BT], 1)])),
    ...Array.from({ length: 10 }, () => board(1, [u('DA_Nasus19', [BT, GS], 3)])),
  ];
  const [nasus] = computeUnitItemInsights(boards, 5);
  // the copy holding items is the one counted (1★ with BT), once per board
  assert.deepEqual(nasus.stars, [{ key: 1, share: 75, avgPlace: 5 }, { key: 3, share: 25, avgPlace: 1 }]);
  assert.deepEqual(nasus.itemCounts?.map((c) => c.key), [1, 2]);
});

test('a 3-item build shows from 8 boards when the item floor is 20 (21/12: no build reached 20 on VN2/GLOBAL)', () => {
  const boards = [
    ...Array.from({ length: 30 }, () => board(5, [u('DA_Smeech19', [])])),
    // 9 boards of one build, 7 of another: the first clears 8, the second does not
    ...Array.from({ length: 9 }, () => board(2, [u('DA_Smeech19', [IE, GS, DB])])),
    ...Array.from({ length: 7 }, () => board(3, [u('DA_Smeech19', [IE, GS, BT])])),
    ...Array.from({ length: 10 }, () => board(4, [u('DA_Smeech19', [IE, DB, BT])])),
  ];
  const [smeech] = computeUnitItemInsights(boards, 20);
  const keys = smeech.builds.map((b) => b.items.join('+')).sort();
  // Only two builds clear 8 boards, fewer than a page wants: the floor steps down to 5 and the 7-board build joins
  assert.deepEqual(keys, [[IE, GS, DB], [IE, GS, BT], [IE, DB, BT]].map((x) => [...x].sort().join('+')).sort());
});

test('three-item boards spread thin still give 3-item builds, never one-off triples (Lee Sin 22/12)', () => {
  const GA = 'TFT_Item_GuardianAngel', ST = 'TFT_Item_SteraksGage', TR = 'TFT_Item_TitansResolve';
  const boards = [
    ...Array.from({ length: 40 }, () => board(5, [u('DA_LeeSin19', [])])),
    // Four triples of 4 boards each (none near 8), one of 2 boards
    ...Array.from({ length: 4 }, () => board(2, [u('DA_LeeSin19', [BT, GA, ST])])),
    ...Array.from({ length: 4 }, () => board(3, [u('DA_LeeSin19', [BT, ST, TR])])),
    ...Array.from({ length: 4 }, () => board(3, [u('DA_LeeSin19', [GA, ST, TR])])),
    ...Array.from({ length: 4 }, () => board(4, [u('DA_LeeSin19', [BT, GA, TR])])),
    ...Array.from({ length: 2 }, () => board(1, [u('DA_LeeSin19', [IE, GS, DB])])),
  ];
  const [lee] = computeUnitItemInsights(boards, 20);
  assert.equal(lee.builds.length, 4);
  assert.ok(lee.builds.every((b) => b.items.length === 3));
  assert.ok(!lee.builds.some((b) => b.items.includes(IE)), 'a 2-board triple never shows');
});

test('a filler with few itemised boards keeps its row: items from 8 boards, no-item share kept (Kayn 21/12)', () => {
  const boards = [
    ...Array.from({ length: 90 }, () => board(5, [u('DA_Kayn19', [])])),
    ...Array.from({ length: 9 }, () => board(4, [u('DA_Kayn19', [BT])])),
    ...Array.from({ length: 4 }, () => board(3, [u('DA_Kayn19', [DB])])),
  ];
  const [kayn] = computeUnitItemInsights(boards, 20);
  assert.ok(kayn, 'the champion is kept');
  assert.deepEqual(kayn.items.map((i) => i.id), [BT]);
  assert.equal(kayn.itemCounts?.find((c) => c.key === 0)?.share, 87.4);
});

test('a champion with no item row at all is still kept for its spread', () => {
  const boards = Array.from({ length: 30 }, () => board(6, [u('DA_Zoe19', [])]));
  const [zoe] = computeUnitItemInsights(boards, 20);
  assert.equal(zoe.items.length, 0);
  assert.deepEqual(zoe.itemCounts, [{ key: 0, share: 100, avgPlace: 6 }]);
});

test('a champion on every board of a full sample is summed in linear time (21–25/12: quadratic, cron ticks cut off)', () => {
  // 40,000 boards of one champion: ~0.1 s when linear, over 10 s with a bucket copy or a mean per board
  const boards = Array.from({ length: 40_000 }, (_, i) => board((i % 8) + 1, [u('DA_Jinx19', i % 2 ? [IE, GS, DB] : [IE, GS, BT])]));
  const t = process.cpuUsage();
  const [jinx] = computeUnitItemInsights(boards, 20);
  const used = process.cpuUsage(t);
  assert.equal(jinx.items.find((i) => i.id === IE)?.pickRate, 100);
  assert.ok((used.user + used.system) / 1000 < 3000, `took ${Math.round((used.user + used.system) / 1000)} ms of CPU`);
});

test("Thief's Gloves count alone and as three slots: their random items are not the champion's items (28/12)", () => {
  const TG = 'TFT_Item_ThiefsGloves';
  const boards = [
    ...Array.from({ length: 30 }, () => board(2, [u('DA_Locke19', [TG, BT, GS])])),
    ...Array.from({ length: 30 }, () => board(4, [u('DA_Locke19', [IE, GS, DB])])),
  ];
  const [locke] = computeUnitItemInsights(boards, 20);
  assert.equal(locke.items.some((i) => i.id === BT), false);
  assert.equal(locke.items.find((i) => i.id === GS)!.pickRate, 50);
  // measured against the champion with full slots (3), not against one-item boards
  assert.equal(locke.items.find((i) => i.id === TG)!.placeDelta, -1);
  assert.deepEqual(locke.itemCounts?.map((c) => c.key), [3]);
  assert.deepEqual(locke.builds.map((b) => b.items.includes(TG)), [false]);
});

/* ---------------- kind=top-items: the champion tooltips' items in one request (01/01/2027) ---------------- */

const topItems = async (db: DbAdapter, query: string) =>
  handleInsightsRequest(db, new URLSearchParams(`kind=top-items&${query}`)) as Promise<{ status: number; body: { data: Record<string, string[]> | null } }>;

const storedBoards = () => [
  ...Array.from({ length: 40 }, () => board(2, [u('DA_Jinx19', [IE, GS, DB]), u('DA_Nasus19', [BT]), u('DA_Zoe19', [])])),
  ...Array.from({ length: 25 }, () => board(4, [u('DA_Jinx19', [IE, GS, BT]), u('DA_Nasus19', [BT, GS, 'TFT_Item_TacticiansRing'])])),
];

test('top-items: every champion gets the six items its own request gave, from one read', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await rebuildInsights(db, 'GLOBAL', 'ALL', storedBoards() as never, 20, 1);
  const reads: string[] = [];
  const counted = new Proxy(db, {
    get(target, key) {
      const value = Reflect.get(target, key) as unknown;
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        if (key === 'queryFirst' || key === 'queryAll') reads.push(String(args[0]));
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  }) as unknown as DbAdapter;
  const { status, body } = await topItems(counted, 'region=GLOBAL');
  assert.equal(status, 200);
  assert.equal(reads.length, 1);
  const data = body.data!;
  assert.deepEqual(Object.keys(data).sort(), ['DA_Jinx19', 'DA_Nasus19', 'DA_Zoe19']);
  for (const id of Object.keys(data)) assert.deepEqual(data[id], topPlayedItems(await readUnitItems(db, 'GLOBAL', 'ALL', id), 6), id);
  assert.deepEqual(new Set(data.DA_Jinx19), new Set([IE, GS, DB, BT]));
  assert.deepEqual(new Set(data.DA_Nasus19), new Set([BT, GS]), "Tactician's items are left out");
  assert.deepEqual(data.DA_Zoe19, []);
});

test('top-items: a server with no stored items answers with GLOBAL, and null when there are none at all', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  assert.equal((await topItems(db, 'region=KR')).body.data, null);
  await rebuildInsights(db, 'GLOBAL', 'ALL', storedBoards() as never, 20, 1);
  assert.deepEqual((await topItems(db, 'region=KR')).body.data, (await topItems(db, 'region=GLOBAL')).body.data);
});

test('fetchTopItems: a failed request is asked again, an answer lasts the whole visit', async () => {
  const realFetch = globalThis.fetch;
  const realNow = Date.now;
  const urls: string[] = [];
  let status = 404;
  globalThis.fetch = (async (url: string) => {
    urls.push(String(url));
    return new Response(JSON.stringify({ data: { DA_Jinx19: [IE] } }), { status });
  }) as typeof fetch;
  try {
    assert.equal(await fetchTopItems(), null);
    status = 200;
    const [a, b] = await Promise.all([fetchTopItems(), fetchTopItems()]);
    assert.deepEqual(a, { DA_Jinx19: [IE] });
    assert.equal(a, b);
    Date.now = () => realNow() + 3_600_000;
    assert.deepEqual(await fetchTopItems(), { DA_Jinx19: [IE] });
    assert.deepEqual(urls, Array(2).fill('/api/tft/insights?kind=top-items&region=GLOBAL'));
  } finally {
    globalThis.fetch = realFetch;
    Date.now = realNow;
  }
});
