/**
 * comp_day_details fold + read + detail blocks (owner 13/12/2026: "số liệu website quá nhỏ"). Real SQLite
 * (node:sqlite, in memory) through the DbAdapter the Worker uses. Run: npm run test:comp-day-details
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NodeSqliteAdapter } from '../src/lib/db/nodeSqlite';
import { RANKED_TFT_QUEUE_ID, type DbStatement } from '../src/lib/db/adapter';
import { boardDetailRows, DETAIL_SAMPLE_EVERY, detailTotalsQuery, foldNewMatchesIntoDetails, inDetailSample, KEEP_DAYS, readCompDetailTotals } from '../src/lib/stats/comp-day-details';
import { globalDetailPool, pooledDetailFor } from '../src/lib/clustering/global-detail-pool';
import type { MetaComp } from '../src/types/tft';
import { detailBlocksFromTotals } from '../src/lib/clustering/comp-detail-blocks';
import { chooseReadWindow, DEFAULT_WINDOW, readAggregateCounts, readWeightedCompStats, THIN_WINDOW } from '../src/lib/stats/comp-day-aggregates';
import { itemById, tftData } from '../src/data/gameData';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 13, 6);
const CARRY = tftData.champions[0].apiName;
const TANK = tftData.champions[1].apiName;
const FULL = [...itemById.values()].filter((i) => i.category !== 'component').slice(0, 3).map((i) => i.apiName);
const COMPONENT = [...itemById.values()].find((i) => i.category === 'component')?.apiName ?? 'TFT_Item_BFSword';

/** `n` ranked matches of a region: placements 1–4 play comp cA (carry 2★ with 3 full items), 5–8 play cB */
async function store(db: NodeSqliteAdapter, region: string, n: number, opts: { dayAgo?: number; rank?: number; offset?: number } = {}) {
  const statements: DbStatement[] = [];
  for (let i = 0; i < n; i++) {
    const id = `${region}_${(opts.offset ?? 0) + i}`;
    const boards = Array.from({ length: 8 }, (_, p) => ({
      puuid: `${id}-${p}`,
      riot_id: null,
      placement: p + 1,
      level: 8,
      gold_left: 0,
      damage_dealt: 0,
      cluster_id: p < 4 ? 'cA' : 'cB',
      augments_json: null,
      traits_json: null,
      units_json: JSON.stringify([
        { champId: CARRY, stars: p < 2 ? 3 : 2, cost: 4, items: p < 4 ? FULL : [COMPONENT], row: 3, col: 3 },
        { champId: TANK, stars: 2, cost: 2, items: [], row: 0, col: 3 },
        { champId: CARRY, stars: 2, cost: 4, items: [], row: 0, col: 0, isSummon: true },
      ]),
    }));
    statements.push(
      {
        sql: `INSERT INTO matches (match_id, region, game_datetime, patch, queue_id, tft_set_number, raw_json, ingested_at)
              VALUES (?, ?, ?, '19.1', ?, 19, '', ?)`,
        params: [id, region, NOW - (opts.dayAgo ?? 1) * DAY + i, RANKED_TFT_QUEUE_ID, NOW - 3600_000 + i],
      },
      { sql: 'INSERT INTO match_boards (match_id, boards_json) VALUES (?, ?)', params: [id, JSON.stringify(boards)] },
      { sql: 'INSERT INTO match_rank (match_id, rank_level) VALUES (?, ?)', params: [id, opts.rank ?? 6] }
    );
  }
  for (let i = 0; i < statements.length; i += 60) await db.batch(statements.slice(i, i + 60));
}

const sum = async (db: NodeSqliteAdapter, kind: string) =>
  Number((await db.queryFirst<{ n: number }>('SELECT SUM(games) n FROM comp_day_details WHERE kind = ?', [kind]))?.n ?? 0);

test('fold: one row set per board, never twice, summons and components left out', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  await store(db, 'VN2', 3);
  assert.equal(await foldNewMatchesIntoDetails(db, 400, NOW, 1), 3);
  assert.equal(await sum(db, 'b'), 24); // 3 matches × 8 boards
  assert.equal(await sum(db, 's'), 48); // carry + tank per board (the summon copy is skipped)
  assert.equal(await sum(db, 'c'), 12); // only cA boards carry full items (cB: a component only)
  // run again: the ledger stops a second count
  assert.equal(await foldNewMatchesIntoDetails(db, 400, NOW, 1), 0);
  assert.equal(await sum(db, 'b'), 24);
});

test('read + blocks: per comp, builds / stars / items / holders from every folded board', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  await store(db, 'VN2', 5);
  await store(db, 'KR', 2, { offset: 100 });
  await foldNewMatchesIntoDetails(db, 400, NOW, 1);
  const group = (c: string) => (c === 'cA' ? 'compA' : c === 'cB' ? 'compB' : undefined);
  const vn = await readCompDetailTotals(db, 'VN2', 19, 1, 3, group, NOW);
  const a = vn.get('compA');
  assert.ok(a);
  assert.equal(a.boards, 20);
  assert.equal(a.placeSum, 5 * (1 + 2 + 3 + 4));
  const blocks = detailBlocksFromTotals(a);
  assert.equal(blocks.analysedBoards, 20);
  assert.deepEqual(blocks.bisDeltas[CARRY][0].items, [...FULL].sort());
  assert.equal(blocks.bisDeltas[CARRY][0].games, 20);
  assert.deepEqual(
    blocks.starRates[CARRY].map((s) => [s.stars, s.rate]),
    [
      [2, 50],
      [3, 50],
    ]
  );
  assert.equal(blocks.itemDeltas[0].games, 20);
  assert.deepEqual(blocks.itemDeltas[0].holders, [{ champId: CARRY, games: 20 }]);
  // GLOBAL pools every server
  assert.equal((await readCompDetailTotals(db, 'GLOBAL', 19, 1, 3, group, NOW)).get('compA')?.boards, 28);
  // a rank floor / an exact set of levels
  assert.equal((await readCompDetailTotals(db, 'VN2', 19, 7, 3, group, NOW)).size, 0);
  assert.equal((await readCompDetailTotals(db, 'VN2', 19, [6], 3, group, NOW)).get('compA')?.boards, 20);
});

test('backfill starts BACKFILL_DAYS back; rows past KEEP_DAYS are pruned and old games skipped', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  await store(db, 'VN2', 2, { dayAgo: KEEP_DAYS + 2 });
  await store(db, 'VN2', 2, { offset: 50 });
  await foldNewMatchesIntoDetails(db, 400, NOW, 1);
  assert.equal(await sum(db, 'b'), 16); // only the 2 recent matches
  await db.execute(
    `INSERT INTO comp_day_details (region, set_number, day, rank_level, cluster_id, kind, unit_id, item_key, games, place_sum)
     VALUES ('VN2', 19, ?, 6, 'old', 'b', '', '', 5, 20)`,
    [Math.floor(NOW / DAY) - KEEP_DAYS - 3]
  );
  await foldNewMatchesIntoDetails(db, 400, NOW, 1);
  assert.equal(await sum(db, 'b'), 16); // the old row is gone
});

test('read window: 3 days, or 7 days (half-life 2) for a thin server', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  const add = (region: string, matches: number) =>
    db.execute(
      `INSERT INTO comp_day_stats (region, set_number, day, patch, rank_level, cluster_id, games, p1, p2, p3, p4, p5, p6, p7, p8)
       VALUES (?, 19, ?, '19.1', 6, 'cA', ?, 0, 0, 0, 0, 0, 0, 0, 0)`,
      [region, Math.floor(NOW / DAY) - 1, matches * 8]
    );
  await add('VN2', 5000);
  await add('KR', 800);
  assert.deepEqual(await chooseReadWindow(db, 'VN2', 19, 5, NOW), DEFAULT_WINDOW);
  assert.deepEqual(await chooseReadWindow(db, 'KR', 19, 5, NOW), THIN_WINDOW);
  // rank levels the server lacks: thin too
  assert.deepEqual(await chooseReadWindow(db, 'VN2', 19, [9, 10], NOW), THIN_WINDOW);
});

test('sample: 1 match in DETAIL_SAMPLE_EVERY by id, stable, skipped matches write no rows and no ledger', async () => {
  // Spread over real-looking ids, close to 1 in DETAIL_SAMPLE_EVERY
  const ids = Array.from({ length: 20_000 }, (_, i) => `VN2_${1_500_000_000 + i * 7}`);
  const share = ids.filter((id) => inDetailSample(id)).length / ids.length;
  assert.ok(Math.abs(share - 1 / DETAIL_SAMPLE_EVERY) < 0.01, `share ${share}`);
  assert.equal(inDetailSample('VN2_42'), inDetailSample('VN2_42'));
  assert.equal(inDetailSample('anything', 1), true);

  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  await store(db, 'VN2', 40);
  const expected = Array.from({ length: 40 }, (_, i) => `VN2_${i}`).filter((id) => inDetailSample(id)).length;
  assert.ok(expected > 0 && expected < 40);
  assert.equal(await foldNewMatchesIntoDetails(db, 400, NOW), expected);
  assert.equal(await sum(db, 'b'), expected * 8);
  const ledger = Number((await db.queryFirst<{ n: number }>('SELECT COUNT(*) n FROM comp_detail_folded'))?.n ?? 0);
  assert.equal(ledger, expected);
});

test('sample: the 1-in-10 matches are a subset of the 1-in-5 ones already folded', () => {
  const ids = Array.from({ length: 5_000 }, (_, i) => `KR_${8_000_000_000 + i * 13}`);
  for (const id of ids) if (inDetailSample(id, 10)) assert.ok(inDetailSample(id, 5), id);
});

test('read: the GLOBAL comp_day_stats reads walk the primary key too (window, weighted stats, counts)', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  await db.execute(
    `INSERT INTO api_snapshots (key, body_json, updated_at) VALUES ('agg:comp-day:watermark', '{"at":0,"caughtUp":true}', 0)
     ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json`
  );
  const seen: { sql: string; params: unknown[] }[] = [];
  const spy = new Proxy(db, {
    get(target, prop, recv) {
      const v = Reflect.get(target, prop, recv);
      if ((prop === 'queryAll' || prop === 'queryFirst') && typeof v === 'function')
        return (sql: string, params: unknown[] = []) => {
          if (/FROM comp_day_(stats|details)/.test(sql)) seen.push({ sql, params });
          return v.call(target, sql, params);
        };
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
  await chooseReadWindow(spy, 'GLOBAL', 19, 3, NOW);
  await readWeightedCompStats(spy, 'GLOBAL', 19, 3, NOW);
  assert.ok(await readAggregateCounts(spy, 'GLOBAL', { setNumber: 19, sinceMs: NOW - 3 * DAY, minRankLevel: 3 }));
  assert.equal(seen.length, 3);
  for (const q of seen) {
    const plan = (await db.queryAll<{ detail: string }>(`EXPLAIN QUERY PLAN ${q.sql}`, q.params as never)).map((r) => r.detail).join(' | ');
    assert.doesNotMatch(plan, /SCAN comp_day_stats/, `${q.sql}: ${plan}`);
  }
});

test('read: every detail read walks the primary key, GLOBAL included (no full-table scan, 14/12/2026)', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  for (const [region, rank] of [['GLOBAL', 3], ['VN2', 3], ['GLOBAL', [6, 7]], ['KR', [0]]] as const) {
    const { sql, params } = detailTotalsQuery(region, 19, rank, 3, NOW);
    const plan = (await db.queryAll<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`, params)).map((r) => r.detail).join(' | ');
    assert.match(plan, /SEARCH comp_day_details USING (COVERING )?INDEX/, `${region}: ${plan}`);
    assert.doesNotMatch(plan, /SCAN comp_day_details/, `${region}: ${plan}`);
  }
});

test('pool: a thin server comp borrows the stored GLOBAL comp by id or by one of its clusters', () => {
  const blocks = (boards: number) => ({
    analysedBoards: boards,
    starRates: { A: [{ stars: 2 as const, rate: 100, avgPlace: 4 }] },
    bisDeltas: {},
    itemDeltas: [{ itemId: 'X', games: boards, avgPlace: 4, placeDelta: 0 }],
  });
  const pool = globalDetailPool([
    { id: 'compA', clusterIds: ['cA', 'cA2'], ...blocks(900) },
    { id: 'compB', ...blocks(300) },
    // a cluster in two GLOBAL comps keeps the bigger one
    { id: 'compC', clusterIds: ['cA2'], ...blocks(100) },
    // no detail blocks / already borrowed: never pooled
    { id: 'compD', analysedBoards: 500 } as Partial<MetaComp> as MetaComp,
    { id: 'compE', detailScope: 'GLOBAL', ...blocks(800) },
  ]);
  assert.equal(pooledDetailFor(pool, 'compA', [])?.analysedBoards, 900);
  // server comp named after another cluster of the same GLOBAL comp
  assert.equal(pooledDetailFor(pool, 'cA2', ['cA2'])?.analysedBoards, 900);
  assert.equal(pooledDetailFor(pool, 'local-only', ['cZ', 'compB'])?.analysedBoards, 300);
  assert.equal(pooledDetailFor(pool, 'compD', []), undefined);
  assert.equal(pooledDetailFor(pool, 'compE', []), undefined);
  assert.equal(pooledDetailFor(pool, 'nothing', ['cZ']), undefined);
  // holders always an array, like detailBlocksFromTotals
  assert.deepEqual(pooledDetailFor(pool, 'compB', [])?.itemDeltas[0].holders, []);
});

test("Thief's Gloves: their random items are neither stored nor read back from older rows (28/12/2026)", async () => {
  const TG = 'TFT_Item_ThiefsGloves';
  const [A, B] = FULL.filter((id) => id !== TG);
  const rows = boardDetailRows([{ champId: CARRY, stars: 2, items: [TG, A, B] }]);
  assert.deepEqual(rows.filter(([kind]) => kind === 'c'), [['c', CARRY, TG]]);

  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  const today = Math.floor(NOW / DAY);
  const add = (kind: string, unit: string, key: string, games: number) =>
    db.execute(
      'INSERT INTO comp_day_details (region, set_number, day, rank_level, cluster_id, kind, unit_id, item_key, games, place_sum) VALUES (?,?,?,?,?,?,?,?,?,?)',
      ['VN2', 19, today, 3, 'cA', kind, unit, key, games, games * 4]
    );
  await add('b', '', '', 100);
  await add('s', CARRY, '2', 100);
  await add('c', CARRY, [A, B, TG].sort().join('+'), 12);
  await add('c', CARRY, TG, 8);
  await add('c', CARRY, [A, B].sort().join('+'), 5);
  const t = (await readCompDetailTotals(db, 'VN2', 19, 0, 3, (id) => id, NOW)).get('cA')!;
  assert.equal(t.held.get(CARRY)!.get(TG), 20);
  assert.equal(t.held.get(CARRY)!.get(A), 5);
  const blocks = detailBlocksFromTotals(t);
  assert.deepEqual(blocks.bisDeltas[CARRY].map((x) => [x.items, x.games]), [[[TG], 20], [[A, B].sort(), 5]]);
});
