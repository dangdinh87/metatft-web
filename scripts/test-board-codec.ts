import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeBoards, decodePlayerUnits, encodeBoards, encodePlayerUnits, type BoardInput } from '../src/lib/db/board-codec';

const units = [
  { champId: 'DA_Neeko19', rawId: 'DA_Neeko19', stars: 3, cost: 1, items: ['TFT_Item_SpearOfShojin'], isSummon: false, row: 3, col: 0 },
  { champId: 'DA_SeraphineIndie19', rawId: 'DA_Seraphine19_Indie', stars: 2, cost: 2, items: [], isSummon: false, row: 3, col: 6 },
  { champId: 'DA_Lux19', stars: 2, cost: 4, items: [], luxElement: 'Fire', row: 0, col: 1 },
  { champId: 'DA_Tibbers19', rawId: 'DA_Tibbers19', stars: 1, cost: 0, items: [], isSummon: true, row: 1, col: 1 },
];
const traits = [
  { apiName: 'DA_KDA19', name: 'K/DA', numUnits: 6, style: 2, tierCurrent: 2 },
  { apiName: 'DA_Bodyguard19', name: 'Vệ Sĩ', numUnits: 1, style: 0, tierCurrent: 0 },
];
const board = (over: Partial<BoardInput> = {}): BoardInput => ({
  puuid: 'p1',
  riot_id: 'Otter#EUW',
  placement: 2,
  level: 8,
  gold_left: 12,
  damage_dealt: 0,
  cluster_id: 's19-kda19-neeko19',
  augments_json: '[]',
  traits_json: JSON.stringify(traits),
  units_json: JSON.stringify(units),
  ...over,
});

test('v2 round trip keeps every value of every board', () => {
  const boards = [board(), board({ puuid: 'p2', riot_id: null, cluster_id: null, level: null, units_json: null, traits_json: null })];
  const stored = encodeBoards(boards);
  assert.ok(stored.startsWith('j2:'));
  const back = decodeBoards(stored);
  assert.equal(back.length, 2);
  assert.deepEqual(back[0].units, units);
  assert.deepEqual(back[0].traits, traits);
  assert.deepEqual(back[0].augments, []);
  assert.equal(back[0].riot_id, 'Otter#EUW');
  assert.equal(back[0].placement, 2);
  assert.equal(back[1].riot_id, null);
  assert.equal(back[1].cluster_id, null);
  assert.equal(back[1].level, null);
  assert.deepEqual(back[1].units, []);
});

test('first-format rows decode to the same boards as v2', () => {
  const boards = [board(), board({ puuid: 'p2', placement: 7 })];
  assert.deepEqual(decodeBoards(JSON.stringify(boards)), decodeBoards(encodeBoards(boards)));
});

test('v2 is far smaller than the first format', () => {
  const boards = Array.from({ length: 8 }, (_, i) => board({ puuid: `puuid-${i}`, placement: i + 1 }));
  assert.ok(encodeBoards(boards).length * 2 < JSON.stringify(boards).length);
});

test('unreadable values decode to no boards', () => {
  assert.deepEqual(decodeBoards('j2:{oops'), []);
  assert.deepEqual(decodeBoards('not json'), []);
});

test('player units keep champion ids only and read both formats', () => {
  const stored = encodePlayerUnits(JSON.stringify(units));
  assert.equal(stored, JSON.stringify(['DA_Neeko19', 'DA_SeraphineIndie19', 'DA_Lux19']));
  assert.deepEqual(decodePlayerUnits(stored), ['DA_Neeko19', 'DA_SeraphineIndie19', 'DA_Lux19']);
  assert.deepEqual(decodePlayerUnits(JSON.stringify(units)), ['DA_Neeko19', 'DA_SeraphineIndie19', 'DA_Lux19']);
  assert.equal(encodePlayerUnits(null), null);
  assert.deepEqual(decodePlayerUnits(null), []);
  assert.deepEqual(decodePlayerUnits('{bad'), []);
});
