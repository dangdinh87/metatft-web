/**
 * player_games keeps only tracked players: the ladder the crawler follows (crawl_players) and players someone
 * looked up (players_cache). Owner 15/12/2026: "sửa player_games đi cho đỡ ghi". Real SQLite (node:sqlite).
 * Run: npm run test:tracked-player-games
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NodeSqliteAdapter } from '../src/lib/db/nodeSqlite';
import { upsertMatchBundle, type DbAdapter } from '../src/lib/db/adapter';
import { trackedPlayerGames } from '../src/lib/db/tracked-player-games';
import type { MatchRow, ParticipantRow } from '../src/lib/db/schema';

const NOW = Date.UTC(2026, 11, 15, 6);
const match: MatchRow = {
  match_id: 'VN2_900', region: 'VN2', game_datetime: NOW, game_length: 1800, game_version: '16.24', patch: '19.1',
  queue_id: 1100, tft_set_number: 19, raw_json: '', ingested_at: NOW,
};
const players: ParticipantRow[] = Array.from({ length: 8 }, (_, i) => ({
  match_id: 'VN2_900', puuid: `p${i}`, riot_id: i === 7 ? null : `Player${i}#VN2`, region: 'VN2', placement: i + 1,
  level: 8, gold_left: 0, damage_dealt: 0, cluster_id: 'cA', augments_json: '[]', traits_json: '[]',
  units_json: JSON.stringify([{ champId: 'TFT19_Ahri', stars: 2, cost: 4, items: [], row: 0, col: 0 }]),
}));

const count = async (db: NodeSqliteAdapter, sql: string) => Number((await db.queryFirst<{ n: number }>(sql))?.n ?? 0);

test('a match stores player_games rows for the ladder and looked-up players only, every board still in match_boards', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  await db.execute(`INSERT INTO crawl_players (region, puuid, tier, lp, updated_at) VALUES ('VN2', 'p2', 'MASTER', 100, 0)`);
  // same puuid on another server is not this server's ladder
  await db.execute(`INSERT INTO crawl_players (region, puuid, tier, lp, updated_at) VALUES ('KR', 'p3', 'MASTER', 100, 0)`);
  await db.execute(`INSERT INTO players_cache (region, riot_id_lower, puuid, profile_json, updated_at) VALUES ('VN2', 'player5#vn2', 'p5', '{}', 0)`);
  await upsertMatchBundle(db, match, players, 6);

  const rows = await db.queryAll<{ riot_id: string }>('SELECT riot_id FROM player_games ORDER BY riot_id');
  assert.deepEqual(rows.map((r) => r.riot_id), ['Player2#VN2', 'Player5#VN2']);
  const boards = await db.queryFirst<{ boards_json: string }>('SELECT boards_json FROM match_boards WHERE match_id = ?', ['VN2_900']);
  assert.ok(boards?.boards_json);
  assert.equal(await count(db, 'SELECT COUNT(*) n FROM matches'), 1);
  assert.equal(await count(db, 'SELECT COUNT(*) n FROM match_rank'), 1);
});

test('nobody tracked: no player_games row; a failed lookup stores every named player (fail open)', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  await upsertMatchBundle(db, match, players, 6);
  assert.equal(await count(db, 'SELECT COUNT(*) n FROM player_games'), 0);

  const broken = { queryAll: async () => { throw new Error('D1 overloaded'); } } as unknown as DbAdapter;
  assert.equal((await trackedPlayerGames(broken, 'VN2', players)).length, 7);
});
