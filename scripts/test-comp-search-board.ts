/**
 * The board a found row draws (comp-search-board.ts): what was asked for is always on the row.
 * Run: npm run test:comp-search-board
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { champById } from '../src/data/gameData';
import { defaultBoardUnits } from '../src/components/comps/comp-default-board';
import { answerQuery, parseCompQuery } from '../src/components/comps/comp-query';
import { compHits, compLexicon } from '../src/components/comps/comp-query-index';
import { MIN_BOARD_GAMES, searchRow } from '../src/components/comps/comp-search-board';
import type { BoardUnit, MetaComp } from '../src/types/tft';

const id = (nameEn: string) => {
  const c = [...champById.values()].find((x) => x.nameEn === nameEn);
  assert.ok(c, `no champion ${nameEn} this set`);
  return c.apiName;
};
const U = (nameEn: string, i: number): BoardUnit => ({ champId: id(nameEn), row: i % 4, col: i % 7, stars: 2, items: [] }) as BoardUnit;
const lineup = (names: string, games: number) => {
  const units = names.split(' ').map(id);
  return { units, stars: units.map(() => 2), games, avgPlace: 4 };
};

// Pentakill Mordekaiser as the site listed it on 27/12/2026, when the owner looked for Kayle
const morde = (level8: number, level9: number): MetaComp =>
  ({
    id: 'morde',
    name: 'Pentakill Mordekaiser',
    nameEn: 'Pentakill Mordekaiser',
    subtitle: '',
    tier: 'B',
    playstyle: 'Fast 8',
    difficulty: 'Trung bình',
    avgPlace: 4.39,
    top4Rate: 51.5,
    winRate: 13.8,
    pickRate: 4.9,
    tags: [],
    bestAugments: [],
    earlyUnits: [],
    carouselPriority: [],
    analysedBoards: 700,
    units: 'Yorick Mordekaiser Olaf Viego Karthus Garen Nidalee Mel Rell'.split(' ').map(U),
    levelBoards: [
      { level: 8, share: 30, games: 224, avgPlace: 6.4, variants: [lineup('Olaf Yorick Mordekaiser Viego Karthus Kayle Garen Gnar', level8)] },
      {
        level: 9,
        share: 57,
        games: 421,
        avgPlace: 3.9,
        variants: [lineup('Yorick Mordekaiser Olaf Viego Karthus Garen Nidalee Mel Rell', 54), lineup('Yorick Mordekaiser Olaf Viego Karthus Swain Kayle Nidalee Mel', level9)],
      },
    ],
  }) as unknown as MetaComp;

const row = (comp: MetaComp, q: string) => {
  const match = answerQuery([{ id: comp.id, hits: compHits(comp) }], parseCompQuery(q, compLexicon([comp])).needs).matches.get(comp.id);
  assert.ok(match, `"${q}" finds the comp`);
  return searchRow(comp, match)!;
};

test('a unit on the usual board: the row stays as it is, the unit is ringed', () => {
  const r = row(morde(16, 17), 'nidalee');
  assert.equal(r.board, undefined);
  assert.deepEqual(r.extras, []);
  assert.deepEqual([...r.asked], [id('Nidalee')]);
  assert.equal(r.openAt, undefined);
});

test('a unit on another board: the row draws the most played real one that has it, and the drawer opens there', () => {
  const at9 = row(morde(16, 17), 'kayle');
  assert.equal(at9.board?.level, 9);
  assert.ok(at9.board?.units.some((u) => u.champId === id('Kayle')));
  assert.deepEqual(at9.extras, []);
  assert.equal(at9.openAt?.tab, 9);
  assert.equal(row(morde(30, 17), 'kayle').board?.level, 8);
});

test('boards with too few games are never drawn: the unit stands beside the usual lineup', () => {
  const r = row(morde(MIN_BOARD_GAMES - 1, 4), 'kayle');
  assert.equal(r.board, undefined);
  assert.deepEqual(r.extras.map((e) => e.champId), [id('Kayle')]);
});

test('a flex unit counts by the boards of this server, not by the worldwide sample', () => {
  const few = {
    ...morde(3, 4),
    detailScope: 'GLOBAL',
    analysedBoards: 57,
    levelBoards: [{ level: 9, share: 100, games: 20, avgPlace: 4, variants: [lineup('Yorick Mordekaiser Olaf Viego Karthus Garen Nidalee Mel Rell', 16)] }],
    flexUnits: [{ champId: id('Kayle'), share: 30 }],
  } as unknown as MetaComp;
  assert.equal(compHits(few).get(`unit:${id('Kayle')}`)?.weak, true);
});

test('every unit a comp answers for is on its row, whatever kind of board it comes from', () => {
  for (const comp of [morde(16, 17), morde(3, 4), { ...morde(16, 17), playstyle: 'Slow Roll 6' } as MetaComp]) {
    const usual = defaultBoardUnits(comp).map((u) => u.champId);
    for (const [key, hit] of compHits(comp)) {
      if (!key.startsWith('unit:')) continue;
      const r = searchRow(comp, { rank: 0, keys: [key], hits: [hit], asked: 1, missing: [] })!;
      const shown = [...(r.board?.units.map((u) => u.champId) ?? usual), ...r.extras.map((e) => e.champId)];
      assert.ok(shown.includes(key.slice(5)), `${comp.playstyle}: ${key} is found but not on the row`);
    }
  }
});
