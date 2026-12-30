/** Comp names in one shape, "trait + champions". Run: npm run test:comp-name-tidy */
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCompName, tidyCompNamesWith } from '../src/lib/clustering/comp-name-tidy';
import type { MetaComp } from '../src/types/tft';
import set19 from '../src/data/tft-set19.json';
import seeded from '../src/data/meta-comps-set19.json';

const VI = { traits: set19.traits.map((t) => t.name), champions: set19.champions.map((c) => c.name) };
const EN = {
  traits: set19.traits.map((t) => t.nameEn || t.name),
  champions: set19.champions.map((c) => (c as { nameEn?: string }).nameEn || c.name),
};
const comp = (id: string, name: string, nameEn?: string) => ({ id, name, nameEn }) as MetaComp;
const tidy = (comps: MetaComp[]) => tidyCompNamesWith(comps, VI, EN).map((c) => c.name);

test('MetaTFT shape: one trait + one champion', () => {
  assert.deepEqual(tidy([comp('a', 'Dũng Sĩ Beach Pop Graves'), comp('b', 'Phi Thường Malzahar Leona')]), [
    'Dũng Sĩ Graves',
    'Phi Thường Malzahar',
  ]);
});

test('two comps on one champion keep the old second champion apart', () => {
  assert.deepEqual(tidy([comp('a', 'Cổ Phong Xayah Galio'), comp('b', 'Cổ Phong Xayah Leona')]), [
    'Cổ Phong Xayah Galio',
    'Cổ Phong Xayah Leona',
  ]);
});

test('champion before trait is turned around', () => {
  assert.deepEqual(tidy([comp('a', 'Draven Dũng Sĩ')]), ['Dũng Sĩ Draven']);
});

test('the second trait stays when dropping it would clash with another comp', () => {
  assert.deepEqual(tidy([comp('a', 'Pentakill Rock Kayle'), comp('b', 'Pentakill Kayle')]), [
    'Pentakill Rock Kayle',
    'Pentakill Kayle',
  ]);
});

test('unknown words: name left untouched', () => {
  assert.deepEqual(tidy([comp('a', 'Ashe + Lulu Pháo Nước')]), ['Ashe + Lulu Pháo Nước']);
  assert.equal(parseCompName('Hyperpop', VI), null);
});

test('English follows the Vietnamese decision', () => {
  const [c] = tidyCompNamesWith([comp('a', 'Cổ Phong Ionic Spark Xayah', 'Gu Feng Ionic Spark Xayah')], VI, EN);
  assert.equal(c.name, 'Cổ Phong Xayah');
  assert.equal(c.nameEn, 'Gu Feng Xayah');
});

test('seeded Set 19 comps: every parsed name is trait-first, no duplicate names, idempotent', () => {
  const comps = seeded as unknown as MetaComp[];
  const once = tidyCompNamesWith(comps, VI, EN);
  const twice = tidyCompNamesWith(once, VI, EN);
  assert.deepEqual(twice.map((c) => c.name), once.map((c) => c.name));
  const before = new Set(comps.map((c) => c.name.toLowerCase())).size;
  const after = new Set(once.map((c) => c.name.toLowerCase())).size;
  assert.equal(after, before);
  for (const c of once) {
    const p = parseCompName(c.name, VI);
    if (p) assert.ok(c.name.startsWith(p.traits[0] ?? p.champions[0]), c.name);
  }
});

// Portrait = the champion in the name (08/12/2026: "Dũng Sĩ Graves mà ảnh thì champ khác")
import { namedCarryId } from '../src/lib/clustering/comp-named-carry';
const unit = (champId: string, items = 0) => ({ champId, stars: 2, items: Array(items).fill('TFT_Item_BFSword') });
const idOf = (name: string) => set19.champions.find((c) => c.name === name)!.apiName;

test('named carry: first champion of the name, even when another unit holds more items', () => {
  const units = [unit(idOf('Vayne'), 3), unit(idOf('Zac'), 3), unit(idOf('Graves'), 2)];
  assert.equal(namedCarryId({ name: 'Dũng Sĩ Graves', units } as unknown as MetaComp), idOf('Graves'));
  const xayah = [unit(idOf('Ngộ Không'), 3), unit(idOf('Galio'), 2), unit(idOf('Xayah'), 3)];
  assert.equal(namedCarryId({ name: 'Cổ Phong Xayah Galio', units: xayah } as unknown as MetaComp), idOf('Xayah'));
});

test('named carry: none when the name holds no unit on the board', () => {
  assert.equal(namedCarryId({ name: 'Dũng Sĩ Graves', units: [unit(idOf('Zac'), 3)] } as unknown as MetaComp), undefined);
});

// Real carry = the unit built with damage items in ranked games (08/12/2026: "cần phải biết cách đúng chủ lực")
import { headlineCarryId, isTankItem, rankCarries } from '../src/lib/clustering/comp-real-carry';
import { disambiguateCompNames } from '../src/lib/clustering/comp-name-dedupe';
const build = (items: string[], games: number) => ({ items, games, avgPlace: 4, placeDelta: 0 });
const TANK3 = ['TFT_Item_GargoyleStoneplate', 'TFT_Item_SpectralGauntlet', 'TFT_Item_WarmogsArmor'];
const AD3 = ['TFT_Item_GuinsoosRageblade', 'TFT_Item_RunaansHurricane', 'TFT_Item_LastWhisper'];

test('armour pieces are tank items, Guinsoo is not', () => {
  assert.ok(isTankItem('TFT_Item_WarmogsArmor'));
  assert.ok(isTankItem('TFT_Item_GargoyleStoneplate'));
  assert.ok(!isTankItem('TFT_Item_GuinsoosRageblade'));
});

// metatft.cc VN2 08/12: "Dũng Sĩ Beach Pop Graves" — Zac 3 armour, Vayne 463 carry builds, Graves 108
const GRAVES_COMP = {
  id: 'juggernaut-graves',
  name: 'Dũng Sĩ Beach Pop Graves',
  nameEn: 'Juggernaut Beach Pop Graves',
  subtitle: 'Chủ lực: Zac, Vayne, Graves',
  subtitleEn: 'Carries: Zac, Vayne, Graves',
  units: [unit(idOf('Zac'), 0), unit(idOf('Vayne'), 0), unit(idOf('Graves'), 0)].map((u, i) => ({
    ...u,
    items: [TANK3, AD3, ['TFT_Item_MadredsBloodrazor', 'TFT_Item_SteraksGage']][i],
  })),
  bisDeltas: {
    [idOf('Zac')]: [build(TANK3, 260)],
    [idOf('Vayne')]: [build(AD3, 463)],
    [idOf('Graves')]: [build(['TFT_Item_MadredsBloodrazor', 'TFT_Item_SteraksGage', 'TFT_Item_Bloodthirster'], 108)],
  },
} as unknown as MetaComp;

test('the tank holding three armour pieces is never the carry', () => {
  const ranked = rankCarries(GRAVES_COMP).map((u) => u.champId);
  assert.equal(ranked[0], idOf('Vayne'));
  assert.ok(!ranked.includes(idOf('Zac')));
});

test('name, portrait and "Chủ lực" follow the real carry', () => {
  const [c] = disambiguateCompNames([GRAVES_COMP]);
  assert.equal(c.name, 'Dũng Sĩ Vayne');
  assert.equal(c.nameEn, 'Juggernaut Vayne');
  assert.equal(c.subtitle, 'Chủ lực: Vayne, Graves');
  assert.equal(namedCarryId(c), idOf('Vayne'));
  assert.deepEqual(disambiguateCompNames([c])[0].name, c.name);
});

test('small or close samples keep the name (K/DA Neeko: Seraphine 200 vs Neeko 113 is < 2×)', () => {
  const neeko = {
    id: 'kda-neeko',
    name: 'K/DA Neeko',
    units: [unit(idOf('Neeko'), 3), unit(idOf('Seraphine'), 3)],
    bisDeltas: {
      [idOf('Neeko')]: [build(['TFT_Item_JeweledGauntlet', 'TFT_Item_SpearOfShojin', 'TFT_Item_Morellonomicon'], 113)],
      [idOf('Seraphine')]: [build(['TFT_Item_BlueBuff', 'TFT_Item_SpearOfShojin', 'TFT_Item_Morellonomicon'], 200)],
    },
  } as unknown as MetaComp;
  assert.equal(headlineCarryId(neeko), idOf('Neeko'));
  const tiny = { ...GRAVES_COMP, bisDeltas: { [idOf('Vayne')]: [build(AD3, 3)] } } as unknown as MetaComp;
  assert.equal(headlineCarryId({ ...tiny, units: [tiny.units[0], tiny.units[1]] } as MetaComp), undefined);
});

test('a rename never merges two comps (duplicates are judged on the original names)', () => {
  const other = { ...GRAVES_COMP, id: 'juggernaut-vayne-2', name: 'Dũng Sĩ Vayne', nameEn: 'Juggernaut Vayne', gamesSampled: 10 };
  const out = disambiguateCompNames([GRAVES_COMP, other as MetaComp]);
  assert.equal(out.length, 2);
  assert.notEqual(out[0].name, out[1].name);
});

test('a name clash is told apart by a unit the comp builds around, not an itemless 1-star 5-cost', () => {
  const u = (name: string, stars: number, items = 0) => ({ champId: idOf(name), row: 0, col: 0, stars, items: Array(items).fill('TFT_Item_BFSword') });
  const base = { tier: 'A', playstyle: 'Slow Roll 7', difficulty: 'Trung bình', avgPlace: 4, top4Rate: 55, winRate: 15, pickRate: 2, gamesSampled: 500, subtitle: '' };
  // 12/12/2026: "True Damage Senna Miss Fortune" — Miss Fortune 1-star, no items, added late
  const a = { ...base, id: 'td-a', name: 'True Damage Senna', units: [u('Senna', 3, 3), u('Yasuo', 2, 3), u('Amumu', 3), u('Miss Fortune', 1), u("K'Sante", 2)] };
  const b = { ...base, id: 'td-b', name: 'True Damage Senna', units: [u('Senna', 3, 3), u('Yasuo', 2, 3), u('Qiyana', 2), u('Kennen', 2), u('Ekko', 2), u('Leona', 1)] };
  const [na] = disambiguateCompNames([a, b] as unknown as MetaComp[]).map((c) => c.name);
  assert.ok(!na.includes('Miss Fortune'), na);
  assert.ok(na.endsWith("K'Sante") || na.endsWith('Amumu'), na);
});

test('a clash adds a carry the other comp fields bare, not an itemless unit (Cổ Phong Xayah GLOBAL 15/12)', () => {
  const u = (name: string, stars: number, items = 0) => ({ champId: idOf(name), row: 0, col: 0, stars, items: Array(items).fill('TFT_Item_BFSword') });
  const base = { tier: 'A', playstyle: 'Fast 8', difficulty: 'Trung bình', avgPlace: 4.3, top4Rate: 52, winRate: 12, pickRate: 2, gamesSampled: 2000, subtitle: '' };
  // Janna carries 3 items on the first board and sits 1-star bare on the second: Alune (2★, no items) used to win
  const a = { ...base, id: 'xa', name: 'Cổ Phong Xayah', units: [u("K'Sante", 2), u('Alune', 2), u('Leona', 2), u('Ngộ Không', 2, 3), u('Xayah', 2, 3), u('Janna', 1, 3), u('Lee Sin', 1, 3)] };
  const b = { ...base, id: 'xb', name: 'Cổ Phong Xayah', units: [u('Lucian', 2), u('Galio', 2), u('Ngộ Không', 2, 3), u('Xayah', 2, 3), u('Janna', 1), u('Lee Sin', 1, 3), u('Yuumi', 2, 3)] };
  const [na, nb] = disambiguateCompNames([a, b] as unknown as MetaComp[]).map((c) => c.name);
  assert.equal(na, 'Cổ Phong Xayah Janna');
  assert.equal(nb, 'Cổ Phong Xayah Yuumi');
});

test('a named cheap 3-star (the rerolled carry) keeps the name over a 4-cost with more damage builds (Encore Ezreal, 15/12)', async () => {
  const { headlineCarryId } = await import('../src/lib/clustering/comp-real-carry');
  const DMG = ['TFT_Item_InfinityEdge', 'TFT_Item_GuinsoosRageblade', 'TFT_Item_LastWhisper'];
  const u = (c: string, stars: number, items: string[] = []) => ({ champId: `DA_${c}19`, stars, items, row: 0, col: 0 });
  const base = {
    name: 'Encore Heartsteel Ezreal',
    nameEn: 'Encore Heartsteel Ezreal',
    bisDeltas: { DA_Ahri19: [{ items: DMG, games: 51 }], DA_Ezreal19: [{ items: DMG, games: 9 }] },
  };
  const reroll = { ...base, units: [u('Ezreal', 3, DMG), u('Ahri', 2, DMG)] } as unknown as MetaComp;
  assert.equal(headlineCarryId(reroll), 'DA_Ezreal19');
  // Not rerolled (Ezreal 2★): the champion with far more carry builds takes the name, as before
  const notReroll = { ...base, units: [u('Ezreal', 2, DMG), u('Ahri', 2, DMG)] } as unknown as MetaComp;
  assert.equal(headlineCarryId(notReroll), 'DA_Ahri19');
});

test('a clash is never told apart by an itemless tank: no built-up second champion → second trait or the plain name (15/12)', () => {
  // "Ionic Spark Jinx Briar": Briar 2-star, no items; the other Jinx comp reads "Ionic Spark Jazz Jinx"
  const builtUp = (c: MetaComp) => (c.id === 'briar' ? { vi: ['Jinx'], en: ['Jinx'] } : { vi: ['Jinx', 'Mel'], en: ['Jinx', 'Mel'] });
  const names = tidyCompNamesWith(
    [comp('briar', 'Ionic Spark Jinx Briar', 'Ionic Spark Jinx Briar'), comp('jazz', 'Ionic Spark Jazz Jinx', 'Ionic Spark Jazz Jinx')],
    VI,
    EN,
    () => undefined,
    builtUp
  );
  assert.deepEqual(names.map((c) => c.name), ['Ionic Spark Jinx', 'Ionic Spark Jazz Jinx']);
  assert.deepEqual(names.map((c) => c.nameEn), ['Ionic Spark Jinx', 'Ionic Spark Jazz Jinx']);
  // A second champion holding items still tells two comps apart
  const kept = tidyCompNamesWith(
    [comp('a', 'Cổ Phong Xayah Galio'), comp('b', 'Cổ Phong Xayah Leona')],
    VI,
    EN,
    () => undefined,
    (c) => (c.id === 'a' ? { vi: ['Xayah', 'Galio'], en: [] } : { vi: ['Xayah', 'Leona'], en: [] })
  );
  assert.deepEqual(kept.map((c) => c.name), ['Cổ Phong Xayah Galio', 'Cổ Phong Xayah Leona']);
});

test('the name leads with a unit that carries on the shown board, not one with more builds sitting bare (Heartsteel Ahri GLOBAL 17/12)', () => {
  const DMG = ['TFT_Item_InfinityEdge', 'TFT_Item_GuinsoosRageblade', 'TFT_Item_LastWhisper'];
  const AP = ['TFT_Item_JeweledGauntlet', 'TFT_Item_SpearOfShojin', 'TFT_Item_Morellonomicon'];
  const u = (c: string, items: string[] = []) => ({ champId: idOf(c), stars: 2, items, row: 0, col: 0 });
  const heartsteel = {
    id: 's19-heartsteel19-aphelios19',
    name: 'Heartsteel Aphelios',
    nameEn: 'Heartsteel Aphelios',
    // Ahri: most carry builds over all games, but on half the boards and itemless on the shown one
    units: [u('Ahri'), u('Alune', AP), u('Aphelios', DMG), u('Yone', DMG)],
    bisDeltas: {
      [idOf('Ahri')]: [build(AP, 276)],
      [idOf('Alune')]: [build(AP, 158)],
      [idOf('Aphelios')]: [build(DMG, 120)],
      [idOf('Yone')]: [build(DMG, 63)],
    },
  } as unknown as MetaComp;
  assert.equal(headlineCarryId(heartsteel), idOf('Aphelios'));
  // Named after a bare unit: the built-up carry with the most builds takes the name
  assert.equal(headlineCarryId({ ...heartsteel, name: 'Heartsteel Ahri', nameEn: 'Heartsteel Ahri' } as MetaComp), idOf('Alune'));
  // Nobody built up on the shown board: every ranked unit counts, as before
  const bare = { ...heartsteel, units: heartsteel.units.map((x) => ({ ...x, items: [] })) } as unknown as MetaComp;
  assert.equal(headlineCarryId(bare), idOf('Ahri'));
});

test('a second champion the same-named comp builds up too gives way to the second trait (Xayah Janna, 30/12/2026)', () => {
  const comps = [comp('main', 'Cổ Phong Xayah', 'Gu Feng Xayah'), comp('jinx', 'Cổ Phong Hitmaker Xayah Janna', 'Gu Feng Hitmaker Xayah Janna')];
  const built = (janna: boolean) => (c: MetaComp) => {
    const names = c.id === 'jinx' || janna ? ['Xayah', 'Janna'] : ['Xayah'];
    return { vi: names, en: names };
  };
  const names = (janna: boolean) => tidyCompNamesWith(comps, VI, EN, () => undefined, built(janna)).map((c) => [c.name, c.nameEn]);
  assert.deepEqual(names(true), [['Cổ Phong Xayah', 'Gu Feng Xayah'], ['Cổ Phong Hitmaker Xayah', 'Gu Feng Hitmaker Xayah']]);
  assert.deepEqual(names(false)[1], ['Cổ Phong Xayah Janna', 'Gu Feng Xayah Janna'], 'only this comp builds Janna: the champion says more');
});
