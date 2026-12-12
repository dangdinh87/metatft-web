/**
 * comp_day_stats fold and weighted read (audit 10/12/2026 P2-28, P2-6). Real SQLite (node:sqlite,
 * in memory) through the same DbAdapter the Worker uses. Run: npm run test:comp-day-fold
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NodeSqliteAdapter } from '../src/lib/db/nodeSqlite';
import { MAX_ATOMIC_BATCH, RANKED_TFT_QUEUE_ID, type DbAdapter, type DbStatement } from '../src/lib/db/adapter';
import { BALANCE_DECAY, foldNewMatchesIntoDayStats, readWeightedCompStats } from '../src/lib/stats/comp-day-aggregates';
import { balanceMidpatchDays } from '../src/lib/stats/balance-midpatch-days';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 10, 3);
const WM = 'agg:comp-day:watermark';

/** Fresh in-memory store with `n` ranked VN2 matches; every board of a match is its own comp (worst case for buckets) */
async function store(n: number, clustersPerMatch = 8): Promise<NodeSqliteAdapter> {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  const statements: DbStatement[] = [];
  for (let i = 0; i < n; i++) {
    const id = `VN2_${1000 + i}`;
    const boards = Array.from({ length: 8 }, (_, p) => ({
      puuid: `p${i}-${p}`,
      riot_id: null,
      placement: p + 1,
      level: 8,
      gold_left: 0,
      damage_dealt: 0,
      cluster_id: `c${(i * 8 + p) % (clustersPerMatch * n)}`,
      augments_json: null,
      traits_json: null,
      units_json: null,
    }));
    statements.push(
      {
        sql: `INSERT INTO matches (match_id, region, game_datetime, patch, queue_id, tft_set_number, raw_json, ingested_at)
              VALUES (?, 'VN2', ?, '19.1', ?, 19, '', ?)`,
        params: [id, NOW - DAY + i, RANKED_TFT_QUEUE_ID, 1_000 + i],
      },
      { sql: 'INSERT INTO match_boards (match_id, boards_json) VALUES (?, ?)', params: [id, JSON.stringify(boards)] },
      { sql: 'INSERT INTO match_rank (match_id, rank_level) VALUES (?, 8)', params: [id] }
    );
  }
  for (let i = 0; i < statements.length; i += 60) await db.batch(statements.slice(i, i + 60));
  return db;
}

/** Wraps an adapter: records each batch() size, optionally fails one batch call */
function spy(db: DbAdapter, failBatch?: number) {
  const sizes: number[] = [];
  const wrapped: DbAdapter = {
    kind: db.kind,
    ensureInitialized: () => db.ensureInitialized(),
    queryAll: (sql, params) => db.queryAll(sql, params),
    queryFirst: (sql, params) => db.queryFirst(sql, params),
    execute: (sql, params) => db.execute(sql, params),
    batch: async (statements) => {
      sizes.push(statements.length);
      if (failBatch === sizes.length) throw new Error('D1_ERROR: D1 DB is overloaded.');
      return db.batch(statements);
    },
  };
  return { db: wrapped, sizes };
}

async function totals(db: DbAdapter): Promise<{ games: number; folded: number; at: number }> {
  const g = await db.queryFirst<{ n: number }>('SELECT SUM(games) n FROM comp_day_stats');
  const f = await db.queryFirst<{ n: number }>('SELECT COUNT(*) n FROM comp_day_folded');
  const w = await db.queryFirst<{ body_json: string }>('SELECT body_json FROM api_snapshots WHERE key = ?', [WM]);
  return { games: Number(g?.n) || 0, folded: Number(f?.n) || 0, at: w ? JSON.parse(w.body_json).at : 0 };
}

test('a fold is written in transactions of at most MAX_ATOMIC_BATCH statements, each with its ledger and watermark', async () => {
  const base = await store(60);
  const { db, sizes } = spy(base);
  assert.equal(await foldNewMatchesIntoDayStats(db), 60);
  assert.ok(sizes.length > 1, 'split into several groups');
  assert.ok(sizes.every((n) => n <= MAX_ATOMIC_BATCH), sizes.join(','));
  assert.deepEqual(await totals(base), { games: 480, folded: 60, at: 1_059 });
});

test('a failure part way never double counts: the next fold resumes after the last committed group', async () => {
  const base = await store(60);
  const first = spy(base, 3);
  await assert.rejects(foldNewMatchesIntoDayStats(first.db), /overloaded/);
  const mid = await totals(base);
  // Two groups committed: their games, ledger rows and watermark all landed together
  assert.equal(mid.games, mid.folded * 8);
  assert.ok(mid.folded > 0 && mid.folded < 60);
  assert.equal(await foldNewMatchesIntoDayStats(base), 60 - mid.folded);
  assert.deepEqual(await totals(base), { games: 480, folded: 60, at: 1_059 });
});

test('a failed watermark read stops the fold instead of restarting it from 0', async () => {
  const base = await store(5);
  await foldNewMatchesIntoDayStats(base);
  const before = await totals(base);
  const readFails: DbAdapter = {
    ...spy(base).db,
    queryFirst: async () => {
      throw new Error('D1_ERROR: D1 DB is overloaded.');
    },
  };
  await assert.rejects(foldNewMatchesIntoDayStats(readFails), /overloaded/);
  assert.deepEqual(await totals(base), before);
});

test('the watermark never moves back, even for a tick that read an older one', async () => {
  const base = await store(5);
  await foldNewMatchesIntoDayStats(base);
  // Another tick already moved it further
  await base.execute('UPDATE api_snapshots SET body_json = ? WHERE key = ?', [JSON.stringify({ at: 5_000, caughtUp: true }), WM]);
  // This tick read the watermark before that write (as 0): it refolds nothing new (ledger) and must not write 1_004
  const staleRead: DbAdapter = {
    ...spy(base).db,
    queryFirst: async (sql, params) =>
      params?.[0] === WM ? ({ body_json: JSON.stringify({ at: 0 }), updated_at: 0 } as never) : base.queryFirst(sql, params),
  };
  assert.equal(await foldNewMatchesIntoDayStats(staleRead), 0);
  const t = await totals(base);
  assert.equal(t.at, 5_000);
  assert.equal(t.games, 40);
});

test('a failed comp_day_stats read throws instead of looking like "nothing folded"', async () => {
  const base = await store(2);
  const readFails: DbAdapter = {
    ...spy(base).db,
    queryAll: async (sql, params) => {
      if (/FROM comp_day_stats/.test(sql)) throw new Error('D1_ERROR: D1 DB is overloaded.');
      return base.queryAll(sql, params);
    },
  };
  await assert.rejects(readWeightedCompStats(readFails, 'VN2', 19, 1, NOW), /overloaded/);
});

test('sibling clusters of one shown comp are summed before rates are divided (P2-6)', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  const day = Math.floor(NOW / DAY);
  const row = (cluster: string, hist: number[]) => ({
    sql: `INSERT INTO comp_day_stats (region, set_number, day, patch, rank_level, cluster_id, games, p1, p2, p3, p4, p5, p6, p7, p8)
          VALUES ('VN2', 19, ?, '19.1', 8, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [day, cluster, hist.reduce((a, b) => a + b, 0), ...hist],
  });
  // Big cluster: 100 games, avg 4.52; its sibling: 50 games, all 8th
  await db.batch([row('live-qiyana', [12, 13, 12, 13, 12, 13, 12, 13]), row('live-kda-qiyana', [0, 0, 0, 0, 0, 0, 0, 50])]);
  const alone = await readWeightedCompStats(db, 'VN2', 19, 1, NOW);
  assert.equal(alone.get('live-qiyana')?.games, 100);
  const merged = await readWeightedCompStats(db, 'VN2', 19, 1, NOW, (id) => (id === 'live-kda-qiyana' ? 'live-qiyana' : undefined));
  const q = merged.get('live-qiyana')!;
  assert.equal(q.games, 150);
  // (452 + 50 × 8) / 150 placements
  assert.equal(q.avgPlace, 5.68);
  assert.equal(q.top4Rate, 33.3);
  assert.equal(merged.has('live-kda-qiyana'), false);
});

test('games before a balance mid-patch count BALANCE_DECAY; the mid-patch day itself counts as after', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  const today = Math.floor(NOW / DAY);
  const row = (day: number, cluster: string, hist: number[]) => ({
    sql: `INSERT INTO comp_day_stats (region, set_number, day, patch, rank_level, cluster_id, games, p1, p2, p3, p4, p5, p6, p7, p8)
          VALUES ('VN2', 19, ?, '19.1', 8, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [day, cluster, hist.reduce((a, b) => a + b, 0), ...hist],
  });
  // Same patch label all along (Riot's set-19 payload): 100 games at 8th two days ago, 100 at 1st today
  await db.batch([row(today - 2, 'c', [0, 0, 0, 0, 0, 0, 0, 100]), row(today, 'c', [100, 0, 0, 0, 0, 0, 0, 0])]);
  const plain = (await readWeightedCompStats(db, 'VN2', 19, 1, NOW)).get('c')!;
  const balanced = (await readWeightedCompStats(db, 'VN2', 19, 1, NOW, undefined, [today - 1])).get('c')!;
  assert.ok(balanced.avgPlace < plain.avgPlace, `${balanced.avgPlace} < ${plain.avgPlace}`);
  // A mid-patch on the older row's own day does not push it down
  const sameDay = (await readWeightedCompStats(db, 'VN2', 19, 1, NOW, undefined, [today - 2])).get('c')!;
  assert.equal(sameDay.avgPlace, plain.avgPlace);
  assert.equal(balanced.games, 200);
  assert.ok(BALANCE_DECAY > 0 && BALANCE_DECAY < 1);
});

test('balance mid-patch days come from balance mid-patch articles only, by the date they cover', () => {
  const days = balanceMidpatchDays([
    { midpatch: { of: 'p', heading: 'DECEMBER 8TH', balance: true }, coversDate: '2026-12-08', publishedAt: '2026-12-09' },
    { midpatch: { of: 'p', heading: 'DECEMBER 7TH', balance: false }, coversDate: '2026-12-07', publishedAt: '2026-12-07' },
    { midpatch: { of: 'p', heading: 'DECEMBER 2ND', balance: true }, publishedAt: '2026-12-02' },
    { publishedAt: '2026-12-01' },
    { midpatch: { of: 'p', heading: 'X', balance: true }, coversDate: 'soon', publishedAt: 'bad' },
  ]);
  assert.deepEqual(days, [Date.UTC(2026, 11, 2) / DAY, Date.UTC(2026, 11, 8) / DAY]);
});

test('only the last MAX_AGE_DAYS count, newest weighing most (a day row by its midpoint)', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  const evening = Date.UTC(2026, 11, 10, 18);
  const today = Math.floor(evening / DAY);
  const row = (day: number, hist: number[]) => ({
    sql: `INSERT INTO comp_day_stats (region, set_number, day, patch, rank_level, cluster_id, games, p1, p2, p3, p4, p5, p6, p7, p8)
          VALUES ('VN2', 19, ?, '19.1', 8, 'c', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [day, hist.reduce((a, b) => a + b, 0), ...hist],
  });
  // 3 days back at 18:00 UTC: that day's midpoint is 3.25 days old → out; today's 1st places outweigh yesterday's 8th
  await db.batch([row(today - 3, [0, 0, 0, 0, 0, 0, 0, 500]), row(today - 1, [0, 0, 0, 0, 0, 0, 0, 100]), row(today, [100, 0, 0, 0, 0, 0, 0, 0])]);
  const c = (await readWeightedCompStats(db, 'VN2', 19, 1, evening)).get('c')!;
  assert.equal(c.games, 200);
  assert.ok(c.avgPlace < 4.5, `today counts more than yesterday: ${c.avgPlace}`);
});
