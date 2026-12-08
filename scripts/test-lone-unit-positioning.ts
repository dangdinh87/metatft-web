import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areAdjacent, hexNeighbors, keepLoneUnitsApart, loneUnitTouchesAlly } from '../src/lib/lone-unit-positioning';

const A = 'DA_Amumu19';
const u = (champId: string, row: number, col: number) => ({ champId, row, col });

test('neighbours follow the board: odd rows sit half a hex to the right', () => {
  assert.deepEqual(
    hexNeighbors(0, 3).map((h) => `${h.row}:${h.col}`).sort(),
    ['0:2', '0:4', '1:2', '1:3']
  );
  assert.deepEqual(
    hexNeighbors(1, 3).map((h) => `${h.row}:${h.col}`).sort(),
    ['0:3', '0:4', '1:2', '1:4', '2:3', '2:4']
  );
  assert.ok(areAdjacent(u('x', 2, 3), u('y', 1, 2)));
  assert.ok(!areAdjacent(u('x', 0, 3), u('y', 1, 4)));
});

test('the screenshot board: a filler next to Amumu on the middle front hex', () => {
  const board = [u(A, 0, 3), u('Qiyana', 0, 2), u('Kennen', 2, 1), u('Yone', 2, 3), u('Senna', 3, 6)];
  assert.ok(loneUnitTouchesAlly(board));
  const out = keepLoneUnitsApart(board);
  assert.ok(!loneUnitTouchesAlly(out));
  const amumu = out.find((x) => x.champId === A)!;
  assert.equal(amumu.row, 0, 'stays on the front row');
  assert.equal(amumu.col, 4, 'one hex over, not across the board');
  // nobody else moved
  for (const x of out.filter((x) => x.champId !== A)) assert.deepEqual(x, board.find((b) => b.champId === x.champId));
});

test('a full front row: the allies step away, Amumu keeps his hex', () => {
  const board = [
    u('TF', 0, 0), u('Galio', 0, 1), u('Jax', 0, 2), u('KSante', 0, 3), u(A, 0, 4), u('Swain', 0, 5), u('Rell', 0, 6),
    u('Mel', 3, 0), u('Bard', 3, 6),
  ];
  const out = keepLoneUnitsApart(board);
  assert.ok(!loneUnitTouchesAlly(out));
  assert.deepEqual(out.find((x) => x.champId === A), board[4]);
  const hexes = new Set(out.map((x) => `${x.row}:${x.col}`));
  assert.equal(hexes.size, out.length, 'no two units on one hex');
});

test('a board without a lone unit, or already apart, is returned untouched', () => {
  const plain = [u('Jax', 0, 3), u('Swain', 0, 4)];
  assert.deepEqual(keepLoneUnitsApart(plain), plain);
  const apart = [u(A, 0, 6), u('Yone', 0, 1), u('Senna', 3, 0)];
  const out = keepLoneUnitsApart(apart);
  out.forEach((x, i) => assert.equal(x, apart[i]));
});

test('extra fields (stars, items) ride along', () => {
  const board = [{ ...u(A, 0, 3), stars: 3, items: ['a'] }, { ...u('Garen', 0, 4), stars: 2, items: [] }];
  const amumu = keepLoneUnitsApart(board).find((x) => x.champId === A)!;
  assert.equal(amumu.stars, 3);
  assert.deepEqual(amumu.items, ['a']);
});
