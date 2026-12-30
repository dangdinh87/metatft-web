import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildObservedLineup,
  medianBoardSize,
  observedUnitItems,
  fullBuildsOnly,
  observedUnitStars,
  type ObservedUnitStats,
} from '../src/lib/clustering/observed-lineup';
import { topBuilds } from '../src/lib/three-slot-items';

const st = (count: number, items: Record<string, number> = {}, stars: ObservedUnitStats['stars'] = { 2: count }, hexes = [{ row: 3, col: 3 }]): ObservedUnitStats => ({
  count,
  stars,
  items: new Map(Object.entries(items)),
  hexes,
});

test('a carry the template left empty gets the items players build on it (K/DA Neeko)', () => {
  const template = [
    { champId: 'Neeko', row: 3, col: 0, stars: 3 as const, items: [] },
    { champId: 'Gragas', row: 0, col: 4, stars: 2 as const, items: [] },
    { champId: 'Leona', row: 0, col: 3, stars: 2 as const, items: ['Stoneplate', 'Redemption', 'Warmog'] },
  ];
  const stats = new Map([
    ['Neeko', st(740, { JG: 600, PowerGauntlet: 400, Shojin: 500, Deathcap: 100 }, { 3: 500, 2: 240 })],
    ['Gragas', st(745, { Crownguard: 300, Stoneplate: 350, Redemption: 280 })],
    ['Leona', st(550, { Stoneplate: 40 })],
  ]);
  const out = buildObservedLineup(template, stats, 770, 3);
  const neeko = out.find((u) => u.champId === 'Neeko')!;
  assert.deepEqual(neeko.items, ['JG', 'Shojin', 'PowerGauntlet']);
  assert.equal(neeko.stars, 3);
  assert.equal(neeko.row, 3);
  assert.equal(out.find((u) => u.champId === 'Gragas')!.items.length, 3);
  // Leona rarely holds items on real boards: the template's three are not shown
  assert.deepEqual(out.find((u) => u.champId === 'Leona')!.items, []);
});

test('template units nobody fields make room for the units players do field', () => {
  const template = [
    { champId: 'A', row: 0, col: 0, stars: 2 as const, items: [] },
    { champId: 'Ghost', row: 0, col: 1, stars: 2 as const, items: [] },
  ];
  const stats = new Map([
    ['A', st(100)],
    ['Ghost', st(10)],
    ['Real', st(70, {}, { 2: 70 }, [{ row: 0, col: 0 }, { row: 2, col: 5 }])],
    ['OneOff', st(5)],
  ]);
  const out = buildObservedLineup(template, stats, 100, 3);
  assert.deepEqual(out.map((u) => u.champId), ['A', 'Real']);
  // Real's favourite hex is taken by A: it goes to its next most common one
  assert.deepEqual([out[1].row, out[1].col], [2, 5]);
});

test('no boards → template unchanged', () => {
  const template = [{ champId: 'A', row: 0, col: 0, stars: 2 as const, items: ['X'] }];
  assert.deepEqual(buildObservedLineup(template, new Map(), 0, 8), template);
});

test('items need a real share of the unit\'s boards; stars follow the boards', () => {
  // c and b pass the share bar; the build is completed with the next most held item, never shown as 2
  assert.deepEqual(observedUnitItems(st(100, { a: 24, b: 25, c: 90 })), ['c', 'b', 'a']);
  assert.equal(observedUnitStars(st(10, {}, { 3: 4, 2: 6 })), 3);
  assert.equal(observedUnitStars(st(10, {}, { 1: 6, 2: 4 })), 1);
  assert.equal(observedUnitStars(st(10, {}, { 2: 7, 3: 3 })), 2);
  assert.equal(medianBoardSize([8, 9, 9, 3]), 9);
  assert.equal(medianBoardSize([]), 8);
  assert.equal(medianBoardSize([14, 14]), 10);
});

test('item holders show their most common full build; rarely itemized units show none', () => {
  const template = [
    { champId: 'Carry', row: 3, col: 3, stars: 2 as const, items: [] },
    { champId: 'Tank', row: 0, col: 3, stars: 2 as const, items: [] },
    { champId: 'Support', row: 3, col: 0, stars: 2 as const, items: [] },
    { champId: 'Spare', row: 3, col: 1, stars: 2 as const, items: [] },
  ];
  const stats = new Map<string, ObservedUnitStats>([
    ['Carry', { ...st(100, { IE: 80, GS: 60, LW: 50, BT: 30 }), itemized: 90, builds: new Map([['GS+IE+LW', 30], ['BT+IE+LW', 12]]) }],
    ['Tank', { ...st(100, { Warmog: 40, Gargoyle: 35 }), itemized: 20, builds: new Map([['Gargoyle+Redemption+Warmog', 8]]) }],
    ['Support', { ...st(100, { Shojin: 30, Morello: 28 }), itemized: 45, builds: new Map() }],
    ['Spare', { ...st(100, { Shojin: 50 }), itemized: 45, builds: new Map() }],
  ]);
  const out = buildObservedLineup(template, stats, 100, 4);
  assert.deepEqual(out.find((u) => u.champId === 'Carry')!.items, ['IE', 'GS', 'LW']);
  // itemized on 20% of its boards: not an item holder
  assert.deepEqual(out.find((u) => u.champId === 'Tank')!.items, []);
  // holder seen with only two items in total: no full build to show, so none (never a 2-item partial, 18/12/2026)
  assert.deepEqual(out.find((u) => u.champId === 'Support')!.items, []);
  // a single spare item is not a build: nothing shown
  assert.deepEqual(out.find((u) => u.champId === 'Spare')!.items, []);
});

test('the unit a comp is named after stays even when the sample rarely has it', () => {
  const template = [
    { champId: 'Kayle', row: 3, col: 3, stars: 2 as const, items: [] },
    { champId: 'B', row: 0, col: 3, stars: 2 as const, items: [] },
  ];
  const stats = new Map([['Kayle', st(10)], ['B', st(100)]]);
  assert.deepEqual(buildObservedLineup(template, stats, 100, 2, new Set(['Kayle'])).map((u) => u.champId), ['Kayle', 'B']);
  assert.deepEqual(buildObservedLineup(template, stats, 100, 2).map((u) => u.champId), ['B']);
});

import { computeLevelBoards } from '../src/lib/clustering/level-boards';

test('level boards: share and avg place per final level, exact lineups with ≥3 boards as variants', () => {
  const b = (level: number, placement: number, ids: string[], stars = 2) => ({
    level,
    placement,
    units: ids.map((champId) => ({ champId, stars })),
  });
  const boards = [
    ...Array.from({ length: 4 }, () => b(8, 2, ['A', 'B', 'C'])),
    ...Array.from({ length: 3 }, () => b(8, 6, ['A', 'B', 'D'])),
    b(8, 1, ['A', 'X', 'Y']), // one-off lineup: no variant of its own
    b(9, 3, ['A', 'B', 'C', 'E'], 3),
    b(5, 8, ['A']), // died early: not a level to play the comp at
  ];
  const out = computeLevelBoards(boards);
  assert.deepEqual(out.map((l) => l.level), [9, 8].sort());
  const lv8 = out.find((l) => l.level === 8)!;
  assert.equal(lv8.share, 80);
  assert.equal(lv8.games, 8);
  assert.deepEqual(lv8.variants.map((v) => [v.avgPlace, v.games]), [[2, 4], [6, 3]]);
  // share of the same sample the games were counted in (10 boards), not of a weighted season total
  assert.deepEqual(lv8.variants.map((v) => v.share), [40, 30]);
  assert.deepEqual(lv8.variants[0].units, ['A', 'B', 'C']);
  assert.equal(out.find((l) => l.level === 9)!.variants.length, 0);
});

test('early levels 5–6: real boards listed from 2% of the comp and 10 boards; below level 5 never (Jax reroll, 15/12)', () => {
  const b = (level: number, placement: number, ids: string[]) => ({ level, placement, units: ids.map((champId) => ({ champId, stars: 2 })) });
  const jax6 = ['Kennen', 'Nasus', 'Jax', 'Lillia', 'Seraphine', 'KSante'];
  const boards = [
    ...Array.from({ length: 13 }, () => b(6, 7, jax6)), // 13% end at level 6
    ...Array.from({ length: 4 }, () => b(5, 8, jax6.slice(0, 5))), // 4 boards at level 5: too few
    ...Array.from({ length: 3 }, () => b(4, 8, jax6.slice(0, 4))), // below level 5: never
    ...Array.from({ length: 80 }, () => b(8, 4, [...jax6, 'Leona', 'Vi'])),
  ];
  const out = computeLevelBoards(boards);
  assert.deepEqual(out.map((l) => l.level), [6, 8]);
  const lv6 = out[0];
  assert.equal(lv6.share, 13);
  assert.equal(lv6.avgPlace, 7);
  assert.deepEqual(lv6.variants[0].units.slice().sort(), jax6.slice().sort());
});

test('a late 5-cost carry with spread builds keeps its items (Jhin comp Vladimir, 08/12/2026)', () => {
  // 300 boards, itemized on 130 of them; no single 3-item build is common, Morellonomicon is on most builds
  const vlad: ObservedUnitStats = {
    ...st(300, { Morello: 90, JG: 50, BlueBuff: 45, Helm: 40, Shojin: 30 }, { 1: 186, 2: 114 }),
    itemized: 130,
    builds: new Map([['Morello+JG+Shojin', 12], ['Helm+JG+Morello', 11], ['BlueBuff+Morello+StatikkShiv', 11]]),
  };
  // per item vs EVERY board (25% of 300 = 75) only Morello made it; vs itemized boards (25% of 130 = 33) four do
  assert.deepEqual(observedUnitItems(vlad), ['Morello', 'JG', 'BlueBuff']);
});

test('at most 4 holders: the named carry and full builds before a 2-item partial', () => {
  const full = (n: number) => ({ ...st(400, { A: 300, B: 280, C: 260 }), itemized: n });
  const template = ['Kayle', 'Mel', 'Ahri', 'Leona', 'Smeech'].map((champId, i) => ({ champId, row: 3, col: i, stars: 2 as const, items: [] }));
  const stats = new Map<string, ObservedUnitStats>([
    ['Kayle', full(200)],
    ['Mel', full(390)],
    ['Ahri', full(380)],
    ['Leona', full(370)],
    ['Smeech', { ...st(400, { A: 300, B: 280 }), itemized: 399 }],
  ]);
  const out = buildObservedLineup(template, stats, 400, 5, new Set(['Kayle']));
  const holders = out.filter((u) => u.items.length > 0).map((u) => u.champId).sort();
  assert.deepEqual(holders, ['Ahri', 'Kayle', 'Leona', 'Mel']);
});

test('a holder always shows a full build: 2 core items + the most common third (Graves, 18/12/2026)', () => {
  // Sterak's + Unstable on most boards, the third item spread over several → each third item < 25%
  const graves: ObservedUnitStats = {
    ...st(200, { Sterak: 170, Unstable: 160, Bloodthirster: 40, Titans: 35, Edge: 30 }),
    itemized: 180,
    builds: new Map([['Bloodthirster+Sterak+Unstable', 14], ['Sterak+Titans+Unstable', 12], ['Edge+Sterak+Unstable', 10]]),
  };
  assert.deepEqual(observedUnitItems(graves), ['Sterak', 'Unstable', 'Bloodthirster']);
  // No recorded build holds the core: the next most held item completes it
  assert.deepEqual(observedUnitItems({ ...graves, builds: new Map() }), ['Sterak', 'Unstable', 'Bloodthirster']);
  // Only two items ever seen: no partial build, no items
  assert.deepEqual(observedUnitItems({ ...st(50, { Sterak: 40, Unstable: 35 }), itemized: 45 }), []);
});

test('every served unit: a full build or none, the rest untouched', () => {
  const units = [{ champId: 'A', items: ['x', 'y', 'z'] }, { champId: 'B', items: ['r'] }, { champId: 'C', items: ['p', 'q'] }, { champId: 'D', items: [] }];
  assert.deepEqual(fullBuildsOnly(units).map((u) => u.items.length), [3, 0, 0, 0]);
  const clean = [units[0], units[3]];
  assert.equal(fullBuildsOnly(clean), clean);
});

test('a swappable unit that holds items keeps its full build beyond the 4 holders (VN2 Jazz Jinx Smeech, 21/12/2026)', () => {
  const full = (n: number) => ({ ...st(400, { A: 300, B: 280, C: 260 }), itemized: n });
  const template = ['Jinx', 'Mel', 'Shyvana', 'Yuumi', 'Smeech', 'Braum'].map((champId, i) => ({ champId, row: 3, col: i, stars: 2 as const, items: [] }));
  const stats = new Map<string, ObservedUnitStats>([
    ['Jinx', full(390)],
    ['Mel', full(380)],
    ['Shyvana', full(370)],
    ['Yuumi', full(360)],
    // on half the boards, itemized on most of them, one common build
    ['Smeech', { ...st(200, { Sterak: 150, BT: 120, Titan: 100 }), itemized: 160, builds: new Map([['BT+Sterak+Titan', 60]]) }],
    // on half the boards, rarely itemized: still bare
    ['Braum', { ...st(200, { Warmog: 40, Gargoyle: 30, Redemption: 30 }), itemized: 40 }],
  ]);
  const out = buildObservedLineup(template, stats, 400, 6, new Set(['Jinx']));
  const items = Object.fromEntries(out.map((u) => [u.champId, u.items]));
  assert.deepEqual(items.Smeech, ['Sterak', 'BT', 'Titan']);
  assert.deepEqual(items.Braum, []);
  assert.deepEqual(out.filter((u) => u.items.length === 3).map((u) => u.champId).sort(), ['Jinx', 'Mel', 'Shyvana', 'Smeech', 'Yuumi']);
});

const GLOVES = 'TFT_Item_ThiefsGloves';

test("Thief's Gloves show alone when they are the unit's most held item, never with the random items they hand out", () => {
  const locke = { ...st(600, { [GLOVES]: 140, JG: 90, Unstable: 80, Guardian: 60 }), itemized: 260, builds: new Map([[GLOVES, 140], ['Guardian+JG+Unstable', 28]]) };
  assert.deepEqual(observedUnitItems(locke), [GLOVES]);
  // A carry's core items win over a sizeable gloves minority, though each exact build is rarer than the gloves
  const carry = { ...st(600, { [GLOVES]: 80, JG: 300, Shojin: 280, Rageblade: 120 }), itemized: 560, builds: new Map([[GLOVES, 80], ['JG+Rageblade+Shojin', 70]]) };
  assert.deepEqual(observedUnitItems(carry), ['JG', 'Shojin', 'Rageblade']);
});

test("Thief's Gloves show when no real item or build stands out (Heartsteel Aphelios' Yone)", () => {
  const yone = { ...st(2000, { BT: 380, [GLOVES]: 356, GA: 300 }), itemized: 1600, builds: new Map([[GLOVES, 356], ['BT+GA+Sterak', 24]]) };
  assert.deepEqual(observedUnitItems(yone), [GLOVES]);
  assert.deepEqual(observedUnitItems({ ...yone, items: new Map([['BT', 380], [GLOVES, 40]]) }), []);
});

test("Thief's Gloves count as a full build for the holder cap and the final guard", () => {
  const stats = new Map([['Locke', { ...st(100, { [GLOVES]: 60 }), itemized: 60, builds: new Map([[GLOVES, 60]]) }]]);
  const out = buildObservedLineup([{ champId: 'Locke', row: 3, col: 0, stars: 2 as const, items: [] }], stats, 100, 1);
  assert.deepEqual(out[0].items, [GLOVES]);
  assert.deepEqual(fullBuildsOnly([{ items: [GLOVES] }, { items: [GLOVES, 'A', 'B'] }, { items: ['A'] }]).map((u) => u.items), [[GLOVES], [GLOVES], []]);
});

test("a unit's stored builds keep four real ones next to Thief's Gloves", () => {
  const rows = [['A'], ['B'], [GLOVES], ['C'], ['D'], ['E']].map((items) => ({ items }));
  assert.deepEqual(topBuilds(rows, 4).map((r) => r.items[0]), ['A', 'B', GLOVES, 'C', 'D']);
});

test('only items a player can build: artifacts are left out, a radiant counts as its base item (30/12/2026)', () => {
  const b = (...ids: string[]) => ids.sort().join('+');
  const [BT, STERAK, TITAN] = ['TFT_Item_Bloodthirster', 'TFT_Item_SteraksGage', 'TFT_Item_TitansResolve'];
  const RADIANT = 'DA_SteraksGageRadiant';
  // Yasuo: the radiant build leads each plain one until the radiant is counted as Sterak's
  const yasuo: ObservedUnitStats = {
    ...st(100, { [BT]: 60, [RADIANT]: 40, [STERAK]: 30, [TITAN]: 60 }),
    builds: new Map([[b(BT, RADIANT, TITAN), 40], [b(BT, STERAK, TITAN), 20]]),
  };
  assert.deepEqual([...observedUnitItems(yasuo)].sort(), [BT, STERAK, TITAN]);
  // Yone: his most common build holds an artifact
  const yone: ObservedUnitStats = {
    ...st(100, { DA_Artifact_InfinityForce: 40, [BT]: 50, [STERAK]: 45, [TITAN]: 20 }),
    builds: new Map([[b('DA_Artifact_InfinityForce', BT, STERAK), 40], [b(BT, STERAK, TITAN), 15]]),
  };
  assert.deepEqual(observedUnitItems(yone), [BT, STERAK, TITAN]);
  // The scroll comes with the trait on every Cổ Phong board: it stays
  const scroll = 'DA_Heavenscale19_HeavenlyPrayer';
  const lee: ObservedUnitStats = { ...st(100, { [scroll]: 60, [BT]: 50, [STERAK]: 45 }), builds: new Map([[b(scroll, BT, STERAK), 40]]) };
  assert.deepEqual(observedUnitItems(lee), [scroll, BT, STERAK]);
});

test('never more than 5 holders: a sixth swappable unit stays bare, the least itemized one (True Damage Senna, 30/12/2026)', () => {
  const full = (n: number) => ({ ...st(400, { A: 300, B: 280, C: 260 }), itemized: n });
  const swap = (n: number) => ({ ...st(200, { Sterak: 150, BT: 120, Titan: 100 }), itemized: n, builds: new Map([['BT+Sterak+Titan', 60]]) });
  const template = ['Senna', 'Yasuo', 'Akali', 'Amumu', 'Ekko', 'MissFortune'].map((champId, i) => ({ champId, row: 3, col: i, stars: 2 as const, items: [] }));
  const stats = new Map<string, ObservedUnitStats>([
    ['Senna', full(390)], ['Yasuo', full(380)], ['Akali', full(370)], ['Amumu', full(360)], ['Ekko', swap(170)], ['MissFortune', swap(150)],
  ]);
  const out = buildObservedLineup(template, stats, 400, 6, new Set(['Senna']));
  assert.deepEqual(out.filter((u) => u.items.length > 0).map((u) => u.champId).sort(), ['Akali', 'Amumu', 'Ekko', 'Senna', 'Yasuo']);
});
