/** Unit tests for the "best at…" cards above the tier list. Run: npm run test:headline-picks */
import test from 'node:test';
import assert from 'node:assert/strict';
import { byTop4Rate, byWinRate, headlinePool, shrunkRate } from '../src/components/comps/comp-headline-picks';
import type { MetaComp } from '../src/types/tft';

function comp(id: string, winRate: number, top4Rate: number, pickRate: number, gamesSampled: number, avgPlace = 4.3): MetaComp {
  return { id, name: id, tier: 'A', playstyle: 'Fast 8', winRate, top4Rate, pickRate, gamesSampled, avgPlace } as MetaComp;
}

// metatft.cc VN2 board, 08/12/2026
const MALZ = comp('malzahar-leona', 31.2, 75.6, 0.34, 700, 3.02);
const ZERI = comp('zeri', 22.0, 50.0, 9.22, 19207, 4.37);
const JHIN = comp('jhin', 18.7, 61.0, 8.35, 17145, 3.89);
const XAYAH = comp('xayah-mf', 20.1, 55.6, 0.43, 887, 4.12);

test('the Top 1 card skips sub-1% variants: Zeri, as on every big site, not a 0.34% Malzahar board', () => {
  const pool = headlinePool([MALZ, ZERI, JHIN, XAYAH]);
  assert.deepEqual(pool.map((c) => c.id).sort(), ['jhin', 'zeri']);
  assert.equal([...pool].sort(byWinRate)[0].id, 'zeri');
});

test('early patch: nothing reaches 1% → the whole list stays eligible', () => {
  assert.equal(headlinePool([MALZ, XAYAH]).length, 2);
});

test('a few hundred lucky games cannot beat a big sample by a hair', () => {
  const lucky = comp('lucky', 24, 60, 2, 150);
  const solid = comp('solid', 22, 55, 8, 20000);
  assert.equal([lucky, solid].sort(byWinRate)[0].id, 'solid');
  assert.ok(shrunkRate(24, 150, 12.5) < 22);
});

test('top 4 card ranks on sample-adjusted top 4 too', () => {
  assert.equal([ZERI, JHIN].sort(byTop4Rate)[0].id, 'jhin');
});
