/** Stale tier list views (audit 10/12/2026 P1-6). Run: npm run test:stale-tier-build */
import test from 'node:test';
import assert from 'node:assert/strict';
import { bracketBuiltAtFromState } from '../src/lib/stats/data-pipeline-tick';
import { isStaleBuild, staleViewFallbackRank, STALE_BUILD_MS } from '../src/components/comps/stale-tier-build';

const NOW = Date.parse('2026-12-10T02:00:00Z');

test('a build older than 48 h is stale; unknown or fresh is not', () => {
  // GLOBAL · Đại Cao Thủ on 10/12: last built 03/12 00:34Z (6.8 days)
  assert.equal(isStaleBuild('2026-12-03T00:34:00Z', NOW), true);
  assert.equal(isStaleBuild(new Date(NOW - STALE_BUILD_MS - 60_000).toISOString(), NOW), true);
  assert.equal(isStaleBuild(new Date(NOW - STALE_BUILD_MS + 60_000).toISOString(), NOW), false);
  assert.equal(isStaleBuild('2026-12-10T01:20:00Z', NOW), false);
  assert.equal(isStaleBuild(undefined, NOW), false);
  assert.equal(isStaleBuild('not a date', NOW), false);
});

test('only GLOBAL Grandmaster+ / Challenger offer Master+ instead', () => {
  assert.equal(staleViewFallbackRank('GLOBAL', 'GRANDMASTER'), 'MASTER');
  assert.equal(staleViewFallbackRank('GLOBAL', 'challenger'), 'MASTER');
  assert.equal(staleViewFallbackRank('GLOBAL', 'MASTER'), null);
  assert.equal(staleViewFallbackRank('VN2', 'GRANDMASTER'), null);
  assert.equal(staleViewFallbackRank('GLOBAL', undefined), null);
});

test('per-bracket build times come from the scheduler state; never-built brackets are left out', () => {
  const state = { 'GLOBAL|ALL': Date.UTC(2026, 11, 10, 1), 'GLOBAL|GRANDMASTER': Date.UTC(2026, 11, 3, 4), 'VN2|ALL': 9 };
  const built = bracketBuiltAtFromState(state, 'GLOBAL');
  assert.deepEqual(Object.keys(built).sort(), ['ALL', 'GRANDMASTER']);
  assert.equal(built.ALL, '2026-12-10T01:00:00.000Z');
  assert.equal(isStaleBuild(built.GRANDMASTER, Date.UTC(2026, 11, 10, 2)), true);
  assert.equal(isStaleBuild(built.ALL, Date.UTC(2026, 11, 10, 2)), false);
});

test('a bracket failing with no success on record is marked from when its failures began (GLOBAL GM, P1-6)', () => {
  const now = Date.UTC(2026, 11, 10, 2);
  const state = {
    'GLOBAL|ALL': Date.UTC(2026, 11, 10, 1),
    // 03–10/12: only failures on record, the list served 03/12 numbers
    'since:GLOBAL|GRANDMASTER': Date.UTC(2026, 11, 3, 6),
    'fail:GLOBAL|GRANDMASTER': Date.UTC(2026, 11, 10, 1),
    'err:GLOBAL|GRANDMASTER': 'D1 DB is overloaded',
    // Older state shape: `fail:` only
    'fail:GLOBAL|CHALLENGER': Date.UTC(2026, 11, 7, 0),
    // Failing for an hour, nothing older known: not called stale yet
    'since:GLOBAL|MASTER': now - 3_600_000,
    // A success on record wins over a later failure run
    'GLOBAL|DIAMOND': Date.UTC(2026, 11, 9, 23),
    'since:GLOBAL|DIAMOND': Date.UTC(2026, 11, 2, 0),
  };
  const built = bracketBuiltAtFromState(state, 'GLOBAL');
  assert.deepEqual(Object.keys(built).sort(), ['ALL', 'CHALLENGER', 'DIAMOND', 'GRANDMASTER', 'MASTER']);
  assert.equal(built.GRANDMASTER, '2026-12-03T06:00:00.000Z');
  assert.equal(isStaleBuild(built.GRANDMASTER, now), true);
  assert.equal(isStaleBuild(built.CHALLENGER, now), true);
  assert.equal(isStaleBuild(built.MASTER, now), false);
  assert.equal(isStaleBuild(built.DIAMOND, now), false);
});
