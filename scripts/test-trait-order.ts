/** The order a board's traits are shown in. Run: npm run test:trait-order */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateSynergies, playableChampions, traitById } from '../src/data/gameData';
import { orderTraits } from '../src/lib/trait-order';
import type { BoardUnit } from '../src/types/tft';

// The row's board of "Ngoại Đạo Qiyana", VN2 27/12/2026
const board = (
  [['DA_Qiyana19', 3], ['DA_Evelynn19', 3], ['DA_Gragas19', 3], ['DA_Ekko19', 2], ['DA_Kennen19', 2], ['DA_Graves19', 2], ['DA_Aurora19', 2], ['DA_KSante19', 2]] as const
).map(([champId, stars], i): BoardUnit => ({ champId, stars, row: Math.floor(i / 7), col: i % 7, items: [] }));
const names = (compName?: string) => orderTraits(calculateSynergies(board), compName).filter((s) => s.style > 0).map((s) => s.trait.name);

test('the trait the comp is named after comes first', () => {
  assert.equal(names('Ngoại Đạo Qiyana')[0], 'Ngoại Đạo');
  assert.equal(names('Renegade Qiyana')[0], 'Ngoại Đạo'); // the English name works too
  // Named after two traits: in the name's order, before stronger colours
  assert.deepEqual(names('Vệ Sĩ Ngoại Đạo Qiyana').slice(0, 2), ['Vệ Sĩ', 'Ngoại Đạo']);
});

test('without a name: same colour, the one further up its own breakpoints first', () => {
  const base = calculateSynergies(board).filter((s) => s.style > 0);
  // K/DA counts more units (6), so the plain order had it first; it has passed 2 breakpoints, Ngoại Đạo 3
  assert.equal(base[0].trait.name, 'K/DA');
  assert.equal(base[0].style, base[1].style);
  assert.deepEqual(names().slice(0, 2), ['Ngoại Đạo', 'K/DA']);
});

test('only whole words count, colours stay sorted, nothing is lost', () => {
  assert.deepEqual(names('Ngoại Đạox Qiyana'), names());
  const all = calculateSynergies(board);
  const out = orderTraits(all);
  assert.equal(out.length, all.length);
  const styles = out.map((s) => s.style);
  assert.deepEqual(styles, [...styles].sort((a, b) => b - a));
});

test("a K/DA emblem counts its holder's star level, like the K/DA units do; other emblems count one", () => {
  const unit = (champId: string, stars: 1 | 2 | 3, items: string[] = []) => ({ champId, row: 0, col: 0, stars, items });
  const kda = traitById.get('DA_KDA19')!;
  const natives = playableChampions.filter((c) => c.traits.includes(kda.name));
  const other = playableChampions.find((c) => !c.traits.includes(kda.name))!;
  const count = (units: ReturnType<typeof unit>[], trait: string) => calculateSynergies(units).find((s) => s.trait.name === trait)?.count ?? 0;
  assert.equal(count([unit(natives[0].apiName, 2)], kda.name), 2);
  assert.equal(count([unit(natives[0].apiName, 2), unit(other.apiName, 2, ['DA_KDA19_Emblem'])], kda.name), 4);
  assert.equal(count([unit(natives[0].apiName, 2), unit(other.apiName, 3, ['DA_KDA19_Emblem', 'DA_KDA19_Emblem'])], kda.name), 5, 'once a unit');
  const jazz = traitById.get('DA_Jazz19')!;
  const noJazz = playableChampions.find((c) => !c.traits.includes(jazz.name))!;
  assert.equal(count([unit(noJazz.apiName, 3, ['DA_Jazz19_Emblem'])], jazz.name), 1);
});
