/** What the ladder's players play (src/lib/players/ladder-comps.ts). Run: npm run test:ladder-comps */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import type { DbAdapter } from '../src/lib/db/adapter';
import { INIT_SQL_STATEMENTS } from '../src/lib/db/schema';
import { RETENTION_DAYS } from '../src/lib/stats/data-pipeline-tick';
import { foldLadderGames, labelLadderBoard, LADDER_COMPS_DAYS, loadLadderComps, type LadderGameRow } from '../src/lib/players/ladder-comps';

const UNITS = '["DA_Ahri19","DA_Jax19","DA_Sona19","DA_Galio19"]';
const g = (riot_id_lower: string, placement: number, cluster_id: string | null, units_json = UNITS): LadderGameRow => ({
  riot_id_lower,
  placement,
  cluster_id,
  units_json,
});
const DAY = 24 * 60 * 60 * 1000;
const ENCORE = 's19-encore19-heartsteel19-ezreal19';
/** x and x2 are one row of the tier list */
const NAMES = {
  x: { id: ENCORE, name: 'Encore Ahri' },
  x2: { id: ENCORE, name: 'Encore Ahri' },
  y: { id: 'y', name: 'Vệ Sĩ Jax' },
  z: { id: 'z', name: 'Jazz Sona' },
};
/** Ahri is no Encore: the ladder says "Ahri" */
const AHRI = { name: 'Ahri', champId: 'DA_Ahri19', page: ENCORE };

test('a player: most played comps first, a tie goes to the better placed one', () => {
  const { byPlayer } = foldLadderGames([g('a#1', 1, 'x'), g('a#1', 3, 'x2'), g('a#1', 2, 'z'), g('a#1', 6, 'y'), g('a#1', 8, 'w')], NAMES);
  assert.deepEqual(byPlayer['a#1'].comps, [
    { ...AHRI, games: 2, avgPlace: 2 },
    { name: 'Sona', champId: 'DA_Sona19', games: 1, avgPlace: 2 },
    { name: 'Vệ Sĩ Jax', champId: 'DA_Jax19', games: 1, avgPlace: 6 },
  ]);
  assert.deepEqual([byPlayer['a#1'].games, byPlayer['a#1'].avgPlace], [5, 4]);
});

test('the ladder: players are counted once per comp, the share is of every stored game', () => {
  const out = foldLadderGames([g('a#1', 1, 'x'), g('a#1', 1, 'x'), g('b#1', 4, 'x'), g('b#1', 7, null)], NAMES);
  assert.equal(out.players, 2);
  assert.deepEqual(out.top, [{ ...AHRI, games: 3, avgPlace: 2, players: 2, share: 75 }]);
});

test('boards without a comp count as games, never as a comp', () => {
  const out = foldLadderGames([g('a#1', 1, 'live-flex'), g('a#1', 5, null), g('a#1', 3, 'live-garen19_uniquetrait-ahri')], NAMES);
  assert.deepEqual(out.top, []);
  assert.deepEqual(out.byPlayer['a#1'], { games: 3, avgPlace: 3, comps: [] });
  assert.deepEqual(foldLadderGames([]), { days: LADDER_COMPS_DAYS, players: 0, byPlayer: {}, top: [] });
});

test('a board is never listed under a champion it does not field', () => {
  const units = (...ids: string[]) => ids.map((id) => `DA_${id}19`);
  assert.deepEqual(labelLadderBoard('x', units('Ahri', 'Galio'), NAMES), AHRI);
  assert.equal(labelLadderBoard('x', units('Galio', 'Leona'), NAMES), null);
  // Not on the tier list, or its champion is missing: the comp's own words, only those the board has
  assert.equal(labelLadderBoard(ENCORE, units('Ahri', 'Galio'), {}), null);
  assert.deepEqual(labelLadderBoard(ENCORE, units('Ezreal', 'Galio'), { [ENCORE]: NAMES.x }), { name: 'Encore Ezreal', champId: 'DA_Ezreal19' });
  assert.deepEqual(labelLadderBoard('live-kda-evelynn', units('Evelynn'), {}), { name: 'K/DA Evelynn', champId: 'DA_Evelynn19' });
  assert.equal(labelLadderBoard('live-kda-evelynn', units('Sona'), {}), null);
  assert.equal(labelLadderBoard('live-hero-annie--ionicspark', units('Annie'), {})?.name, 'Annie');
  assert.equal(labelLadderBoard('live-nothing-nobody', units('Annie'), {}), null);
  // An id that says nothing by itself, but the tier list shows the comp
  const aurora = { 'live-alistar19_uniquetrait-alistar': { id: 'live-alistar19_uniquetrait-alistar', name: 'Đồng Quê Aurora' } };
  assert.deepEqual(labelLadderBoard('live-alistar19_uniquetrait-alistar', units('Aurora'), aurora), { name: 'Aurora', champId: 'DA_Aurora19' });
});

test('never promises more days than are stored', () => assert.ok(LADDER_COMPS_DAYS <= RETENTION_DAYS));

test('the read: these players, this server, the last days, on the primary key', async () => {
  const sql = new DatabaseSync(':memory:');
  for (const s of INIT_SQL_STATEMENTS) if (/player_games/.test(s) && /CREATE TABLE/.test(s)) sql.exec(s);
  const now = Date.now();
  const put = sql.prepare(
    "INSERT INTO player_games (region, riot_id_lower, game_datetime, match_id, puuid, riot_id, placement, cluster_id, units_json) VALUES (?, ?, ?, ?, 'p', ?, ?, 'x', ?)"
  );
  const rows: Array<[string, string, number, number]> = [
    ['VN2', 'mèo#1', now - DAY, 1],
    ['VN2', 'mèo#1', now - 9 * DAY, 8],
    ['KR', 'mèo#1', now - DAY, 8],
    ['VN2', 'khác#1', now - DAY, 8],
  ];
  rows.forEach(([region, id, at, place], i) => put.run(region, id, at, `m${i}`, id, place, UNITS));
  let seen = '';
  const db = {
    queryAll: async (q: string, params: Array<string | number>) => {
      seen = (sql.prepare(`EXPLAIN QUERY PLAN ${q}`).all(...params) as Array<{ detail: string }>).map((r) => r.detail).join('; ');
      return sql.prepare(q).all(...params);
    },
  } as unknown as DbAdapter;
  const out = await loadLadderComps(db, 'VN2', ['Mèo#1', 'mèo#1', 'Kỳ Thủ 3'], now, NAMES);
  assert.deepEqual(out.byPlayer, { 'mèo#1': { games: 1, avgPlace: 1, comps: [{ ...AHRI, games: 1, avgPlace: 1 }] } });
  assert.match(seen, /SEARCH .*PRIMARY KEY \(region=\? AND riot_id_lower=\? AND game_datetime>\?\)/);
  assert.equal((await loadLadderComps(db, 'VN2', [], now)).players, 0);
});
