/** Looked-up players kept in the browser (src/lib/players/recent-players.ts). Run: npm run test:recent-players */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { PlayerProfile } from '../src/types/tft';
import {
  addRecent,
  matchRecent,
  parseRecent,
  recentFromProfile,
  RECENT_PLAYERS_MAX,
  removeRecent,
  type RecentPlayer,
} from '../src/lib/players/recent-players';

const player = (riotId: string, at = 1, region: RecentPlayer['region'] = 'VN2'): RecentPlayer => ({ riotId, region, at });
const profile = (over: Partial<PlayerProfile>): PlayerProfile =>
  ({ riotId: 'Mèo Béo#VN1', region: 'VN2', tierName: 'Thách Đấu', tierKey: 'CHALLENGER', lp: 900, profileIconUrl: '/api/img/profile-icon/3150.jpg', source: 'live', ...over }) as PlayerProfile;

test('a loaded profile is remembered with its icon and standing', () => {
  assert.deepEqual(recentFromProfile(profile({}), 5), {
    riotId: 'Mèo Béo#VN1', region: 'VN2', iconId: 3150, tierKey: 'CHALLENGER', tierName: 'Thách Đấu', lp: 900, at: 5,
  });
  for (const tierKey of ['UNRANKED', 'Provisional', undefined]) {
    assert.deepEqual(recentFromProfile(profile({ tierKey, lp: 0, profileIconUrl: undefined }), 5), { riotId: 'Mèo Béo#VN1', region: 'VN2', at: 5 });
  }
});

test('sample profiles and names without a tag are not', () => {
  assert.equal(recentFromProfile(profile({ source: 'demo' })), null);
  assert.equal(recentFromProfile(profile({ riotId: 'Mèo Béo' })), null);
});

test('newest first, one line per player and server, capped', () => {
  let list = addRecent([player('A#1'), player('B#1')], player('b#1', 9));
  assert.deepEqual(list.map((p) => p.riotId), ['b#1', 'A#1']);
  list = addRecent(list, player('A#1', 10, 'KR'));
  assert.equal(list.length, 3, 'the same name on another server is another player');
  for (let i = 0; i < 20; i++) list = addRecent(list, player(`P${i}#1`, i));
  assert.equal(list.length, RECENT_PLAYERS_MAX);
  assert.equal(list[0].riotId, 'P19#1');
  assert.equal(removeRecent(list, player('p19#1')).length, RECENT_PLAYERS_MAX - 1);
});

test('typing narrows the list without accents; an empty box shows all', () => {
  const list = [player('Mèo Béo#VN1'), player('Đậu Phộng#2004')];
  assert.deepEqual(matchRecent(list, 'meo').map((p) => p.riotId), ['Mèo Béo#VN1']);
  assert.deepEqual(matchRecent(list, 'dau pho').map((p) => p.riotId), ['Đậu Phộng#2004']);
  assert.equal(matchRecent(list, ' ').length, 2);
  assert.equal(matchRecent(list, 'zzz').length, 0);
});

test('a broken stored value reads as no history', () => {
  for (const raw of [null, '', '{', '{}', '"x"', '[null, 1, {"riotId":"A"}]', '[{"riotId":"A#1","region":"XX","at":1}]']) assert.deepEqual(parseRecent(raw), []);
  const list = [player('A#1', 3), { ...player('B#1', 2), iconId: 7, tierKey: 'GOLD', tierName: 'Vàng II', lp: 20 }];
  assert.deepEqual(parseRecent(JSON.stringify(list)), list);
});
