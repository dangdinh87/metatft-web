import test from 'node:test';
import assert from 'node:assert/strict';
import { lineupOverlap, presenceCosine, presenceVector, SAME_PRESENCE_COSINE, seedOfDiscoveredLineup } from '../src/lib/clustering/discovered-seed-fold';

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

/** Live VN2 15/12 13:48 (/api/tft/comps): shares of each unit on the comp boards */
const VN2_1512 = {"qiyana":{"coreUnits":[{"champId":"DA_Qiyana19","share":100},{"champId":"DA_Evelynn19","share":98.2},{"champId":"DA_Aurora19","share":95.6},{"champId":"DA_Ekko19","share":95.6},{"champId":"DA_Graves19","share":95.6},{"champId":"DA_Gragas19","share":92.9}],"flexUnits":[{"champId":"DA_Kennen19","share":78.8},{"champId":"DA_KSante19","share":57.5},{"champId":"DA_Pyke19","share":44.2}],"optionUnits":[{"champId":"DA_Leona19","share":25.7},{"champId":"DA_Akali_TrueDamage19","share":19.5}]},"evelynn":{"coreUnits":[{"champId":"DA_Evelynn19","share":100},{"champId":"DA_Qiyana19","share":99.7},{"champId":"DA_Gragas19","share":97.6},{"champId":"DA_Ekko19","share":97.4},{"champId":"DA_Kennen19","share":94.1}],"flexUnits":[{"champId":"DA_KSante19","share":68.5},{"champId":"DA_Graves19","share":55.6},{"champId":"DA_Aurora19","share":49.4}],"optionUnits":[{"champId":"DA_Samira19","share":15},{"champId":"DA_Akali_TrueDamage19","share":10.3},{"champId":"DA_Leona19","share":10.3}]},"ahri":{"coreUnits":[{"champId":"DA_Alune19","share":100},{"champId":"DA_KSante19","share":98.9},{"champId":"DA_Leona19","share":97},{"champId":"DA_Yone19","share":91.9},{"champId":"DA_Garen19","share":82.3},{"champId":"DA_Ahri19","share":80.6}],"flexUnits":[{"champId":"DA_Malzahar19","share":72.3},{"champId":"DA_Viego19","share":56.8},{"champId":"DA_DrMundo19","share":42.1}],"optionUnits":[{"champId":"DA_Nidalee19","share":24.5},{"champId":"DA_Aphelios19","share":23},{"champId":"DA_Sett19","share":15.1},{"champId":"DA_Kayn19","share":13.8}]},"malz":{"coreUnits":[{"champId":"DA_Alune19","share":100},{"champId":"DA_Malzahar19","share":93.2}],"flexUnits":[{"champId":"DA_Leona19","share":77.4},{"champId":"DA_Ekko19","share":59.4},{"champId":"DA_KSante19","share":51.9},{"champId":"DA_Garen19","share":51.1},{"champId":"DA_Ahri19","share":49.6},{"champId":"DA_Neeko19","share":42.1},{"champId":"DA_Lux19","share":33.1}],"optionUnits":[{"champId":"DA_Amumu19","share":28.6},{"champId":"DA_Yone19","share":28.6},{"champId":"DA_Braum19","share":24.1},{"champId":"DA_DrMundo19","share":21.8},{"champId":"DA_Viego19","share":19.5},{"champId":"DA_Nidalee19","share":18}]},"qShown":["DA_Aurora19","DA_Graves19","DA_Qiyana19","DA_Evelynn19","DA_Pyke19","DA_Ekko19","DA_Gragas19","DA_Zac19","DA_Alistar19"],"eShown":["DA_Evelynn19","DA_Qiyana19","DA_Gragas19","DA_Ekko19","DA_Kennen19","DA_KSante19","DA_Graves19","DA_Aurora19","DA_Samira19"],"aShown":["DA_KSante19","DA_Alune19","DA_Yone19","DA_Aphelios19","DA_Leona19","DA_Garen19","DA_Ahri19","DA_Malzahar19","DA_DrMundo19"],"mShown":["DA_Neeko19","DA_Lux19","DA_Braum19","DA_Ekko19","DA_Malzahar19","DA_Alune19","DA_Leona19","DA_KSante19"]} as const;

test("same units at the same rates fold whatever the last slots (Qiyana / Evelynn VN2 15/12, 6 of 9 shown)", () => {
  const seed = { id: "qiyana", lineup: new Set<string>(VN2_1512.qShown), presence: presenceVector(VN2_1512.qiyana) };
  const shown = new Set<string>(VN2_1512.eShown);
  assert.equal(lineupOverlap(seed.lineup, shown), 6 / 9);
  assert.ok(presenceCosine(seed.presence, presenceVector(VN2_1512.evelynn)) >= 0.95);
  assert.equal(seedOfDiscoveredLineup(shown, [seed]), undefined, "6 of 9 alone is not enough");
  assert.equal(seedOfDiscoveredLineup(shown, [seed], undefined, presenceVector(VN2_1512.evelynn)), "qiyana");
});

test("two different comps that share a few units stay apart (Heartsteel Ahri / Phi Thường Malzahar 0.83)", () => {
  const c = presenceCosine(presenceVector(VN2_1512.ahri), presenceVector(VN2_1512.malz));
  assert.ok(c > 0.8 && c < SAME_PRESENCE_COSINE, String(c));
  const seed = { id: "ahri", lineup: new Set<string>(VN2_1512.aShown), presence: presenceVector(VN2_1512.ahri) };
  assert.equal(seedOfDiscoveredLineup(new Set<string>(VN2_1512.mShown), [seed], undefined, presenceVector(VN2_1512.malz)), undefined);
});

test("no presence data never folds by presence", () => {
  assert.equal(presenceCosine(new Map(), presenceVector(VN2_1512.qiyana)), 0);
});
