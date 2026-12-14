/** Seeded comp playstyle corrected by its boards (src/lib/clustering/observed-playstyle.ts). Run: npm run test:observed-playstyle */
import test from 'node:test';
import assert from 'node:assert/strict';
import { observedPlaystyle } from '../src/lib/clustering/observed-playstyle';

const COST: Record<string, number> = { Qiyana: 2, Evelynn: 3, Gragas: 2, Aurora: 4, Graves: 4, Pyke: 5, Kayle: 1, Jinx: 5 };
const costOf = (id: string) => COST[id];
const u = (champId: string, stars: number, items: string[] = []) => ({ champId, stars, items });

test('Fast 9 seed whose boards are a reroll → Slow Roll named after the cheapest 3-star (Ngoại Đạo Qiyana 11/12)', () => {
  const seed = { id: 's19-renegade19-juggernaut19-graves19', playstyle: 'Fast 9' as const, difficulty: 'Khó' as const, tags: ['Ngoại Đạo', 'Dũng Sĩ', 'Fast 9'] };
  const units = [u('Qiyana', 3, ['a', 'b', 'c']), u('Aurora', 2, ['a', 'b']), u('Graves', 2, ['a', 'b', 'c']), u('Evelynn', 3, ['a', 'b']), u('Pyke', 1), u('Gragas', 3)];
  const out = observedPlaystyle(seed, ['reroll'], units, costOf);
  assert.equal(out.playstyle, 'Slow Roll 6');
  assert.deepEqual(out.tags, ['Ngoại Đạo', 'Dũng Sĩ', 'Slow Roll 6']);
  assert.equal(out.difficulty, 'Trung bình'); // carries include 4-costs (Aurora, Graves)
});

test('cheap reroll carries only → Dễ', () => {
  const seed = { id: 'x', playstyle: 'Fast 8' as const, difficulty: 'Trung bình' as const, tags: ['Fast 8'] };
  const out = observedPlaystyle(seed, ['reroll'], [u('Kayle', 3, ['a', 'b', 'c']), u('Gragas', 3, ['a'])], costOf);
  assert.equal(out.playstyle, 'Slow Roll 5');
  assert.equal(out.difficulty, 'Dễ');
});

test('Slow Roll seed whose boards end at level 9 without 3-star cheap units → Fast 9', () => {
  const seed = { id: 'y', playstyle: 'Slow Roll 7' as const, difficulty: 'Dễ' as const, tags: ['Slow Roll 7', 'Rock'] };
  const out = observedPlaystyle(seed, ['level9'], [u('Jinx', 2, ['a', 'b', 'c'])], costOf);
  assert.equal(out.playstyle, 'Fast 9');
  assert.equal(out.difficulty, 'Khó');
  assert.deepEqual(out.tags, ['Fast 9', 'Rock']);
});

test('shown 3-star cheap units count as reroll even without the reroll tag (Qiyana: 3★ on 85%, ends at 9)', () => {
  const seed = { id: 'q', playstyle: 'Fast 9' as const, difficulty: 'Khó' as const, tags: ['Fast 9'] };
  assert.equal(observedPlaystyle(seed, [], [u('Qiyana', 3, ['a', 'b', 'c']), u('Evelynn', 3, ['a'])], costOf).playstyle, 'Slow Roll 6');
});

test('no contradiction → the editorial label stays untouched', () => {
  const seed = { id: 'z', playstyle: 'Fast 9' as const, difficulty: 'Khó' as const, tags: ['Fast 9'] };
  assert.deepEqual(observedPlaystyle(seed, ['level9'], [u('Jinx', 2, ['a'])], costOf), { playstyle: 'Fast 9', difficulty: 'Khó', tags: ['Fast 9'] });
  assert.deepEqual(observedPlaystyle(seed, [], [u('Jinx', 2, ['a'])], costOf), { playstyle: 'Fast 9', difficulty: 'Khó', tags: ['Fast 9'] });
  // boards say reroll but the shown lineup has no cheap 3-star: keep the seed
  assert.equal(observedPlaystyle(seed, ['reroll'], [u('Jinx', 3, ['a'])], costOf).playstyle, 'Fast 9');
});

test('emblem comps stay Khó', () => {
  const seed = { id: 's19-emblem-x', playstyle: 'Fast 9' as const, difficulty: 'Khó' as const, tags: [] };
  assert.equal(observedPlaystyle(seed, ['reroll'], [u('Kayle', 3, ['a'])], costOf).difficulty, 'Khó');
});

test('a Fast 9 seed whose boards say Fast 8 becomes Fast 8 (VN2 Malzahar Braum / Heartsteel Ahri / Jhin, 14/12)', () => {
  const seed = { id: 'hs', playstyle: 'Fast 9' as const, difficulty: 'Khó' as const, tags: ['Heartsteel', 'Fast 9'] };
  const out = observedPlaystyle(seed, ['level8'], [u('Aurora', 2, ['a', 'b', 'c'])], costOf);
  assert.equal(out.playstyle, 'Fast 8');
  assert.deepEqual(out.tags, ['Heartsteel', 'Fast 8']);
  assert.equal(out.difficulty, 'Trung bình');
});
