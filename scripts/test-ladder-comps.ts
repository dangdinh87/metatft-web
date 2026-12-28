/** What the ladder's players play (src/lib/players/ladder-comps.ts). Run: npm run test:ladder-comps */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import type { DbAdapter } from '../src/lib/db/adapter';
import { INIT_SQL_STATEMENTS } from '../src/lib/db/schema';
import { RETENTION_DAYS } from '../src/lib/stats/data-pipeline-tick';
import { foldLadderGames, LADDER_COMPS_DAYS, loadLadderComps, type LadderGameRow } from '../src/lib/players/ladder-comps';

const g = (riot_id_lower: string, placement: number, cluster_id: string | null): LadderGameRow => ({ riot_id_lower, placement, cluster_id });
const DAY = 24 * 60 * 60 * 1000;
import { compFace } from '../src/components/players/comp-face';
import { META_COMPS } from '../src/data/metaComps';

test('a player: most played comps first, a tie goes to the better placed one', () => {
  const { byPlayer } = foldLadderGames([g('a#1', 1, 'x'), g('a#1', 3, 'x'), g('a#1', 2, 'z'), g('a#1', 6, 'y'), g('a#1', 8, 'w')]);
  assert.deepEqual(byPlayer['a#1'].comps, [
    { id: 'x', games: 2, avgPlace: 2 },
    { id: 'z', games: 1, avgPlace: 2 },
    { id: 'y', games: 1, avgPlace: 6 },
  ]);
  assert.deepEqual([byPlayer['a#1'].games, byPlayer['a#1'].avgPlace], [5, 4]);
});

test('the ladder: players are counted once per comp, the share is of every stored game', () => {
  const out = foldLadderGames([g('a#1', 1, 'x'), g('a#1', 1, 'x'), g('b#1', 4, 'x'), g('b#1', 7, null)]);
  assert.equal(out.players, 2);
  assert.deepEqual(out.top, [{ id: 'x', games: 3, avgPlace: 2, players: 2, share: 75 }]);
});

test('boards without a comp count as games, never as a comp', () => {
  const out = foldLadderGames([g('a#1', 1, 'live-flex'), g('a#1', 5, null), g('a#1', 3, 'live-alistar19_uniquetrait-alistar')]);
  assert.deepEqual(out.top, []);
  assert.deepEqual(out.byPlayer['a#1'], { games: 3, avgPlace: 3, comps: [] });
  assert.deepEqual(foldLadderGames([]), { days: LADDER_COMPS_DAYS, players: 0, byPlayer: {}, top: [] });
});

test('never promises more days than are stored', () => assert.ok(LADDER_COMPS_DAYS <= RETENTION_DAYS));

test('the read: these players, this server, the last days, on the primary key', async () => {
  const sql = new DatabaseSync(':memory:');
  for (const s of INIT_SQL_STATEMENTS) if (/player_games/.test(s) && /CREATE TABLE/.test(s)) sql.exec(s);
  const now = Date.now();
  const put = sql.prepare(
    "INSERT INTO player_games (region, riot_id_lower, game_datetime, match_id, puuid, riot_id, placement, cluster_id) VALUES (?, ?, ?, ?, 'p', ?, ?, 'x')"
  );
  const rows: Array<[string, string, number, number]> = [
    ['VN2', 'mèo#1', now - DAY, 1],
    ['VN2', 'mèo#1', now - 9 * DAY, 8],
    ['KR', 'mèo#1', now - DAY, 8],
    ['VN2', 'khác#1', now - DAY, 8],
  ];
  rows.forEach(([region, id, at, place], i) => put.run(region, id, at, `m${i}`, id, place));
  let seen = '';
  const db = {
    queryAll: async (q: string, params: Array<string | number>) => {
      seen = (sql.prepare(`EXPLAIN QUERY PLAN ${q}`).all(...params) as Array<{ detail: string }>).map((r) => r.detail).join('; ');
      return sql.prepare(q).all(...params);
    },
  } as unknown as DbAdapter;
  const out = await loadLadderComps(db, 'VN2', ['Mèo#1', 'mèo#1', 'Kỳ Thủ 3'], now);
  assert.deepEqual(out.byPlayer, { 'mèo#1': { games: 1, avgPlace: 1, comps: [{ id: 'x', games: 1, avgPlace: 1 }] } });
  assert.match(seen, /SEARCH .*PRIMARY KEY \(region=\? AND riot_id_lower=\? AND game_datetime>\?\)/);
  assert.equal((await loadLadderComps(db, 'VN2', [], now)).players, 0);
});

test('a stored comp id gets a name and a picture: seeded, found in games, hero augment; unknown gets none', () => {
  const vi = (x: { nameVi?: string; name?: string } | undefined) => x?.nameVi || x?.name || '';
  const loc = vi as unknown as Parameters<typeof compFace>[1];
  const unnamed = META_COMPS.filter((c) => !compFace(c.id, loc)?.name);
  assert.deepEqual(unnamed.map((c) => c.id), []);
  assert.equal(META_COMPS.every((c) => compFace(c.id, loc)!.hasPage), true);
  const live = compFace('live-kda-evelynn', loc);
  assert.equal(live?.hasPage, false);
  assert.match(live!.name, /Evelynn$/);
  assert.equal(compFace('live-hero-annie--ionicspark', loc)?.name, 'Annie');
  assert.equal(compFace('live-nothing-nobody', loc), null);
});
