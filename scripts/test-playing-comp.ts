/** The comp whose code was copied last, kept on the device for the "Đang chơi" strip. Run: npm run test:playing-comp */
import test from 'node:test';
import assert from 'node:assert/strict';
import { isPlayingNow, parsePlayingComp, resolvePlayingComp } from '../src/lib/playing-comp';

const NOW = Date.parse('2026-12-26T12:00:00Z');
const HOUR = 3_600_000;
const stored = (id: string, hoursAgo: number) => JSON.stringify({ id, at: NOW - hoursAgo * HOUR });

test('a comp copied within the week is remembered', () => {
  assert.deepEqual(parsePlayingComp(stored('live-jinx', 1), NOW), { id: 'live-jinx', at: NOW - HOUR });
  assert.ok(parsePlayingComp(stored('live-jinx', 6 * 24), NOW));
});

test('older ones, broken text and a clock set back are forgotten', () => {
  assert.equal(parsePlayingComp(stored('live-jinx', 8 * 24), NOW), null);
  assert.equal(parsePlayingComp(stored('live-jinx', -2), NOW), null);
  for (const raw of [null, '', '{', '5', '{"id":3,"at":1}', '{"id":"x"}']) assert.equal(parsePlayingComp(raw, NOW), null, String(raw));
});

test('"Đang chơi" for the length of a session, then "Chơi gần đây"', () => {
  assert.equal(isPlayingNow({ id: 'a', at: NOW - 2 * HOUR }, NOW), true);
  assert.equal(isPlayingNow({ id: 'a', at: NOW - 5 * HOUR }, NOW), false);
});

test('the comp is found after the list folded it into another one, and among the bài dị', () => {
  const comps = [{ id: 'live-a', mergedIds: ['live-old'] }, { id: 'live-b' }];
  const offbeat = [{ id: 'offbeat-x' }];
  assert.equal(resolvePlayingComp('live-b', comps, offbeat)?.id, 'live-b');
  assert.equal(resolvePlayingComp('live-old', comps, offbeat)?.id, 'live-a');
  assert.equal(resolvePlayingComp('offbeat-x', comps, offbeat)?.id, 'offbeat-x');
  assert.equal(resolvePlayingComp('gone', comps, offbeat), undefined);
});
