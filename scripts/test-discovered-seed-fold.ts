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

test('the same units with one swap are the seeded comp (Qiyana Evelynn 14/12)', () => {
  const qiyanaEvelynn = set('Qiyana', 'Evelynn', 'Gragas', 'Graves', 'Aurora', 'Ekko', 'Kennen', 'KSante', 'Samira');
  assert.equal(lineupOverlap(QIYANA_SEED, qiyanaEvelynn), 8 / 9);
  assert.equal(seedOfDiscoveredLineup(qiyanaEvelynn, seeds), 's19-renegade19-juggernaut19-graves19');
});

test('two units apart is another comp (Mariachi Ashe stays listed)', () => {
  const mariachiAshe = set('Ashe', 'Annie', 'Lulu', 'Ziggs', 'Syndra', 'Taric', 'Yorick', 'Nidalee', 'RenataGlasc');
  assert.equal(seedOfDiscoveredLineup(mariachiAshe, seeds), undefined);
});

test('an unrelated lineup and an empty one fold nowhere', () => {
  assert.equal(seedOfDiscoveredLineup(set('Jhin', 'Vladimir', 'Mel', 'Galio'), seeds), undefined);
  assert.equal(seedOfDiscoveredLineup(new Set(), seeds), undefined);
});
