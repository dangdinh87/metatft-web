/** The shown lineup is a board players really had (real-board.ts). Run: npm run test:real-board */
import test from 'node:test';
import assert from 'node:assert/strict';
import { alignLineupWithPresence } from '../src/lib/clustering/lineup-presence-align';
import { pickRealBoard, toBoard } from '../src/lib/clustering/real-board';
import { computeLevelBoards, standsForComp } from '../src/lib/clustering/level-boards';
import { placeVariant } from '../src/components/comps/comp-lineup';
import { observedLevels, openingLevel } from '../src/components/comps/level-tab-stats';
import { namesAbsentUnit } from '../src/lib/clustering/stale-seed-identity';
import type { LevelBoardStat, LevelBoardVariant } from '../src/lib/clustering/level-boards';
import type { BoardUnit, MetaComp } from '../src/types/tft';

const id = (n: string) => `DA_${n}19`;
const u = (n: string, i: number, stars: 1 | 2 | 3 = 2, items: string[] = []): BoardUnit => ({
  champId: id(n), row: Math.floor(i / 7), col: i % 7, stars, items,
});
const v = (names: string, games: number, extra: Partial<LevelBoardVariant> = {}): LevelBoardVariant => {
  const units = names.split(' ').map(id);
  return { units, stars: units.map(() => 2 as const), games, avgPlace: 3, ...extra };
};
const lv = (level: number, games: number, ...variants: LevelBoardVariant[]): LevelBoardStat => ({ level, games, share: 30, avgPlace: 3, variants });
const names = (c: MetaComp) => c.units.map((x) => x.champId.replace(/^DA_|19$/g, '')).sort().join(' ');
const B3 = ['a', 'b', 'c'];

const QIYANA8 = 'Aurora Graves Evelynn Qiyana Ekko Gragas Kennen KSante';
/** VN2 23/12/2026 as served: Alistar on the row, K'Sante on the Cấp 9 tab */
const qiyana = {
  id: 's19-renegade19-juggernaut19-graves19', name: 'Ngoại Đạo Qiyana', nameEn: 'Renegade Qiyana',
  units: [u('Aurora', 22, 2, B3), u('Graves', 21, 2, B3), u('Qiyana', 0, 3, B3), u('Evelynn', 14, 3, B3), u('Pyke', 16, 1, B3),
    u('Ekko', 6), u('Gragas', 1, 3, B3), u('Kennen', 13), u('Alistar', 5, 2, B3)],
  coreUnits: 'Evelynn Qiyana Ekko Gragas Graves Aurora Kennen'.split(' ').map((n) => ({ champId: id(n), share: 95 })),
  flexUnits: [{ champId: id('KSante'), share: 48.3 }, { champId: id('Pyke'), share: 35.6 }, { champId: id('Leona'), share: 31.7 }],
  levelBoards: [lv(8, 124, v(QIYANA8, 36)), lv(9, 204, v(`${QIYANA8} Pyke`, 14))],
  starRates: {}, bisDeltas: {}, analysedBoards: 531,
} as unknown as MetaComp;

test('the row shows the board of the tab the drawer opens on, not a unit-by-unit mix', () => {
  const out = alignLineupWithPresence(qiyana);
  assert.equal(names(out), `${QIYANA8} Pyke`.split(' ').sort().join(' '));
  assert.deepEqual(out.units.find((x) => x.champId === id('KSante')), { ...u('KSante', 5) }, 'takes the hex that got free, no items');
  assert.deepEqual(out.units.find((x) => x.champId === id('Qiyana'))?.items, B3, 'kept units keep their build');
  assert.equal(out.coreUnits, qiyana.coreUnits);
  assert.equal(alignLineupWithPresence(out), out, 'already aligned: same object');
});

test('a seed name nobody plays holds nothing back; shares counted around that wrong carry are dropped', () => {
  const main = 'Yuumi Galio Lucian KSante Illaoi Leona Ahri Garen';
  const encore = {
    ...qiyana, id: 's19-encore19-heartsteel19-ezreal19', name: 'Encore Ezreal', nameEn: 'Encore Ezreal',
    units: [u('Ezreal', 21, 3, B3), ...'Lucian KSante Galio Yuumi Sett Illaoi'.split(' ').map((n, i) => u(n, i))],
    coreUnits: [{ champId: id('Ezreal'), share: 100 }, { champId: id('Sett'), share: 85.7 }], flexUnits: [],
    levelBoards: [lv(8, 457, v(main, 412), v('Lucian Yuumi Galio KSante Sett Ezreal Jhin Nasus', 5)), lv(9, 377, v(`${main} Smeech`, 184))],
    bisDeltas: { [id('Ahri')]: [{ items: B3, games: 284, avgPlace: 4, placeDelta: 0 }], [id('Leona')]: [{ items: B3, games: 24, avgPlace: 4, placeDelta: 0 }] },
    analysedBoards: 2439, playstyle: 'Slow Roll 6', difficulty: 'Dễ', tags: ['Slow Roll 6', 'S'],
    earlyUnits: [id('Ezreal'), id('Lucian')], guide: ['Roll Ezreal 3 sao ở cấp 6'],
  } as unknown as MetaComp;
  const out = alignLineupWithPresence(encore);
  assert.equal(names(out), main.split(' ').sort().join(' '));
  assert.deepEqual(out.units.find((x) => x.champId === id('Ahri'))?.items, B3, 'a real holder joins with its build');
  assert.deepEqual(out.units.find((x) => x.champId === id('Leona'))?.items, [], '24 of 2,439 boards is not a build');
  assert.equal(out.coreUnits, undefined);
  // Nothing on the row says Ezreal reroll any more (stale-seed-identity.ts)
  assert.equal(out.playstyle, 'Fast 8');
  assert.deepEqual(out.tags, ['Fast 8', 'S']);
  assert.deepEqual(out.earlyUnits, [id('Lucian')]);
  assert.deepEqual(out.guide, []);
});

test('chance lineups are not a reference: too few games, typical boards, levels under 7', () => {
  assert.equal(pickRealBoard([lv(9, 100, v('A B C', 9))]), undefined);
  assert.equal(pickRealBoard([lv(8, 100, v('A B C', 60, { typical: true }))]), undefined);
  assert.equal(pickRealBoard([lv(6, 100, v('A B C', 60))]), undefined);
});

test('the most played level leads; when its boards are chance, the most repeated board of another level', () => {
  const l8 = v('A B C', 30);
  const l9 = v('A B C D', 12);
  assert.equal(pickRealBoard([lv(8, 50, l8), lv(9, 80, l9)]), l9);
  assert.equal(pickRealBoard([lv(8, 50, l8), lv(9, 80, v('A B C D', 5))]), l8);
  // a named unit that is on a repeated board has to be on the reference; the hero of a hero comp always
  assert.equal(pickRealBoard([lv(8, 50, l8), lv(9, 80, l9)], [id('A'), id('Z')]), l9);
  assert.equal(pickRealBoard([lv(9, 80, v('B C D', 40), l9)], [id('A')]), l9);
  assert.equal(pickRealBoard([lv(9, 80, l9)], [], [id('Z')]), undefined);
});

test('thin comp: the row is the lineup of the tab the drawer opens on', () => {
  const l8 = v(QIYANA8, 4);
  const thin = { ...qiyana, coreUnits: qiyana.coreUnits?.slice(0, 5), levelBoards: [lv(8, 9, l8), lv(9, 8, v(`${QIYANA8} Pyke`, 3))] } as MetaComp;
  const row = alignLineupWithPresence(thin);
  assert.equal(names(row), QIYANA8.split(' ').sort().join(' '));
  assert.equal(openingLevel(observedLevels(row.levelBoards), row.units), 8);
});

test('thin comp: a chance lineup without a core unit does not replace the row', () => {
  const thin = { ...qiyana, levelBoards: [lv(9, 9, v('Aurora Graves Evelynn Ekko Gragas Kennen KSante Pyke Leona', 3))] } as MetaComp;
  assert.ok(alignLineupWithPresence(thin).units.some((x) => x.champId === id('Qiyana')));
});

test('the drawer opens on the level that has the row, else on the most played one', () => {
  const levels = [{ ...lv(7, 78, v('A B C', 15)), share: 36.8 }, { ...lv(8, 88, v('A B D', 3)), share: 41.5 }];
  const row = (s: string) => s.split(' ').map((n) => ({ champId: id(n) }));
  assert.equal(openingLevel(levels, row('A B C')), 7);
  assert.equal(openingLevel(levels, row('X Y Z')), 8);
  assert.equal(openingLevel([], row('A')), undefined);
});

test('a second champion of the name that left the board is noticed', () => {
  const units = [u('Xayah', 0)];
  assert.equal(namesAbsentUnit({ name: 'Cổ Phong Xayah Nunu & Willump', units }), true);
  assert.equal(namesAbsentUnit({ name: 'Cổ Phong Xayah', units }), false);
});

test('toBoard never puts two units on one hex', () => {
  const out = toBoard([u('A', 0), u('B', 1)], 'A C D E'.split(' ').map(id), (champId, s) => ({ champId, ...s, stars: 2 as const, items: [] }));
  assert.equal(new Set(out.map((x) => `${x.row}:${x.col}`)).size, 4);
});

test('the tab with the row\'s own lineup shows the row\'s stars; another lineup shows its own', () => {
  const row = alignLineupWithPresence(qiyana);
  const stars = (b: BoardUnit[]) => Object.fromEntries(b.map((x) => [x.champId, x.stars]));
  const three = (x: LevelBoardVariant) => ({ ...x, stars: x.units.map(() => 3 as const) });
  assert.deepEqual(stars(placeVariant(row, three(v(`${QIYANA8} Pyke`, 59)))), stars(row.units));
  assert.equal(stars(placeVariant(row, three(v(QIYANA8, 36))))[id('Ekko')], 3);
  assert.equal(stars(placeVariant(row, three(v(QIYANA8, 14))))[id('Ekko')], 2, '14 boards are chance');
});

/** VN2 Beach Pop Taliyah 30/12/2026: % of the comp's boards fielding each unit */
const TALIYAH = new Map(Object.entries({
  Taliyah: 100, Zac: 100, Taric: 93, Yuumi: 74, Renekton: 61, Graves: 53, Braum: 46, Syndra: 39, Zoe: 32, Illaoi: 31, Yorick: 26, Annie: 25, Vi: 25, Mel: 13,
}).map(([n, share]) => [id(n), share / 100]));

test('a repeated lineup with a unit few boards field does not stand for the comp (Taliyah with Mel, 30/12/2026)', () => {
  const rigid = 'Taliyah Zac Taric Yuumi Braum Yorick Annie Vi Mel'.split(' ').map(id);
  const usual = 'Taliyah Zac Taric Yuumi Renekton Graves Braum Syndra Zoe'.split(' ').map(id);
  assert.equal(standsForComp(rigid, TALIYAH), false, 'Mel 13% while Renekton 61% is left out');
  assert.equal(standsForComp(usual, TALIYAH), true);
  // A last slot every board fills differently: nobody left out is clearly more common, so the lineup stays
  const loose = new Map([['A', 1], ['B', 0.95], ['C', 0.2], ['D', 0.25], ['E', 0.22]]);
  assert.equal(standsForComp(['A', 'B', 'C'], loose), true);
});

test('the row follows the units most boards field, not the version with most identical boards (30/12/2026)', () => {
  const b = (list: string) => ({ level: 9, placement: 4, units: list.split(' ').map((n) => ({ champId: id(n), stars: 2 })) });
  const core = 'Taliyah Zac Taric Yuumi';
  const boards = [
    ...Array.from({ length: 12 }, () => b(`${core} Braum Yorick Annie Vi Mel`)), // rigid: 12 identical boards
    ...Array.from({ length: 11 }, () => b(`${core} Renekton Graves Braum Syndra Zoe`)),
    // the same version with one or two units swapped: each a lineup of its own
    ...['Illaoi Syndra Leona', 'Illaoi Syndra Rell', 'Zoe Illaoi Leona', 'Zoe Illaoi Rell', 'Syndra Leona Rell', 'Zoe Leona Rell', 'Syndra Garen Rell', 'Zoe Garen Rell',
      'Illaoi Garen Rell', 'Illaoi Garen Leona', 'Syndra Garen Leona', 'Zoe Garen Leona', 'Illaoi Leona Rell', 'Syndra Zoe Leona', 'Syndra Zoe Rell', 'Syndra Illaoi Garen',
    ].flatMap((x) => [b(`${core} Renekton Graves ${x}`), b(`${core} Renekton Graves ${x}`)]),
  ];
  const [lv9] = computeLevelBoards(boards);
  assert.ok(lv9.variants.length > 0 && !lv9.variants.some((x) => x.units.includes(id('Mel'))));
  const shown = pickRealBoard([lv9], [id('Taliyah')])!;
  for (const n of ['Renekton', 'Graves']) assert.ok(shown.units.includes(id(n)), n);
});

test('two versions seen equally often: the one whose units more boards field comes first (Zeri: Rell, not Gragas, 30/12/2026)', () => {
  const b = (list: string) => ({ level: 9, placement: 4, units: list.split(' ').map((n) => ({ champId: id(n), stars: 2 })) });
  const core = 'Zeri Vi Jax Leona Galio Bard Nunu DrMundo';
  const boards = [
    ...Array.from({ length: 9 }, () => b(`${core} Gragas`)),
    ...Array.from({ length: 9 }, () => b(`${core} Rell`)),
    ...Array.from({ length: 2 }, () => b(`${core} Rell Smeech`)),
  ];
  assert.ok(computeLevelBoards(boards)[0].variants[0].units.includes(id('Rell')));
});
