/** Unit tests for read-time variant merging + the rare-comp S/A floor. Run: npm run test:archetype-merge */
import test from 'node:test';
import assert from 'node:assert/strict';
import { championToken } from '../src/lib/consensus/external-tier-sources';
import {
  capRareTopTiers,
  fillSecondTier,
  fillTopTier,
  isRareComp,
  lineupCosine,
  mergeArchetypeVariants,
  mergeSameLineupComps,
  RARE_TIER_RULES,
  SAME_CARRY_PRESENCE_COSINE,
  type ArchetypeFrame,
} from '../src/lib/consensus/archetype-merge';
import { scoreSplus } from '../src/lib/consensus/consensus-splus-scoring';
import { findCompOrMergeHome } from '../src/lib/comp-merge-home';
import type { MetaComp, TierRank } from '../src/types/tft';

const JINX = ['Jinx', 'Aurora', 'Shyvana', 'Gwen', 'Elise', 'Annie', 'Tibbers', 'Leona', 'MissFortune'];
const AHRI = ['Ahri', 'Alune', 'Garen', 'Leona', 'KSante', 'Malzahar', 'Viego', 'Yone'];
const DAMAGE = ['TFT_Item_GuinsoosRageblade', 'TFT_Item_InfinityEdge', 'TFT_Item_LastWhisper'];

/** A comp whose carry (the unit holding three damage items) is `carry` */
function comp(id: string, champs: string[], carry: string, over: Partial<MetaComp> = {}): MetaComp {
  return {
    id,
    name: id,
    subtitle: '',
    tier: 'B',
    playstyle: 'Fast 8',
    difficulty: 'Trung bình',
    avgPlace: 4.5,
    top4Rate: 50,
    winRate: 12,
    pickRate: 1,
    gamesSampled: 1000,
    placeHist: [12, 13, 12, 13, 12, 13, 12, 13],
    units: champs.map((c, i) => ({ champId: `DA_${c}19`, row: 0, col: i % 7, stars: 2, items: c === carry ? DAMAGE : [] })),
    ...over,
  } as MetaComp;
}

const frame = (title: string, champs: string[]): ArchetypeFrame => ({ title, units: champs.map(championToken) });
const rankTier = (avg: number): TierRank => (avg <= 4.2 ? 'A' : avg <= 4.5 ? 'B' : 'C');

test('variants of one archetype with the same carry fold into the biggest; numbers are games-weighted', () => {
  const big = comp('jinx-briar', JINX, 'Jinx', { gamesSampled: 3000, avgPlace: 4.6, top4Rate: 48, pickRate: 1.3 });
  const small = comp('jinx-shyvana', [...JINX.slice(0, 8), 'Vi'], 'Jinx', {
    gamesSampled: 1000,
    avgPlace: 4.2,
    top4Rate: 56,
    pickRate: 0.13,
    tier: 'A',
    placeHist: [20, 15, 12, 9, 12, 12, 10, 10],
  });
  const out = mergeArchetypeVariants([big, small], [frame('Ionic Spark', JINX)], rankTier);
  assert.equal(out.length, 1);
  const m = out[0];
  assert.equal(m.id, 'jinx-briar');
  assert.deepEqual(m.mergedIds, ['jinx-shyvana']);
  assert.equal(m.gamesSampled, 4000);
  assert.equal(m.avgPlace, 4.5); // (4.6·3000 + 4.2·1000) / 4000
  assert.equal(m.top4Rate, 50);
  assert.equal(m.pickRate, 1.43);
  assert.equal(m.tier, 'B');
  assert.equal(m.placeHist?.[0], 14); // (12·3000 + 20·1000) / 4000
});

test('same Academy comp but a different carry stays a separate comp (Ahri vs Malzahar)', () => {
  const ahri = comp('heartsteel-ahri', AHRI, 'Ahri', { gamesSampled: 5000 });
  const malz = comp('malzahar-braum', [...AHRI.slice(0, 6), 'Braum', 'Lux'], 'Malzahar');
  const out = mergeArchetypeVariants([ahri, malz], [frame('Ahri Alune', AHRI)], rankTier);
  assert.equal(out.length, 2);
  assert.equal(out[0].mergedIds, undefined);
});

test('same carry but lineups too far apart, curated comps and no frames: nothing folds', () => {
  const a = comp('a', JINX, 'Jinx', { gamesSampled: 5000 });
  const far = comp('far', ['Jinx', 'Aurora', 'Shyvana', 'Gwen', 'Elise', 'Vi', 'Zeri', 'Bard', 'Smeech'], 'Jinx');
  assert.equal(mergeArchetypeVariants([a, far], [frame('Ionic Spark', JINX)], rankTier).length, 2);
  const curated = comp('cur', JINX, 'Jinx', { curated: true, tier: 'S+' });
  assert.equal(mergeArchetypeVariants([a, curated], [frame('Ionic Spark', JINX)], rankTier).length, 2);
  assert.equal(mergeArchetypeVariants([a, comp('b', JINX, 'Jinx')], [], rankTier).length, 2);
  assert.equal(mergeArchetypeVariants([a, comp('b', JINX, 'Jinx')], undefined, rankTier).length, 2);
});

test('variants of one frame and carry fold whatever their placement gap: the finished and the half-built boards of one comp (19/12/2026)', () => {
  // The seed row reads winners only (GLOBAL "Phi Thường Malzahar Ahri" 3.74, 2,102 games)…
  const finished = comp('malzahar-ahri', AHRI, 'Ahri', { gamesSampled: 2102, avgPlace: 3.74, top4Rate: 62, pickRate: 0.76 });
  // …and the same comp rolled short sits 1.2 places away in a row of its own ("Heartsteel Ahri" 4.93, 5,572 games)
  const short = comp('heartsteel-ahri', [...AHRI.slice(0, 7), 'DrMundo'], 'Ahri', { gamesSampled: 5572, avgPlace: 4.93, top4Rate: 41.6, pickRate: 1.91 });
  const out = mergeArchetypeVariants([finished, short], [frame('Ahri Alune', AHRI)], rankTier);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'heartsteel-ahri');
  assert.deepEqual(out[0].mergedIds, ['malzahar-ahri']);
  assert.equal(out[0].avgPlace, 4.6); // (3.74 × 2102 + 4.93 × 5572) / 7674, MetaTFT's one cluster: 4.42
  assert.equal(out[0].gamesSampled, 7674);
  // The old bound (1 place, 12/12–19/12/2026) can still be replayed by the audit script
  assert.equal(mergeArchetypeVariants([finished, short], [frame('Ahri Alune', AHRI)], rankTier, 1).length, 2);
});

test('a folded id resolves to the comp it went into', () => {
  const list = [{ id: 'home', mergedIds: ['v1', 'v2'] }, { id: 'other' }];
  assert.equal(findCompOrMergeHome(list, 'v2')?.id, 'home');
  assert.equal(findCompOrMergeHome(list, 'other')?.id, 'other');
  assert.equal(findCompOrMergeHome(list, 'gone'), undefined);
});

test('S/A need ≥1% of boards (19/12/2026: every S/A row under 1% sat 0.3–0.6 better than MetaTFT); other sites never lift a rare comp', () => {
  assert.equal(RARE_TIER_RULES.minPickTop, 1);
  const out = capRareTopTiers([
    comp('common', JINX, 'Jinx', { tier: 'S', pickRate: 2.1 }),
    comp('one', JINX, 'Jinx', { tier: 'S', pickRate: 1.0 }),
    comp('rare', JINX, 'Jinx', { tier: 'S', pickRate: 0.32 }),
    // Listed (≥ 0.5%) but too thin for a letter: VN2 Cổ Phong Xayah Janna 0.78% read A at 4.25, MetaTFT 4.85
    comp('thin', JINX, 'Jinx', { tier: 'A', pickRate: 0.78 }),
    comp('curated', JINX, 'Jinx', { tier: 'S+', curated: true, pickRate: 0.1 }),
    comp('low-b', JINX, 'Jinx', { tier: 'C', pickRate: 0.1 }),
  ]);
  assert.deepEqual(
    out.map((c) => `${c.id}:${c.tier}`),
    ['common:S', 'one:S', 'rare:B', 'thin:B', 'curated:S+', 'low-b:C']
  );
});

test('rare = under 0.5% of boards, with games; owner-picked and unobserved comps are never rare', () => {
  assert.equal(isRareComp(comp('r', JINX, 'Jinx', { pickRate: 0.26 })), true);
  assert.equal(isRareComp(comp('p', JINX, 'Jinx', { pickRate: 0.5 })), false);
  // The S / A floor is the same rule with its own bar
  assert.equal(isRareComp(comp('t', JINX, 'Jinx', { pickRate: 0.78 }), RARE_TIER_RULES.minPickTop), true);
  assert.equal(isRareComp(comp('o', JINX, 'Jinx', { pickRate: 1 }), RARE_TIER_RULES.minPickTop), false);
  assert.equal(isRareComp(comp('c', JINX, 'Jinx', { pickRate: 0.1, curated: true })), false);
  assert.equal(isRareComp(comp('g', JINX, 'Jinx', { pickRate: 0, gamesSampled: 0 })), false);
});

test('fewer than 5 comps in S+/S: the best solid A comps with enough games move up to S', () => {
  const byAvg = (c: MetaComp) => c.avgPlace;
  const out = fillTopTier(
    [
      comp('jhin', JINX, 'Jinx', { tier: 'S+', avgPlace: 3.9, consensusPick: true }),
      comp('kayle', JINX, 'Jinx', { tier: 'S+', avgPlace: 3.88, consensusPick: true }),
      comp('qiyana', JINX, 'Jinx', { tier: 'S', avgPlace: 3.81 }),
      comp('vayne', JINX, 'Jinx', { tier: 'A', avgPlace: 4.25 }),
      comp('locke', JINX, 'Jinx', { tier: 'A', avgPlace: 4.23 }),
      comp('third-a', JINX, 'Jinx', { tier: 'A', avgPlace: 4.24 }),
      comp('thin', JINX, 'Jinx', { tier: 'A', avgPlace: 4.1, gamesSampled: 60 }),
      comp('rare', JINX, 'Jinx', { tier: 'B', avgPlace: 3.22, pickRate: 0.32 }),
    ],
    byAvg
  );
  assert.deepEqual(
    out.map((c) => `${c.id}:${c.tier}`),
    ['jhin:S+', 'kayle:S+', 'qiyana:S', 'vayne:A', 'locke:S', 'third-a:S', 'thin:A', 'rare:B']
  );
});

test('top tier already full, or only borderline A comps: nothing moves', () => {
  const full = ['a', 'b', 'c', 'd', 'e'].map((id) => comp(id, JINX, 'Jinx', { tier: 'S', avgPlace: 3.9 }));
  const withA = [...full, comp('a2', JINX, 'Jinx', { tier: 'A', avgPlace: 4.1 })];
  assert.equal(fillTopTier(withA, (c) => c.avgPlace), withA);
  const borderline = [comp('s', JINX, 'Jinx', { tier: 'S', avgPlace: 3.9 }), comp('weak-a', JINX, 'Jinx', { tier: 'A', avgPlace: 4.34 })];
  assert.equal(fillTopTier(borderline, (c) => c.avgPlace), borderline);
});

test('A emptied by the S fill: the best solid B comps with enough games move up to A', () => {
  const byAvg = (c: MetaComp) => c.avgPlace;
  // 19.2 launch day (VN2 16/12/2026): four S, then only B
  const out = fillSecondTier(
    [
      comp('kayle', JINX, 'Jinx', { tier: 'S', avgPlace: 4.1 }),
      comp('ashe', JINX, 'Jinx', { tier: 'B', avgPlace: 4.36 }),
      comp('jhin', JINX, 'Jinx', { tier: 'B', avgPlace: 4.39 }),
      comp('thin', JINX, 'Jinx', { tier: 'B', avgPlace: 4.3, gamesSampled: 60 }),
      comp('rare', JINX, 'Jinx', { tier: 'B', avgPlace: 4.2, pickRate: 0.3 }),
      // Listed but under the 1% S / A floor: capRareTopTiers put it in B, the refill must not lift it back
      comp('thin', JINX, 'Jinx', { tier: 'B', avgPlace: 4.25, pickRate: 0.7 }),
      comp('vayne', JINX, 'Jinx', { tier: 'B', avgPlace: 4.43 }),
      comp('jinx', JINX, 'Jinx', { tier: 'B', avgPlace: 4.44 }),
      comp('zeri', JINX, 'Jinx', { tier: 'B', avgPlace: 4.44 }),
      comp('meh', JINX, 'Jinx', { tier: 'B', avgPlace: 4.47 }),
    ],
    byAvg
  );
  assert.deepEqual(
    out.map((c) => `${c.id}:${c.tier}`),
    ['kayle:S', 'ashe:A', 'jhin:A', 'thin:B', 'rare:B', 'thin:B', 'vayne:A', 'jinx:A', 'zeri:B', 'meh:B']
  );
});

test('A already holds enough, or no B comp clearly above the mean: nothing moves', () => {
  const full = ['a', 'b', 'c', 'd'].map((id) => comp(id, JINX, 'Jinx', { tier: 'A', avgPlace: 4.2 }));
  const withB = [...full, comp('b1', JINX, 'Jinx', { tier: 'B', avgPlace: 4.36 })];
  assert.equal(fillSecondTier(withB, (c) => c.avgPlace), withB);
  const weak = [comp('s', JINX, 'Jinx', { tier: 'S', avgPlace: 3.9 }), comp('weak-b', JINX, 'Jinx', { tier: 'B', avgPlace: 4.48 })];
  assert.equal(fillSecondTier(weak, (c) => c.avgPlace), weak);
});

test('the daily snapshot carries Academy lineups and per-comp high-vote counts', () => {
  const mk = (source: 'tftacademy' | 'opgg' | 'lolchess', tier: string, score: number) => ({
    source,
    comps: [{ source, title: `${source} Jinx`, tierLabel: tier, score, units: JINX.map(championToken) }],
  });
  const r = scoreSplus(
    [comp('jinx', JINX, 'Jinx')],
    [mk('tftacademy', 'A', 0.6), mk('opgg', 'S', 0.8), mk('lolchess', 'B', 0.3)],
    []
  );
  assert.equal(r.archetypes?.length, 1);
  assert.equal(r.archetypes?.[0].title, 'tftacademy Jinx');
  assert.equal(r.highVotes?.jinx, 2);
});

import { applyReferenceBoard, applyReferenceBoards, referenceFrame } from '../src/lib/consensus/reference-board';
test('a comp matching an Academy guide takes its hexes; units it does not place keep or move next to theirs', () => {
  // Guide board: Jinx back corner (27), Leona front middle (3), Aurora back (22)
  const guide = { ...frame('Ionic Spark', JINX), board: { jinx: 27, leona: 3, aurora: 22 } };
  const c = comp('jinx-briar', JINX, 'Jinx');
  // Both Jinx's seed hex and Leona's guide hex are taken by our units: they move to free hexes
  c.units = c.units.map((u, i) => ({ ...u, row: 0, col: i % 7 }));
  assert.equal(referenceFrame(c, [guide])?.title, 'Ionic Spark');
  const out = applyReferenceBoard(c.units, guide.board);
  const at = (id: string) => out.find((u) => u.champId === `DA_${id}19`)!;
  assert.deepEqual([at('Jinx').row, at('Jinx').col], [3, 6]);
  assert.deepEqual([at('Leona').row, at('Leona').col], [0, 3]);
  assert.deepEqual([at('Aurora').row, at('Aurora').col], [3, 1]);
  // Every unit on its own hex
  assert.equal(new Set(out.map((u) => `${u.row}:${u.col}`)).size, out.length);
  // No matching guide (too few shared champions), curated comps, or no boards: untouched
  const far = comp('ahri', AHRI, 'Ahri');
  assert.equal(applyReferenceBoards([far], [guide])[0], far);
  const mine = { ...c, curated: true };
  assert.equal(applyReferenceBoards([mine], [guide])[0], mine);
  assert.equal(applyReferenceBoards([c], [frame('Ionic Spark', JINX)])[0], c);
});

const JHIN = ['Jhin', 'Vladimir', 'Thresh', 'Mel', 'Galio', 'KSante', 'Lucian', 'Nasus', 'Smeech'];
const SENNA_MF = ['Kennen', 'Ekko', 'Yasuo', 'Akali_TrueDamage', 'Senna', 'Yone', 'MissFortune', 'Amumu', 'KSante'];
const SENNA_LEONA = ['Kennen', 'Qiyana', 'Ekko', 'Senna', 'Yasuo', 'Leona', 'Yone', 'Amumu'];
const ids = (xs: string[]) => new Set(xs.map((x) => `DA_${x}19`));

test('rows showing the same units are one comp, whatever the carry or the placement gap (Jhin GLOBAL 14/12)', () => {
  const out = mergeSameLineupComps(
    [
      comp('jhin-vlad', JHIN, 'Jhin', { gamesSampled: 17915, avgPlace: 4.06, top4Rate: 57.4, pickRate: 7.05 }),
      comp('jhin-lucian', JHIN.slice(0, 8), 'Lucian', { gamesSampled: 3776, avgPlace: 5.14, top4Rate: 36.5, pickRate: 1.53 }),
      comp('jhin-thresh', [...JHIN.slice(0, 2), ...JHIN.slice(3, 8), 'RenataGlasc'], 'Thresh', { gamesSampled: 1596, avgPlace: 6.03, top4Rate: 22.6, pickRate: 0.61 }),
    ],
    rankTier
  );
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'jhin-vlad');
  assert.equal(out[0].gamesSampled, 23287);
  assert.equal(out[0].avgPlace, 4.37);
  assert.deepEqual(out[0].mergedIds, ['jhin-lucian', 'jhin-thresh']);
  assert.equal(findCompOrMergeHome(out, 'jhin-lucian')?.id, 'jhin-vlad');
});

test('6 of a 9 and an 8 shared is the same comp; 6 of 9 and 9 is not (Senna MF ~ Leona vs Pentakill pairs)', () => {
  assert.ok(Math.abs(lineupCosine(ids(SENNA_MF), ids(SENNA_LEONA)) - 6 / Math.sqrt(72)) < 1e-9);
  const senna = mergeSameLineupComps(
    [
      comp('senna-mf', SENNA_MF, 'Senna', { gamesSampled: 2173, avgPlace: 3.77 }),
      comp('senna-leona', SENNA_LEONA, 'Senna', { gamesSampled: 1922, avgPlace: 5.23 }),
    ],
    rankTier
  );
  assert.deepEqual(senna.map((c) => `${c.id}:${c.avgPlace}`), ['senna-mf:4.46']);
  const apart = mergeSameLineupComps(
    [comp('a', JHIN, 'Jhin'), comp('b', [...JHIN.slice(0, 6), 'Ahri', 'Yone', 'Garen'], 'Ahri')],
    rankTier
  );
  assert.equal(apart.length, 2);
});

test('owner-picked comps and comps without games are never merged', () => {
  const out = mergeSameLineupComps(
    [comp('mine', JHIN, 'Jhin', { curated: true, tier: 'S+' }), comp('live', JHIN, 'Jhin'), comp('guide', JHIN, 'Jhin', { gamesSampled: 0 })],
    rankTier
  );
  assert.deepEqual(out.map((c) => c.id), ['mine', 'live', 'guide']);
});

test('the merged row takes the name of a member named after its real carry (VN2 "Heartsteel Aphelios" = Ahri comp)', () => {
  const HS = ['KSante', 'Alune', 'Yone', 'Leona', 'Garen', 'Ahri', 'Viego', 'Malzahar'];
  const out = mergeSameLineupComps(
    [
      comp('hs-aphelios', [...HS, 'Aphelios'], 'Ahri', { name: 'Heartsteel Aphelios', nameEn: 'Heartsteel Aphelios', gamesSampled: 3209 }),
      comp('hs-ahri', HS, 'Ahri', { name: 'Heartsteel Ahri', nameEn: 'Heartsteel Ahri', gamesSampled: 2778 }),
    ],
    rankTier
  );
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'hs-aphelios');
  assert.equal(out[0].name, 'Heartsteel Ahri');
});

test('same carry + same item holders is one comp whatever the itemless frontline (Cổ Phong Xayah Leona/Galio, 15/12)', () => {
  const held = (champs: string[], holders: string[]) =>
    champs.map((c, i) => ({ champId: `DA_${c}19`, row: 0, col: i % 7, stars: 2, items: holders.includes(c) ? DAMAGE : [] }));
  const CORE = ['Xayah', 'Wukong', 'Janna', 'LeeSin', 'Alune'];
  const HOLD = ['Xayah', 'Wukong', 'Janna', 'LeeSin'];
  const leona = comp('leona', [], 'Xayah', { avgPlace: 4.12, gamesSampled: 2297, units: held([...CORE, 'KSante', 'Leona', 'DrMundo', 'MissFortune'], HOLD) });
  const galio = comp('galio', [], 'Xayah', { avgPlace: 4.28, gamesSampled: 605, units: held([...CORE, 'Lucian', 'Galio', 'Illaoi', 'Yuumi'], HOLD) });
  assert.ok(lineupCosine(new Set(leona.units.map((u) => u.champId)), new Set(galio.units.map((u) => u.champId))) < 0.7);
  const out = mergeSameLineupComps([leona, galio], rankTier);
  assert.deepEqual(out.map((c) => c.id), ['leona']);
  assert.equal(out[0].gamesSampled, 2902);
  assert.deepEqual(out[0].mergedIds, ['galio']);
  // 2 of 5 holders shared (Jazz Jinx ~ Ionic Spark Jinx): two comps
  const jazz = comp('jazz', [], 'Jinx', { units: held(['Jinx', 'Mel', 'Shyvana', 'Yuumi', 'Annie', 'Lucian', 'Braum', 'Galio'], ['Jinx', 'Mel', 'Shyvana', 'Yuumi']) });
  const ionic = comp('ionic', [], 'Jinx', { units: held(['Jinx', 'Aurora', 'Shyvana', 'Elise', 'Annie', 'Briar', 'Gwen', 'Tibbers'], ['Jinx', 'Aurora', 'Shyvana']) });
  assert.equal(mergeSameLineupComps([jazz, ionic], rankTier).length, 2);
  // Same holders a long way apart in placement: still one comp (the boards that finished vs the ones that did not)
  const far = { ...galio, id: 'far', avgPlace: 5.4 };
  assert.equal(mergeSameLineupComps([leona, far], rankTier).length, 1);
});

test('same carry and the same units at the same rates is one comp even when the shown lineups drifted apart (presence cosine)', () => {
  const present = (shares: Record<string, number>) =>
    Object.entries(shares).map(([c, share]) => ({ champId: `DA_${c}19`, share }));
  // VN2 19/12/2026: Phi Thường Malzahar Leona (3.93) and Phi Thường Malzahar (4.83) showed 6 of 8 units in common
  // (lineup cosine 0.75 at one rebuild, below it at the one before) while every unit sat on the same share of boards
  const core = { Malzahar: 100, Alune: 91, Ekko: 80, Amumu: 59, DrMundo: 59, Braum: 50, Leona: 39, Neeko: 35 };
  const leona = comp('malz-leona', ['Malzahar', 'Alune', 'Ekko', 'Leona', 'DrMundo', 'BaronNashor', 'Amumu', 'KSante'], 'Malzahar', {
    avgPlace: 3.93,
    gamesSampled: 587,
    coreUnits: present(core),
  });
  const braum = comp('malz-braum', ['Malzahar', 'Alune', 'Ekko', 'Neeko', 'Lux', 'Braum', 'Leona', 'Amumu'], 'Malzahar', {
    avgPlace: 4.83,
    gamesSampled: 1497,
    coreUnits: present({ ...core, Lux: 63, Neeko: 54, DrMundo: 40 }),
  });
  assert.ok(lineupCosine(new Set(leona.units.map((u) => u.champId)), new Set(braum.units.map((u) => u.champId))) < 0.75);
  const out = mergeSameLineupComps([leona, braum], rankTier, undefined, undefined, SAME_CARRY_PRESENCE_COSINE);
  assert.deepEqual(out.map((c) => c.id), ['malz-braum']);
  assert.equal(out[0].gamesSampled, 2084);
  // Another carry on the same units is another comp (Heartsteel Ahri ~ Malzahar Braum stay apart)
  const ahri = comp('ahri', ['Ahri', 'Alune', 'Garen', 'KSante', 'Leona', 'Yone', 'Viego', 'Malzahar'], 'Ahri', { coreUnits: present(core) });
  assert.equal(mergeSameLineupComps([ahri, braum], rankTier).length, 2);
  // Same carry, different comps (Cổ Điển Jhin ~ Cổ Điển Jhin Thresh, presence 0.74) stay apart
  const thresh = comp('jhin-thresh', ['Jhin', 'Thresh', 'Lucian', 'Mel', 'Galio', 'Nasus', 'Smeech', 'Vi'], 'Jhin', {
    coreUnits: present({ Jhin: 100, Thresh: 100, Lucian: 90, Mel: 50, Galio: 40, Nasus: 30, Smeech: 20, Vi: 20 }),
  });
  const vlad = comp('jhin-vlad', ['Jhin', 'Vladimir', 'Lucian', 'Mel', 'KSante', 'Alistar', 'Smeech', 'Bard'], 'Jhin', {
    coreUnits: present({ Jhin: 100, Vladimir: 95, Lucian: 90, Mel: 85, Galio: 80, KSante: 70, Smeech: 60, Thresh: 20 }),
  });
  assert.equal(mergeSameLineupComps([vlad, thresh], rankTier).length, 2);
  // The rule can be turned off (audit script: the rules before 19/12/2026)
  assert.equal(mergeSameLineupComps([leona, braum], rankTier, undefined, undefined, 1.01).length, 2);
});

test('two comps listed in `apart` stay two rows though carry, holders and most units match (Pentakill Mordekaiser, 30/12/2026)', () => {
  const core = ['Mordekaiser', 'Yorick', 'Viego', 'Olaf', 'Karthus', 'Mel', 'Rell'];
  const nidalee = comp('s19-pentakill19-kayle19', [...core, 'Garen', 'Nidalee'], 'Mordekaiser');
  const kayle = comp('live-pentakill-kayle', [...core, 'Garen', 'Kayle'], 'Mordekaiser', { gamesSampled: 900, avgPlace: 4.7 });
  const other = { ...kayle, id: 'live-other' };
  const frames = [frame('Pentakill', core)];
  assert.equal(mergeSameLineupComps([nidalee, kayle], rankTier).length, 2);
  assert.equal(mergeArchetypeVariants([nidalee, kayle], frames, rankTier).length, 2);
  // any other row that alike still folds, and a row that took one of the pair in does not take the other
  assert.equal(mergeSameLineupComps([nidalee, other], rankTier).length, 1);
  assert.equal(mergeSameLineupComps([{ ...nidalee, id: 'home', mergedIds: ['s19-pentakill19-kayle19'] }, kayle], rankTier).length, 2);
});
