/**
 * GLOBAL top-bracket board scan (10/12/2026): the id query walked every stored match newest-first and
 * probed match_boards + match_rank for each. For Grandmaster+/Challenger GLOBAL fewer matches qualify
 * than the 2,000 asked for, so it read the whole store (~355k rows, ~19.5 s), tripped D1's
 * "overloaded … 10 second window" and took the crawl and retention of that cron tick down with it.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  boardIdQuery,
  iterateRegionBoardPages,
  rankFirstIsCheaper,
  RANKED_TFT_QUEUE_ID,
  type MatchScope,
} from '../src/lib/db/adapter';
import { NodeSqliteAdapter } from '../src/lib/db/nodeSqlite';

// Production D1 on 10/12/2026: 132,708 tagged matches, 2,000 matches asked per rebuild
const STORED = 132_708;
const LIMIT = 2_000;

test('top brackets of the pooled store are read rank-first', () => {
  assert.equal(rankFirstIsCheaper(STORED, 58, LIMIT), true, 'Challenger');
  assert.equal(rankFirstIsCheaper(STORED, 1_071, LIMIT), true, 'Grandmaster+');
  assert.equal(rankFirstIsCheaper(STORED, 4_936, LIMIT), true, 'Master+');
  assert.equal(rankFirstIsCheaper(STORED, 0, LIMIT), true, 'nothing qualifies: never walk the whole store');
});

test('wide brackets keep the newest-first walk that stops after LIMIT matches', () => {
  assert.equal(rankFirstIsCheaper(STORED, STORED, LIMIT), false, 'all ranks');
  assert.equal(rankFirstIsCheaper(STORED, 85_130, LIMIT), false, 'Platinum+');
  assert.equal(rankFirstIsCheaper(STORED, 49_759, LIMIT), false, 'Emerald+');
});

type Row = { id: string; region: string; time: number; level: number; set: number; queue: number; boards: boolean };

function seed(dir: string): { db: NodeSqliteAdapter; rows: Row[] } {
  const db = new NodeSqliteAdapter(path.join(dir, 'scan.db'));
  const rows: Row[] = [];
  for (let i = 0; i < 400; i++) {
    rows.push({
      id: `M_${i}`,
      region: i % 3 === 0 ? 'KR' : 'VN2',
      time: 1_796_000_000_000 + i * 60_000,
      // Mostly low ranks, a thin top like production
      level: i % 50 === 0 ? 10 : i % 13 === 0 ? 9 : 1 + (i % 7),
      set: i % 41 === 0 ? 18 : 19,
      queue: i % 37 === 0 ? 1090 : RANKED_TFT_QUEUE_ID,
      boards: i % 29 !== 0,
    });
  }
  return { db, rows };
}

async function insert(db: NodeSqliteAdapter, rows: Row[]) {
  await db.ensureInitialized();
  const board = JSON.stringify([
    { puuid: 'p', riot_id: 'a#1', placement: 1, level: 8, gold_left: 0, damage_dealt: 0, cluster_id: 'c', augments_json: '[]', traits_json: '[]', units_json: '[]' },
  ]);
  for (const r of rows) {
    await db.execute(
      `INSERT INTO matches (match_id, region, game_datetime, game_length, game_version, patch, queue_id, tft_set_number, raw_json, ingested_at)
       VALUES (?, ?, ?, 0, '', '19.1', ?, ?, '', ?)`,
      [r.id, r.region, r.time, r.queue, r.set, r.time]
    );
    await db.execute('INSERT INTO match_rank (match_id, rank_level) VALUES (?, ?)', [r.id, r.level]);
    if (r.boards) await db.execute('INSERT INTO match_boards (match_id, boards_json) VALUES (?, ?)', [r.id, board]);
  }
}

/** What the id query must return, computed without SQL */
function expected(rows: Row[], region: string, scope: MatchScope, limitMatches: number): string[] {
  return rows
    .filter((r) => region === 'GLOBAL' || r.region === region)
    .filter((r) => r.boards && r.queue === RANKED_TFT_QUEUE_ID && r.level >= (scope.minRankLevel ?? 1))
    .filter((r) => scope.setNumber == null || r.set === scope.setNumber)
    .filter((r) => !scope.sinceMs || r.time >= scope.sinceMs)
    .sort((a, b) => b.time - a.time)
    .slice(0, limitMatches)
    .map((r) => r.id);
}

test('rank-first and newest-first id queries return the same matches in the same order', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'board-scan-'));
  try {
    const { db, rows } = seed(dir);
    await insert(db, rows);
    const sinceMs = rows[120].time;
    for (const minRankLevel of [1, 5, 9, 10]) {
      for (const limitMatches of [3, 25, 1000]) {
        const scope: MatchScope = { setNumber: 19, sinceMs, minRankLevel };
        const want = expected(rows, 'GLOBAL', scope, limitMatches);
        for (const rankFirst of [false, true]) {
          const q = boardIdQuery('GLOBAL', scope, limitMatches, rankFirst);
          const got = (await db.queryAll<{ match_id: string }>(q.sql, q.params)).map((r) => r.match_id);
          assert.deepEqual(got, want, `level ${minRankLevel}, limit ${limitMatches}, rankFirst ${rankFirst}`);
        }
      }
    }
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('rank-first query is driven by match_rank, the newest-first one by the time index', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'board-scan-'));
  try {
    const { db } = seed(dir);
    await db.ensureInitialized();
    const scope: MatchScope = { setNumber: 19, sinceMs: 1, minRankLevel: 9 };
    const plan = async (rankFirst: boolean) => {
      const q = boardIdQuery('GLOBAL', scope, 2000, rankFirst);
      const steps = await db.queryAll<{ detail: string }>(`EXPLAIN QUERY PLAN ${q.sql}`, q.params);
      return steps.map((s) => s.detail);
    };
    const rank = await plan(true);
    assert.match(rank[0], /^SCAN r\b/, rank.join(' | '));
    const time = await plan(false);
    assert.match(time[0], /^SEARCH m USING INDEX idx_matches_set_queue_time/, time.join(' | '));
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('GLOBAL top-bracket rebuild reads the same boards through the cheaper plan', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'board-scan-'));
  try {
    const { db, rows } = seed(dir);
    await insert(db, rows);
    const seen: string[] = [];
    const spy = {
      ...db,
      kind: db.kind,
      ensureInitialized: () => db.ensureInitialized(),
      queryFirst: <T,>(sql: string, params?: unknown[]) => {
        seen.push(sql);
        return db.queryFirst<T>(sql, params as never);
      },
      queryAll: <T,>(sql: string, params?: unknown[]) => {
        seen.push(sql);
        return db.queryAll<T>(sql, params as never);
      },
      execute: (sql: string, params?: unknown[]) => db.execute(sql, params as never),
      batch: (s: never) => db.batch(s),
    };
    const scope: MatchScope = { setNumber: 19, minRankLevel: 9 };
    const ids: string[] = [];
    for await (const page of iterateRegionBoardPages(spy, 'GLOBAL', 16_000, scope)) for (const b of page) ids.push(b.match_id);
    assert.deepEqual(ids, expected(rows, 'GLOBAL', scope, 2000));
    assert.ok(seen.some((s) => /FROM match_rank r CROSS JOIN matches m/.test(s)), 'took the rank-first plan');

    // A server's own scan keeps its region index: no store-wide count, no rank-first plan
    seen.length = 0;
    for await (const page of iterateRegionBoardPages(spy, 'VN2', 16_000, scope)) void page;
    assert.ok(!seen.some((s) => /CROSS JOIN|FROM match_rank r\b/.test(s)), seen.join('\n'));
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
