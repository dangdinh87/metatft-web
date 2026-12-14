// Free rank picks (src/lib/rank-set.ts): parsing, bracket detection, the API query and the filter value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bracketForFloor,
  filterForRankSet,
  isBracketSet,
  parseRankSet,
  rankQuery,
  rankSetOfFilter,
  rankSetParam,
} from '../src/lib/rank-set';

test('parseRankSet: numbers or tier names, any order, repeats and junk dropped', () => {
  assert.deepEqual(parseRankSet('7,4'), [4, 7]);
  assert.deepEqual(parseRankSet('diamond, GOLD,gold'), [4, 7]);
  assert.deepEqual(parseRankSet('0,11,x,5'), [5]);
  assert.equal(parseRankSet(''), null);
  assert.equal(parseRankSet('nope'), null);
  assert.equal(rankSetParam([7, 4, 7]), '4,7');
});

test('a pick that runs up to Challenger is a precomputed bracket; Gold+ is the default ALL (14/12)', () => {
  assert.equal(isBracketSet([5, 6, 7, 8, 9, 10]), true);
  assert.equal(isBracketSet([10]), true);
  assert.equal(isBracketSet([4, 7]), false);
  assert.equal(isBracketSet([5, 6, 7, 8, 9]), false); // no Challenger
  assert.equal(bracketForFloor(4), 'ALL');
  assert.equal(bracketForFloor(5), 'PLATINUM');
  assert.equal(bracketForFloor(1), 'IRON');
  assert.equal(bracketForFloor(7), 'DIAMOND');
});

test('filter value ↔ API query (owner 12/12: "select được hạng tôi muốn")', () => {
  assert.equal(filterForRankSet([4, 5, 6, 7, 8, 9, 10]), 'AUTO');
  assert.equal(filterForRankSet([5, 6, 7, 8, 9, 10]), 'PLATINUM');
  assert.equal(filterForRankSet([7, 8, 9, 10]), 'DIAMOND');
  assert.equal(filterForRankSet([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), 'IRON');
  assert.equal(filterForRankSet([7, 4]), 'RANKS:4,7');
  assert.deepEqual(rankSetOfFilter('RANKS:4,7'), [4, 7]);
  assert.equal(rankSetOfFilter('DIAMOND'), null);
  // only Gold + Diamond: the Gold+ (default) list, numbers for exactly those two tiers
  assert.deepEqual(rankQuery('RANKS:4,7'), { tier: 'AUTO', ranks: '4,7' });
  assert.deepEqual(rankQuery('RANKS:5,7'), { tier: 'PLATINUM', ranks: '5,7' });
  // a free pick that happens to be Gold+ goes out as the plain default
  assert.deepEqual(rankQuery('RANKS:4,5,6,7,8,9,10'), { tier: 'AUTO' });
  assert.deepEqual(rankQuery('EMERALD'), { tier: 'EMERALD' });
  assert.deepEqual(rankQuery(undefined), { tier: 'AUTO' });
});
