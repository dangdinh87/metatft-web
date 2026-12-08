/** Unit tests for the daily S+ pick (pure scoring; no network). Run: npm run test:splus */
import test from 'node:test';
import assert from 'node:assert/strict';
import { championToken, metatftTierLabel, type SourceFetchResult } from '../src/lib/consensus/external-tier-sources';
import { applySplusPicks, lineupOverlap, scoreSplus } from '../src/lib/consensus/consensus-splus-scoring';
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

test('metatftTierLabel matches the letters metatft.com shows (08/12/2026 board)', () => {
  // [avg shown on metatft.com, its tier letter]
  const board: [number, string][] = [
    [4.24, 'S'], [4.25, 'S'], [4.26, 'A'], [4.30, 'A'], [4.41, 'A'], [4.49, 'A'],
    [4.5, 'A'], [4.55, 'B'], [4.72, 'B'], [4.8, 'C'], [4.99, 'C'], [5.06, 'D'], [5.88, 'D'],
  ];
  for (const [avg, letter] of board) assert.equal(metatftTierLabel(avg), letter, String(avg));
  assert.equal(metatftTierLabel(Number.NaN), 'D');
});
