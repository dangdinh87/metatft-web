import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  augmentOwnerId,
  augmentsForComp,
  capAdditionsFromLevelBoards,
  carouselFromHolders,
  endLevelAdvice,
  isGeneratedGuideLine,
  starBreakpoints,
} from '../src/lib/comp-guide-facts';

test('star breakpoints: a star level that places clearly better, not one every board has', () => {
  const out = starBreakpoints({
    // K/DA Neeko, 08/12: Evelynn 3★ on 43% of boards, 2.94 vs 5.41 at 2★
    Evelynn: [{ stars: 1, rate: 3.4, avgPlace: 6.25 }, { stars: 2, rate: 53.6, avgPlace: 5.41 }, { stars: 3, rate: 43, avgPlace: 2.94 }],
    // 3★ on 88.6%: that is the comp itself, not a breakpoint; 2★ vs 1★ has too few 1★ boards
    Neeko: [{ stars: 1, rate: 1.5, avgPlace: 4.33 }, { stars: 2, rate: 9.9, avgPlace: 5.14 }, { stars: 3, rate: 88.6, avgPlace: 4.49 }],
    // 3★ too rare; 2★ vs 1★ is the breakpoint
    Leona: [{ stars: 1, rate: 51.9, avgPlace: 4.82 }, { stars: 2, rate: 48, avgPlace: 2.63 }, { stars: 3, rate: 0.1, avgPlace: 1 }],
    // gain under 0.8: not worth calling out
    Ekko: [{ stars: 1, rate: 15.4, avgPlace: 4.2 }, { stars: 2, rate: 77, avgPlace: 3.79 }],
  }, 1073);
  assert.deepEqual(out.map((b) => [b.champId, b.stars]), [['Evelynn', 3], ['Leona', 2]]);
  assert.equal(out[0].belowAvgPlace, 5.41);
  assert.deepEqual(starBreakpoints(undefined, 1000), []);
  // same rates on 20 boards: 3.4 boards of 3★ is not a sample
  assert.deepEqual(starBreakpoints({ X: [{ stars: 2, rate: 83, avgPlace: 5 }, { stars: 3, rate: 17, avgPlace: 2 }] }, 20), []);
  assert.deepEqual(starBreakpoints({ X: [{ stars: 2, rate: 83, avgPlace: 5 }, { stars: 3, rate: 17, avgPlace: 2 }] }, 0), []);
});

const lb = (level: number, share: number, avgPlace: number, variants: string[][] = [], games = 50) => ({
  level,
  share,
  games,
  avgPlace,
  variants: variants.map((units) => ({ units, stars: units.map(() => 2 as const), games: 5, avgPlace: 4 })),
});

test('end level: the most played level among the common ones, never a "best" level by avg place', () => {
  const out = endLevelAdvice([lb(7, 29.9, 5.78), lb(8, 36, 4.1), lb(9, 15.5, 3.2), lb(10, 4, 1.5)])!;
  assert.equal(out.common.level, 8);
  assert.deepEqual(Object.keys(out), ['common']);
  // a level with few boards is not compared
  assert.equal(endLevelAdvice([lb(8, 20, 4.1), lb(9, 30, 2.0, [], 8)])!.common.level, 8);
  assert.equal(endLevelAdvice([]), null);
});

test('cap units: only from higher-level lineups that extend this comp', () => {
  const lineup = ['A', 'B', 'C', 'D'];
  const out = capAdditionsFromLevelBoards(lineup, [
    lb(4, 30, 5, [['A', 'B', 'C', 'D']]),
    lb(5, 40, 4, [['A', 'B', 'C', 'D', 'Ahri'], ['A', 'B', 'C', 'X', 'Y']]), // second one is another board
    lb(6, 20, 3, [['A', 'B', 'C', 'D', 'Ahri', 'Rell']]),
  ]);
  assert.deepEqual(out, [{ champId: 'Ahri', level: 5 }, { champId: 'Rell', level: 6 }]);
  assert.deepEqual(capAdditionsFromLevelBoards(lineup, undefined), []);
});

test('carousel: components of the items the holders build, carry first', () => {
  const comp: Record<string, string[]> = { JG: ['Gloves', 'Rod'], Shojin: ['Sword', 'Tear'], Warmog: ['Belt', 'Belt'] };
  const out = carouselFromHolders(
    [
      { weight: 3, items: ['JG', 'Shojin'] },
      { weight: 2, items: ['Warmog'] },
    ],
    (id) => comp[id] ?? []
  );
  assert.deepEqual(out, ['Belt', 'Gloves', 'Rod', 'Sword']);
});

test('augments: listed picks, then augments of the comp\'s traits and units, never unrelated ones', () => {
  const traits = new Set(['DA_KDA19', 'DA_Pentakill19']);
  const units = new Set(['DA_Neeko19', 'DA_Elise19']);
  const allTraits = [...traits, 'DA_Jazz19', 'DA_Illbeats19'];
  const traitOf = (t: string) => allTraits.find((x) => x.toLowerCase() === t.toLowerCase());
  const owner = (id: string) =>
    augmentOwnerId(id, traitOf, (u) => (units.has(u) || u === 'DA_Sett19' ? u : undefined));
  assert.deepEqual(owner('DA_KDA19_StarPower'), { kind: 'trait', id: 'DA_KDA19' });
  assert.equal(owner('DA_19_AugmentedPower'), null);
  // Emblem augments of a trait: DA_19_<Trait>Circlet / Crown / PrismaticTour[Plus], case-insensitive trait id
  assert.deepEqual(owner('DA_19_KDACirclet'), { kind: 'trait', id: 'DA_KDA19' });
  assert.deepEqual(owner('DA_19_PentakillPrismaticTourPlus'), { kind: 'trait', id: 'DA_Pentakill19' });
  assert.deepEqual(owner('DA_19_IllBeatsCrown'), { kind: 'trait', id: 'DA_Illbeats19' });
  assert.equal(owner('DA_19_RareCollection'), null);
  const all = ['DA_KDA19_StarPower', 'DA_KDA19_RunningWild', 'DA_Jazz19_Solo', 'DA_Elise19_Bite', 'DA_Sett19_Pump', 'DA_19_Prism'];
  const out = augmentsForComp(['DA_19_Prism', 'DA_KDA19_StarPower', 'missing'], all, new Set(['DA_KDA19']), new Set(['DA_Elise19']), owner);
  assert.deepEqual(out.map((a) => [a.id, a.reason]), [
    ['DA_19_Prism', 'pick'],
    ['DA_KDA19_StarPower', 'pick'],
    ['DA_KDA19_RunningWild', 'trait'],
    ['DA_Elise19_Bite', 'unit'],
  ]);
  // A hero unit that only fills a slot brings no augment: Illbeats Draven was told to take Olaf's (26/12/2026)
  const filler = augmentsForComp([], all, new Set(['DA_KDA19']), new Set(), owner);
  assert.ok(filler.every((a) => a.reason === 'trait'));
});

test('generated guide lines are recognised', () => {
  assert.equal(isGeneratedGuideLine('Lên cấp: Cấp 4 @ 2-3, Cấp 5 @ 3-2'), true);
  assert.equal(isGeneratedGuideLine('Ưu tiên đồ: Găng Đấu Tập'), true);
  assert.equal(isGeneratedGuideLine('Giữ máu giai đoạn Stage 2–3 bằng khung EDM giá rẻ 2★.'), true);
  assert.equal(isGeneratedGuideLine('Đẩy nhịp kinh tế theo hướng Slow Roll 6 để hoàn thiện Renekton + Zac 2★.'), true);
  assert.equal(isGeneratedGuideLine('Execute your Fast 9 power spike to stabilize around Vladimir and Thresh.'), true);
  assert.equal(isGeneratedGuideLine('Cấp 9: bỏ Elise, vào Nunu'), false);
});

import { nextStage, planLevelSteps } from '../src/lib/comp-guide-facts';

test('level steps: the comp plan borrows template lines by level and reaches the level most games end at', () => {
  const tpl = [
    { stage: '2-1', levels: [3], gold: '10+', hp: '88+', action: 'no XP' },
    { stage: '3-2', levels: [5], gold: 'Roll >50', hp: '62+', action: 'slow roll' },
    { stage: '4-2', levels: [6, 7], gold: '20+', hp: '42+', action: 'level up' },
    { stage: '5-2', levels: [8], gold: 'Hold', hp: '28+', action: 'add 4-5 costs' },
  ];
  const plan = [{ lv: 4, stage: '2-3' }, { lv: 5, stage: '3-2' }, { lv: 6, stage: '4-2' }, { lv: 7, stage: '5-1' }];
  const out = planLevelSteps(plan, tpl, 8, (n) => `Lv ${n}`);
  assert.deepEqual(out.map((s) => [s.stage, s.levels[0], s.gold]), [
    ['2-3', 4, ''], ['3-2', 5, 'Roll >50'], ['4-2', 6, '20+'], ['5-1', 7, '20+'], ['5-2', 8, 'Hold'],
  ]);
  assert.equal(out[4].fromData, true);
  assert.equal(out[0].action, 'Lv 4');
  // plan already reaches it: unchanged
  assert.equal(planLevelSteps(plan, tpl, 7, String).length, 4);
  // template stage earlier than the plan's last step: the next round instead
  assert.equal(planLevelSteps([{ lv: 6, stage: '4-2' }, { lv: 7, stage: '5-3' }], tpl, 8, String).at(-1)!.stage, '5-4');
  assert.equal(planLevelSteps([{ lv: 6, stage: '4-2' }, { lv: 7, stage: '5-5' }], tpl, 8, String).at(-1)!.stage, '5-6');
  // plan stops 2 levels short: every level in between gets its template step, only the end one is "from data"
  const gap = planLevelSteps(plan.slice(0, 3), [...tpl, { stage: '5-5', levels: [9], gold: '40+', hp: '20+', action: 'lv 9' }], 8, String);
  assert.deepEqual(gap.map((s) => [s.stage, s.levels[0], !!s.fromData]), [
    ['2-3', 4, false], ['3-2', 5, false], ['4-2', 6, false], ['4-3', 7, false], ['5-2', 8, true],
  ]);
  // no plan: the template as is
  assert.equal(planLevelSteps([], tpl, null, String).length, 4);
  assert.equal(nextStage('3-7'), '4-1');
});

import { sameCompVariants } from '../src/lib/comp-guide-facts';

test('level variants: a lineup that swaps in 4+ units is another comp, a one-unit swap is the same board', () => {
  const base = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
  const v = [
    { units: base },
    { units: [...base.slice(0, 7), 'Jo', 'Kai'] },
    { units: [...base.slice(0, 8), 'Syndra'] },
    { units: ['A', 'B', 'C', 'W', 'X', 'Y', 'Z', 'Q', 'R'] },
  ];
  // 16/12/2026 Beach Pop Taliyah Lv 9: "+ Syndra" (one unit away) was a second, near-identical row
  assert.deepEqual(sameCompVariants(v).map((x) => x.units.at(-1)), ['I', 'Kai']);
  assert.deepEqual(sameCompVariants([]), []);
});

import { computeLevelBoards } from '../src/lib/clustering/level-boards';

/** Pentakill Rock Kayle, Lv 9 (VN2 09/12): the most played board has Kayle; a rarer, luckier one does not */
function kayleBoards() {
  const core = ['Kayle', 'Olaf', 'Kennen', 'Sett', 'Mordekaiser', 'Yorick', 'Karthus', 'Poppy'];
  const withKayle = [...core, 'Ahri'];
  // 4 units away from withKayle: no Kayle, no Olaf, no Kennen, no Sett
  const without = ['Mordekaiser', 'Yorick', 'Karthus', 'Poppy', 'Ahri', 'Jhin', 'Vladimir', 'Thresh', 'Galio'];
  const b = (ids: string[], placement: number) => ({ level: 9, placement, units: ids.map((champId) => ({ champId, stars: 2 })) });
  return [
    ...Array.from({ length: 180 }, (_, i) => b(withKayle, 3 + (i % 4))), // avg 4.5
    ...Array.from({ length: 55 }, (_, i) => b(without, 1 + (i % 3))), // avg 2.0
  ];
}

/** Games-weighted share of the shown boards that hold every named unit */
function namedShare(shown: Array<{ units: string[]; games: number }>, named: string[]): number {
  const total = shown.reduce((s, v) => s + v.games, 0);
  return total ? shown.filter((v) => named.every((id) => v.units.includes(id))).reduce((s, v) => s + v.games, 0) / total : 0;
}

test('level boards keep the most played lineup first; the comp\'s named unit is on ≥ 80% of the shown boards (P2-5)', () => {
  const lv9 = computeLevelBoards(kayleBoards()).find((l) => l.level === 9)!;
  // The luckier board (Jhin on 23% of the boards, no Kayle on 77%) is out from the start (standsForComp, 30/12/2026)
  assert.deepEqual(lv9.variants.map((v) => v.games), [180]);
  const shown = sameCompVariants(lv9.variants);
  assert.deepEqual(shown.map((v) => v.games), [180]);
  assert.ok(namedShare(shown, ['Kayle']) >= 0.8);
  // A payload stored before the fix (ordered by avg place) gives the same answer
  const luckier = { ...lv9.variants[0], units: ['Mordekaiser', 'Yorick', 'Karthus', 'Poppy', 'Ahri', 'Jhin', 'Vladimir', 'Thresh', 'Galio'], games: 55, avgPlace: 2 };
  const old = [luckier, ...lv9.variants];
  assert.equal(old[0].games, 55);
  assert.deepEqual(sameCompVariants(old).map((v) => v.games), [180]);
  assert.ok(namedShare(sameCompVariants(old, ['Kayle']), ['Kayle']) >= 0.8);
});

test('with the comp\'s named units, the reference is the most played board that has them', () => {
  const v = [
    { units: ['A', 'B', 'C', 'D', 'X', 'Y'], games: 90 },
    { units: ['A', 'B', 'C', 'D', 'Kayle', 'W'], games: 60 },
    { units: ['A', 'B', 'C', 'D', 'Z', 'V'], games: 30 },
  ];
  // Without names: the 90-game board leads; the others are 2 swaps away (a real variant, not 1, not 4+) so they stay
  assert.deepEqual(sameCompVariants(v).map((x) => x.games), [90, 60, 30]);
  // Named after Kayle: only boards with Kayle
  const shown = sameCompVariants(v, ['Kayle']);
  assert.deepEqual(shown.map((x) => x.games), [60]);
  assert.ok(namedShare(shown, ['Kayle']) >= 0.8);
  // Nobody plays the named unit at this level: the most played board as before
  assert.deepEqual(sameCompVariants(v, ['Zed']).map((x) => x.games), [90, 60, 30]);
});

test('a level whose most played lineups all lack the named unit still shows the comp\'s own board', () => {
  const b = (ids: string[], placement: number) => ({ level: 8, placement, units: ids.map((champId) => ({ champId, stars: 2 })) });
  const boards = [
    ...Array.from({ length: 50 }, () => b(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 4)),
    ...Array.from({ length: 40 }, () => b(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'I'], 4)),
    ...Array.from({ length: 20 }, () => b(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'Kayle'], 4)),
  ];
  const lv8 = computeLevelBoards(boards, new Set(['Kayle'])).find((l) => l.level === 8)!;
  assert.deepEqual(lv8.variants.map((v) => v.games), [50, 20]);
  assert.ok(namedShare(sameCompVariants(lv8.variants, ['Kayle']), ['Kayle']) >= 0.8);
});

test('a late level where no lineup repeats gets its typical board, as many units as boards there hold (Lv 10, 18/12)', () => {
  const core = ['Malzahar', 'Alune', 'DrMundo', 'Leona', 'KSante', 'Garen', 'Ekko', 'BaronNashor'];
  const extras = ['Ahri', 'Nidalee', 'Rakan', 'Braum', 'Lux', 'Neeko', 'Amumu', 'Viego', 'Sona'];
  // 9 level-10 boards, each the core + two different extras: no exact lineup twice
  const boards = Array.from({ length: 9 }, (_, i) => ({
    level: 10,
    placement: 1 + (i % 3),
    units: [...core, extras[i], extras[(i + 1) % 9]].map((champId) => ({ champId, stars: 2 })),
  }));
  const lv10 = computeLevelBoards(boards, new Set(['Malzahar'])).find((l) => l.level === 10)!;
  assert.equal(lv10.variants.length, 1);
  const v = lv10.variants[0];
  assert.equal(v.typical, true);
  assert.equal(v.units.length, 10);
  for (const id of core) assert.ok(v.units.includes(id), id);
  assert.equal(v.games, 9);
  // a level whose lineups do repeat keeps its real variants, no typical board
  const lv9 = computeLevelBoards(kayleBoards()).find((l) => l.level === 9)!;
  assert.ok(lv9.variants.every((x) => !x.typical));
});

import { dropForeignLevelLineups, isOwnLineup } from '../src/lib/clustering/level-boards';
import { observedLevels } from '../src/components/comps/level-tab-stats';

test('a level lists only the comp\'s own lineups; another comp\'s boards in its cluster fall to the typical board (20/12)', () => {
  // Ngoại Đạo Qiyana VN2 20/12: Cấp 9 led with an R&B board (2 of 9 units shared) that matched the old template
  const main = ['Aurora', 'Graves', 'Qiyana', 'Evelynn', 'Pyke', 'Ekko', 'Gragas', 'Kennen', 'KSante'];
  const rnb = ['Aurora', 'Pyke', 'Locke', 'Alistar', 'Swain', 'Galio', 'Bard', 'Mel'];
  const b = (ids: string[], placement: number) => ({ level: 9, placement, units: ids.map((champId) => ({ champId, stars: 2 })) });
  const own = (i: number) => [...main.slice(0, 8), ['Zac', 'Leona', 'Vi', 'Taric', 'Sona'][i % 5], ['Lux', 'Neeko'][i % 2]];
  const boards = [
    ...Array.from({ length: 31 }, () => b(rnb, 3)),
    ...Array.from({ length: 10 }, (_, i) => b(own(i), 4)),
  ];
  const before = computeLevelBoards(boards, new Set(['Qiyana'])).find((l) => l.level === 9)!;
  assert.deepEqual(before.variants[0].units.slice().sort(), rnb.slice().sort(), 'without the main board the R&B lineup leads');
  const lv9 = computeLevelBoards(boards, new Set(['Qiyana']), new Set(main)).find((l) => l.level === 9)!;
  assert.equal(lv9.games, 41, 'the level still counts every board of the comp');
  assert.ok(lv9.variants.length > 0);
  for (const v of lv9.variants) {
    assert.ok(v.units.includes('Qiyana'), v.units.join(' '));
    assert.ok(!v.units.includes('Alistar'));
  }
  assert.equal(lv9.variants[0].typical, true);
  assert.equal(lv9.variants[0].games, 10);
});

test('stored level boards drop another comp\'s lineups at read time; untouched payloads stay the same object', () => {
  const main = ['Jinx', 'Shyvana', 'Yuumi', 'Mel', 'Lucian', 'Galio', 'Annie', 'Braum', 'Smeech'].map((champId) => ({ champId }));
  const jinx = { units: main.map((u) => u.champId), stars: [2, 2, 2, 2, 2, 2, 2, 2, 1] as Array<1 | 2 | 3>, games: 90, avgPlace: 3.6 };
  const noJinx = { units: ['Lucian', 'Galio', 'Yuumi', 'Smeech', 'Illaoi', 'KSante', 'Leona', 'Ahri', 'Garen'], stars: [2, 2, 2, 1, 2, 2, 2, 2, 2] as Array<1 | 2 | 3>, games: 28, avgPlace: 2.9 };
  const lbs = [
    { level: 8, share: 40, games: 120, avgPlace: 4.6, variants: [jinx] },
    { level: 9, share: 30, games: 90, avgPlace: 3.4, variants: [jinx, noJinx] },
    { level: 10, share: 5, games: 15, avgPlace: 1.9, variants: [noJinx] },
  ];
  const out = dropForeignLevelLineups(lbs, main)!;
  // every level keeps its numbers (end-level badge), a level with no own lineup has no variant (no tab)
  assert.deepEqual(out.map((l) => [l.level, l.share, l.variants.length]), [[8, 40, 1], [9, 30, 1], [10, 5, 0]]);
  assert.deepEqual(out[1].variants.map((v) => v.games), [90]);
  assert.deepEqual(observedLevels(out).map((l) => l.level), [8, 9]);
  assert.equal(out[0], lbs[0]);
  const clean = lbs.slice(0, 1);
  assert.equal(dropForeignLevelLineups(clean, main), clean);
  assert.equal(isOwnLineup(['A', 'B'], new Set()), true);
});

import { unitPresenceMap } from '../src/lib/comp-guide-facts';

test('a star breakpoint counts the unit\'s own boards and names a unit on the board (20/12)', () => {
  // Cổ Điển Jhin VN2 20/12: Rell on ~3% of 900 boards, 2★ on 44% of those (~12 boards) read as 44% of all 900
  const rates = {
    Rell: [{ stars: 1, rate: 55.6, avgPlace: 6.1 }, { stars: 2, rate: 44.4, avgPlace: 3.2 }],
    Jhin: [{ stars: 1, rate: 10.7, avgPlace: 6.58 }, { stars: 2, rate: 89.3, avgPlace: 4.02 }],
    Renekton: [{ stars: 2, rate: 62.7, avgPlace: 5.86 }, { stars: 3, rate: 37.3, avgPlace: 4.27 }],
  };
  const old = starBreakpoints(rates, 900, 4).map((b) => b.champId).sort();
  assert.deepEqual(old, ['Jhin', 'Rell', 'Renekton'], 'the old reading lists the rare and the off-board unit');
  const presence = unitPresenceMap({ coreUnits: [{ champId: 'Jhin', share: 100 }], flexUnits: [{ champId: 'Renekton', share: 16 }] });
  const out = starBreakpoints(rates, 900, 4, { presence, onBoard: new Set(['Jhin', 'Rell']) });
  assert.deepEqual(out.map((b) => b.champId), ['Jhin']);
  assert.equal(out[0].gameShare, 89.3);
  // Renekton on the board but on 16% of boards: 37.3% of 144 = 54 boards, enough
  const withRen = starBreakpoints(rates, 900, 4, { presence, onBoard: new Set(['Jhin', 'Renekton']) });
  assert.deepEqual(withRen.map((b) => b.champId).sort(), ['Jhin', 'Renekton']);
  assert.equal(withRen.find((b) => b.champId === 'Renekton')!.gameShare, 6);
});
