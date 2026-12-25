import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeLobbySignals, contestCost, type LobbyBoard } from '../src/lib/clustering/lobby-signals';

/** One lobby: [compId, placement] for each board (null comp = a board in no listed comp) */
const lobby = (id: string, boards: Array<[string | null, number]>): LobbyBoard[] =>
  boards.map(([compId, placement]) => ({ matchId: id, compId, placement }));

test('contest: rate and avg place contested vs alone; thin samples give nothing', () => {
  const boards: LobbyBoard[] = [];
  for (let i = 0; i < 20; i++) boards.push(...lobby(`c${i}`, [['A', 5], ['A', 7], [null, 1], [null, 2], [null, 3], [null, 4], [null, 6], [null, 8]]));
  for (let i = 0; i < 60; i++) boards.push(...lobby(`s${i}`, [['A', 3], [null, 1], [null, 2], [null, 4], [null, 5], [null, 6], [null, 7], [null, 8]]));
  const a = computeLobbySignals(boards, 20).get('A')!;
  // 40 contested boards of 100
  assert.deepEqual(a, { rate: 40, avgContested: 6, avgAlone: 3, contestedGames: 40 });
  assert.equal(computeLobbySignals(boards.slice(0, 8 * 5), 5).get('A'), undefined, 'no alone boards → no contest numbers');
  assert.equal(computeLobbySignals(boards, 1000).get('A'), undefined);
});

test('contested cost: stated only past twice its chance spread, on enough contested boards', () => {
  const c = (rate: number, avgContested: number, avgAlone: number, contestedGames: number) => ({ rate, avgContested, avgAlone, contestedGames });
  // VN2 25/12/2026: Vệ Sĩ Jax and Illbeats Draven lose about a place in both samples checked
  assert.equal(contestCost(c(16, 5.6, 4.09, 178)), 1.51);
  assert.equal(contestCost(c(19, 4.9, 4.03, 213)), 0.87);
  // Xayah Janna, 24 boards: too few to state; Encore Ahri: 0.25 on 522 boards sits inside the chance spread
  assert.equal(contestCost(c(7, 4.87, 4, 24)), null);
  assert.equal(contestCost(c(42, 4.65, 4.4, 522)), null);
  assert.equal(contestCost(c(33, 4.2, 4.3, 375)), null, 'no cost when it does not lose places');
  assert.equal(contestCost(undefined), null);
});
