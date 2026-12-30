/** Boards that open Smeech. Run: npm run test:smeech-unlock */
import test from 'node:test';
import assert from 'node:assert/strict';
import FIXED from '../src/data/smeech-boards-set19.json';
import LIVE from './fixtures/emblem-comps-VN2.json';
import { calculateSynergies, champById, countBoardSlots, playableChampions, traitById } from '../src/data/gameData';
import { boardOfComp, fixedBoards, mergeBoards } from '../src/lib/smeech/smeech-boards';
import { SMEECH_ID, isUniqueTrait, seatUnits, smeechOpener, smeechRule, smeechTraits, starsNeeded } from '../src/lib/smeech/smeech-unlock';
import type { BoardUnit, MetaComp } from '../src/types/tft';

const id = (name: string) => playableChampions.find((c) => c.name === name)!.apiName;
const team = (...names: string[]) => names.map((n) => ({ champId: id(n), row: 0, col: 0, stars: 1, items: [] }) as BoardUnit);
const comps = ((LIVE as unknown as { comps?: MetaComp[] }).comps ?? (LIVE as unknown as MetaComp[])).filter((c) => c.units.length >= 6);

test('the rule is read from the set data', () => {
  assert.deepEqual(smeechRule(), { level: 9, traits: 9 });
});

test('a trait of one champion does not count; Heartsteel and R&B do', () => {
  const unique = [...traitById.values()].filter(isUniqueTrait).map((t) => t.name);
  for (const t of ['Goth', 'Boy Band', '8-Bit']) assert.ok(unique.includes(t), t);
  for (const t of ['Heartsteel', 'R&B', 'EDM']) assert.ok(!unique.includes(t), t);
});

test('every hand-kept board opens him, within level 9, and none is dropped', () => {
  assert.equal(fixedBoards().length, FIXED.length);
  for (const b of fixedBoards()) {
    assert.ok(b.traits.length >= 9 && countBoardSlots(b.units) <= 9, b.key);
    assert.ok(b.traits.some((t) => t.apiName === b.trait?.apiName) && b.units.some((u) => u.champId === b.carry), b.key);
    assert.ok(!b.units.some((u) => u.champId === SMEECH_ID));
  }
});

test('no two hand-kept boards the tier list does not cover share a name', () => {
  const live = comps.map(boardOfComp).filter((b) => b !== null);
  const names = mergeBoards(live, fixedBoards()).filter((b) => !b.comp).map((b) => `${b.trait?.apiName} ${b.carry}`);
  assert.equal(new Set(names).size, names.length, names.join());
});

test('known answers: Jinx is ready, Kayle needs Kayn, no Galio means two traits fewer', () => {
  const jinx = team('Shyvana', 'Galio', 'Braum', 'Annie', 'Yuumi', 'Lucian', 'Mel', 'Jinx');
  assert.deepEqual(smeechOpener(jinx)?.added, []);
  assert.equal(smeechTraits(jinx).length - smeechTraits(jinx.filter((u) => u.champId !== id('Galio'))).length, 2);
  assert.deepEqual(smeechOpener(team('Yorick', 'Galio', 'Olaf', 'Swain', 'Locke', 'Bard', 'Mel', 'Kayle'))?.added, [id('Kayn')]);
});

test('a unit the comp already played early is kept before a new one is bought', () => {
  const vladimir = team('Thresh', 'Vi', 'Nunu & Willump', "K'Sante", 'Vladimir', 'Bard', 'Jax', 'Mel');
  assert.notDeepEqual(smeechOpener(vladimir)?.added, [id('Galio')]);
  assert.deepEqual(smeechOpener(vladimir, { owned: [id('Jax'), id('Galio')] })?.added, [id('Galio')]);
});

test('K/DA counts stars: the Ahri board says how many star levels, over whom', () => {
  const ahri = fixedBoards().find((b) => b.carry === id('Ahri'))!;
  const need = starsNeeded(ahri.units)!;
  assert.deepEqual([need.trait.name, need.stars, need.units.sort()], ['K/DA', 3, [id('Ahri'), id('Leona')].sort()]);
  assert.equal(starsNeeded(fixedBoards().find((b) => b.carry === id('Kayle'))!.units), null);
});

test('live comps: answers count 9, keep item holders, buy nothing locked, fit level 9, one unit per hex', () => {
  assert.ok(comps.length >= 20);
  let found = 0;
  for (const c of comps) {
    const b = boardOfComp(c);
    if (!b) continue;
    found++;
    assert.ok(calculateSynergies(b.units).filter((s) => s.style > 0 && !isUniqueTrait(s.trait)).length >= 9, c.name);
    assert.ok(countBoardSlots(b.units) <= 9 && b.removed.length <= 2, c.name);
    for (const out of b.removed) assert.equal(c.units.find((u) => u.champId === out)!.items.filter((i) => !/Emblem/.test(i)).length, 0, c.name);
    for (const add of b.added) assert.ok(!champById.get(add)!.unlockCondition, c.name);
    assert.equal(new Set(b.units.map((u) => `${u.row},${u.col}`)).size, b.units.length, `${c.name}: two units on a hex`);
  }
  assert.ok(found >= 5, `${found} comps`);
});

test('no near copy of a tier list board is listed twice', () => {
  const live = comps.map(boardOfComp).filter((b) => b !== null);
  const all = mergeBoards(live, fixedBoards());
  assert.ok(all.length >= live.length && all.length <= live.length + FIXED.length);
  assert.equal(new Set(all.map((b) => b.key)).size, all.length);
});

test('no shortcut missed: without selling anyone the answer is as small and as cheap as trying everything', () => {
  // Every unit and pair to buy, on the comps with a free slot or two that are not ready yet
  const close = comps.map((c) => ({ c, n: smeechTraits(c.units.filter((u) => u.champId !== SMEECH_ID)).length })).filter(({ c, n }) => {
    const room = 9 - countBoardSlots(c.units.filter((u) => u.champId !== SMEECH_ID));
    return n < 9 && room >= 1 && room <= 2;
  });
  assert.ok(close.length >= 5, `${close.length} comps tried`);
  for (const { c } of close) {
    const base = c.units.filter((u) => u.champId !== SMEECH_ID).map((u) => ({ ...u, items: u.items.filter((i) => !/Emblem/.test(i)) }));
    const have = new Set(base.map((u) => u.champId));
    const pool = playableChampions.filter((x) => !have.has(x.apiName) && !x.isSummon && !x.unlockCondition && (x.slots ?? 1) === 1);
    const room = 9 - countBoardSlots(base);
    const opens = (add: string[]) => smeechTraits([...base, ...add.map((champId) => ({ champId, row: 0, col: 0, stars: 1, items: [] }) as BoardUnit)]).length >= 9;
    let cheapest = opens([]) ? 0 : Infinity;
    if (cheapest === Infinity && room >= 1) for (const a of pool) if (opens([a.apiName])) cheapest = Math.min(cheapest, a.cost);
    if (cheapest === Infinity && room >= 2) for (const [i, a] of pool.entries()) for (const b of pool.slice(i + 1)) if (opens([a.apiName, b.apiName])) cheapest = Math.min(cheapest, a.cost + b.cost);
    const got = smeechOpener(c.units, { maxSwaps: 0 });
    assert.equal(got ? got.added.reduce((s, x) => s + champById.get(x)!.cost, 0) : Infinity, cheapest, c.name);
  }
});

test('seating keeps placed units and moves only the new ones', () => {
  const placed = { ...team('Galio')[0], row: 1, col: 2 };
  const [a, b] = seatUnits([placed, team('Mel')[0]]);
  assert.deepEqual([a.row, a.col], [1, 2]);
  assert.equal(b.row, 3);
});
