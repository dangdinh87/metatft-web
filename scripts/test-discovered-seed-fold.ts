import test from 'node:test';
import assert from 'node:assert/strict';
import { lineupOverlap, seedOfDiscoveredLineup } from '../src/lib/clustering/discovered-seed-fold';

const set = (...ids: string[]) => new Set(ids.map((x) => `DA_${x}19`));
const QIYANA_SEED = set('Qiyana', 'Evelynn', 'Gragas', 'Graves', 'Aurora', 'Ekko', 'Kennen', 'KSante', 'Pyke');
const ASHE_SEED = set('Ashe', 'Annie', 'Lulu', 'Ziggs', 'Syndra', 'Taric', 'Zac', 'Yorick');
const seeds = [
  { id: 's19-renegade19-juggernaut19-graves19', lineup: QIYANA_SEED },
  { id: 's19-oceansong19-zac19-syndra19', lineup: ASHE_SEED },
];

test('two flex slots swapped are still the seeded comp (Qiyana Evelynn, prod 14/12 18:16)', () => {
  const prod = set('Qiyana', 'Evelynn', 'Ekko', 'Gragas', 'Kennen', 'KSante', 'Graves', 'Aurora', 'Samira');
  const seedProd = set('Aurora', 'Graves', 'Qiyana', 'Evelynn', 'Pyke', 'Ekko', 'Gragas', 'Kennen', 'Zac');
  assert.equal(lineupOverlap(seedProd, prod), 7 / 9);
  assert.equal(seedOfDiscoveredLineup(prod, [{ id: 'qiyana', lineup: seedProd }]), 'qiyana');
});

test('the same units with one swap are the seeded comp (Qiyana Evelynn 14/12)', () => {
  const qiyanaEvelynn = set('Qiyana', 'Evelynn', 'Gragas', 'Graves', 'Aurora', 'Ekko', 'Kennen', 'KSante', 'Samira');
  assert.equal(lineupOverlap(QIYANA_SEED, qiyanaEvelynn), 8 / 9);
  assert.equal(seedOfDiscoveredLineup(qiyanaEvelynn, seeds), 's19-renegade19-juggernaut19-graves19');
});

test('three units apart is another comp (Mariachi Ashe stays listed)', () => {
  const mariachiAshe = set('Ashe', 'Annie', 'Lulu', 'Ziggs', 'Syndra', 'Taric', 'Nidalee', 'RenataGlasc', 'Sona');
  assert.equal(seedOfDiscoveredLineup(mariachiAshe, seeds), undefined);
});

test('an unrelated lineup and an empty one fold nowhere', () => {
  assert.equal(seedOfDiscoveredLineup(set('Jhin', 'Vladimir', 'Mel', 'Galio'), seeds), undefined);
  assert.equal(seedOfDiscoveredLineup(new Set(), seeds), undefined);
});
