/** Unit tests for the daily S+ pick (pure scoring; no network). Run: npm run test:splus */
import test from 'node:test';
import assert from 'node:assert/strict';
import { championToken, EXTERNAL_SOURCES, USER_AGENT, type SourceFetchResult } from '../src/lib/consensus/external-tier-sources';
import { applySplusPicks, lineupOverlap, scoreSplus, tooRareForTopTier } from '../src/lib/consensus/consensus-splus-scoring';
import { bracketSplusPicks } from '../src/lib/consensus/splus-bracket-gate';
import type { MetaComp } from '../src/types/tft';

const LINEUP = ['Jhin', 'Vladimir', 'Thresh', 'Smeech', 'Galio', 'KSante', 'Nasus', 'Lucian', 'Mel'];

function comp(id: string, champs: string[], over: Partial<MetaComp> = {}): MetaComp {
  return {
    id,
    name: id,
    subtitle: '',
    tier: 'S',
    playstyle: 'Fast 8',
    difficulty: 'Trung bình',
    avgPlace: 3.8,
    top4Rate: 62,
    winRate: 20,
    pickRate: 5,
    gamesSampled: 900,
    units: champs.map((c, i) => ({ champId: `DA_${c}19`, row: 0, col: i % 7, stars: 2, items: [] })),
    ...over,
  } as MetaComp;
}

function src(source: SourceFetchResult['source'], tier: string, score: number, champs: string[]): SourceFetchResult {
  return { source, comps: [{ source, title: 'x', tierLabel: tier, score, units: champs.map(championToken) }] };
}

test('championToken unifies every source spelling', () => {
  for (const raw of ['DA_KSante19', 'DA_19_KSante', 'TFT19_KSante', "K'Sante", 'ksante']) {
    assert.equal(championToken(raw), 'ksante', raw);
  }
});

test('lineupOverlap needs 5 shared champions and 60% of the smaller lineup', () => {
  const a = LINEUP.map(championToken);
  assert.equal(lineupOverlap(a, a.slice(0, 4)), 0);
  assert.ok(lineupOverlap(a, a.slice(0, 6)) >= 0.6);
});

test('S+ needs both our numbers and the other sites', () => {
  const strongBoth = comp('jhin', LINEUP);
  const onlyOurs = comp('kayle', ['Kayle', 'Olaf', 'Kennen', 'Sett', 'Mordekaiser', 'Yorick', 'Karthus', 'Poppy'], { avgPlace: 3.3 });
  const sources: SourceFetchResult[] = [
    src('opgg', 'OP', 1, LINEUP),
    src('tftacademy', 'A', 0.6, LINEUP),
    src('lolchess', 'S', 1, LINEUP),
  ];
  const r = scoreSplus([strongBoth, onlyOurs], sources, []);
  assert.deepEqual(r.picks, ['jhin']);
  assert.equal(r.candidates.find((c) => c.id === 'kayle')?.reason, 'nguồn khác chưa đồng thuận');
});

test('a comp on too few boards is never S+, like S / A (Malzahar 0.29% of boards, 12/12/2026)', () => {
  const sources: SourceFetchResult[] = [src('opgg', 'S', 0.8, LINEUP), src('tftacademy', 'A', 0.6, LINEUP), src('lolchess', 'S', 1, LINEUP)];
  // Best numbers on the list, 0.29% of boards: not picked even with three sites ranking it A or better
  const rare = comp('rare', LINEUP, { avgPlace: 3.05, top4Rate: 75, pickRate: 0.29, gamesSampled: 3800 });
  const r = scoreSplus([rare], sources, []);
  assert.deepEqual(r.picks, []);
  assert.equal(r.candidates[0].reason, 'ít người chơi');
  // 0.5–1% of boards passes with two sites ranking it A or better (the S / A rule)
  const backed = comp('backed', LINEUP, { avgPlace: 3.4, pickRate: 0.7 });
  assert.deepEqual(scoreSplus([backed], sources, []).picks, ['backed']);
  assert.equal(tooRareForTopTier(0.7, 1), true);
  assert.equal(tooRareForTopTier(1, 0), false);
  // A pick already stored (yesterday's, or a rarer bracket) loses S+ at read time too
  const common = comp('common', LINEUP, { avgPlace: 3.7, top4Rate: 64, pickRate: 6, gamesSampled: 3000 });
  assert.deepEqual(bracketSplusPicks([rare, common], ['rare', 'common'], { rare: 3 }), ['common']);
});

test('thin samples and curated comps are never auto-picked', () => {
  const thin = comp('thin', LINEUP, { gamesSampled: 30 });
  const curated = comp('mine', LINEUP, { curated: true, tier: 'S+' });
  const r = scoreSplus([thin, curated], [src('opgg', 'OP', 1, LINEUP), src('lolchess', 'S', 1, LINEUP)], []);
  assert.deepEqual(r.picks, []);
  assert.equal(r.candidates.some((c) => c.id === 'mine'), false);
});

test('yesterday\'s pick stays on the lower bar (no daily flicker)', () => {
  // combined lands between stay (0.52) and enter (0.62)
  const c = comp('mid', LINEUP, { avgPlace: 4.0, gamesSampled: 900 });
  const sources = [src('opgg', 'A', 0.6, LINEUP), src('lolchess', 'A', 0.6, LINEUP)];
  assert.deepEqual(scoreSplus([c], sources, []).picks, []);
  assert.deepEqual(scoreSplus([c], sources, ['mid']).picks, ['mid']);
});

test('applySplusPicks marks picks S+ and leaves curated comps alone', () => {
  const out = applySplusPicks([comp('a', LINEUP), comp('b', LINEUP, { curated: true, tier: 'S+' })], ['a', 'b']);
  assert.equal(out[0].tier, 'S+');
  assert.equal(out[0].consensusPick, true);
  assert.equal(out[1].consensusPick, undefined);
});

test('consensus map needs 3 listing sites and averages only those', () => {
  const c = comp('jinx', LINEUP, { avgPlace: 4.4 });
  const two = scoreSplus([c], [src('opgg', 'OP', 1, LINEUP), src('blitz', 'A', 0.6, LINEUP)], []);
  assert.equal(two.consensus?.jinx, undefined);
  const three = scoreSplus(
    [c],
    [src('opgg', 'OP', 1, LINEUP), src('blitz', 'A', 0.6, LINEUP), src('tencent', 'B', 0.3, LINEUP), src('tftflow', 'S', 1, ['Ashe', 'Lulu'])],
    []
  );
  assert.deepEqual(three.consensus?.jinx, { c: 0.63, n: 3 });
});

test('external tier lists: an honest client name with a contact page, no metatft.com internal API (P3-31)', () => {
  assert.doesNotMatch(USER_AGENT, /Mozilla|Chrome|Safari/);
  assert.match(USER_AGENT, /^metatft\.cc-[\w-]+\/[\d.]+ \(\+https:\/\/metatft\.cc\/[^)\s]+\)$/);
  assert.equal((EXTERNAL_SOURCES as string[]).includes('metatft'), false);
  assert.ok(EXTERNAL_SOURCES.length >= 3, 'enough sources left for the 3-site consensus');
});
