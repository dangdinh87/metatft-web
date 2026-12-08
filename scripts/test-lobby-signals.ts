import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeLobbySignals, type LobbyBoard } from '../src/lib/clustering/lobby-signals';

/** One lobby: [compId, placement] for each board (null comp = a board in no listed comp) */
const lobby = (id: string, boards: Array<[string | null, number]>): LobbyBoard[] =>
  boards.map(([compId, placement]) => ({ matchId: id, compId, placement }));

test('matchup: A places worse with B in the lobby than B explains', () => {
  const boards: LobbyBoard[] = [];
  // 60 lobbies with A and B: B wins, A 7th (B pushes every other board down by 0.5: others avg 5.0)
  for (let i = 0; i < 60; i++) boards.push(...lobby(`ab${i}`, [['B', 1], ['A', 7], [null, 2], [null, 3], [null, 4], [null, 5], [null, 6], [null, 8]]));
  // 60 lobbies with A and no B: A 3rd
  for (let i = 0; i < 60; i++) boards.push(...lobby(`a${i}`, [['A', 3], [null, 1], [null, 2], [null, 4], [null, 5], [null, 6], [null, 7], [null, 8]]));
  const a = computeLobbySignals(boards, 20).get('A')!;
  // avg A = 5; with B 7; B shift +0.5 → matchup +1.5
  assert.deepEqual(a.hardMatchups.map((m) => [m.compId, m.games, m.avgPlace, m.delta]), [['B', 60, 7, 1.5]]);
  assert.deepEqual(a.easyMatchups, []);
  // B: with A in every lobby, places 1 = its average → no matchup with A beyond A's own pull
  assert.equal(computeLobbySignals(boards, 20).get('B')!.hardMatchups.length, 0);
});

test('contest: rate and avg place contested vs alone; thin samples give nothing', () => {
  const boards: LobbyBoard[] = [];
  for (let i = 0; i < 20; i++) boards.push(...lobby(`c${i}`, [['A', 5], ['A', 7], [null, 1], [null, 2], [null, 3], [null, 4], [null, 6], [null, 8]]));
  for (let i = 0; i < 60; i++) boards.push(...lobby(`s${i}`, [['A', 3], [null, 1], [null, 2], [null, 4], [null, 5], [null, 6], [null, 7], [null, 8]]));
  const a = computeLobbySignals(boards, 20).get('A')!;
  // 40 contested boards of 100
  assert.deepEqual(a.contest, { rate: 40, avgContested: 6, avgAlone: 3, contestedGames: 40 });
  assert.equal(computeLobbySignals(boards.slice(0, 8 * 5), 5).get('A')!.contest, undefined, 'no alone boards → no contest numbers');
  assert.equal(computeLobbySignals(boards, 1000).get('A'), undefined);
});

test('matchup: an effect inside the chance spread of its sample is not listed', () => {
  const boards: LobbyBoard[] = [];
  // 30 lobbies with B where A is ~0.57 places worse than B explains: under 2 × 2.29 / √30 ≈ 0.84 → noise
  for (let i = 0; i < 30; i++) boards.push(...lobby(`ab${i}`, [['B', 5], ['A', 4], [null, 1], [null, 2], [null, 3], [null, 6], [null, 7], [null, 8]]));
  for (let i = 0; i < 30; i++) boards.push(...lobby(`a${i}`, [['A', 3], [null, 1], [null, 2], [null, 4], [null, 5], [null, 6], [null, 7], [null, 8]]));
  assert.deepEqual(computeLobbySignals(boards, 20).get('A')!.hardMatchups, []);
});
