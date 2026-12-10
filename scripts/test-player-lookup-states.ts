/** Player lookup error kinds + ladder Challenger state (audit 10/12/2026 P2-17, P2-18). Run: npm run test:player-states */
import test from 'node:test';
import assert from 'node:assert/strict';
import { hasRiotTag, lookupErrorKind, triedRiotId } from '../src/components/players/player-lookup-error';
import { challengerState, readChallengerFailed } from '../src/components/players/ladder-challenger-state';

test('lookup errors: titled by status when the client has it', () => {
  assert.equal(lookupErrorKind({ failure: 'missing', status: 404 }), 'not-found');
  assert.equal(lookupErrorKind({ failure: 'missing', status: 400 }), 'invalid');
  assert.equal(lookupErrorKind({ failure: 'unavailable', status: 429 }), 'busy');
  assert.equal(lookupErrorKind({ failure: 'unavailable', status: 502 }), 'server');
  assert.equal(lookupErrorKind({ failure: 'unavailable', status: 503, online: false }), 'server');
});

test('lookup errors: the server code titles the error when the status is missing', () => {
  assert.equal(lookupErrorKind({ failure: 'missing', code: 'not_found' }), 'not-found');
  assert.equal(lookupErrorKind({ failure: 'missing', code: 'invalid' }), 'invalid');
  assert.equal(lookupErrorKind({ failure: 'unavailable', code: 'rate_limited' }), 'busy');
  assert.equal(lookupErrorKind({ failure: 'unavailable', code: 'riot_error' }), 'server');
  assert.equal(lookupErrorKind({ failure: 'unavailable', code: 'unavailable' }), 'server');
  // The status wins when both are there
  assert.equal(lookupErrorKind({ failure: 'unavailable', status: 429, code: 'unavailable' }), 'busy');
});

test('lookup errors: without a status, read from the failure kind, message and connection', () => {
  assert.equal(lookupErrorKind({ failure: 'missing', error: 'Không tìm thấy kỳ thủ "Dinh#VN2" trên VN2.' }), 'not-found');
  assert.equal(lookupErrorKind({ failure: 'missing', error: 'Định dạng Tên#TAG không hợp lệ.' }), 'invalid');
  assert.equal(lookupErrorKind({ failure: 'unavailable', error: 'Bạn tra cứu quá nhanh, thử lại sau 30 giây.' }), 'busy');
  assert.equal(lookupErrorKind({ failure: 'unavailable', error: 'Lỗi máy chủ Riot VN2 (500).' }), 'server');
  assert.equal(lookupErrorKind({ failure: 'unavailable' }), 'network');
  assert.equal(lookupErrorKind({ failure: 'unavailable', error: 'Lỗi máy chủ', online: false }), 'network');
});

test('the Riot ID the server tried is kept, and a query without #TAG is recognised', () => {
  assert.equal(triedRiotId('Không tìm thấy kỳ thủ "Dinh Pro#VN2" trên VN2.'), 'Dinh Pro#VN2');
  assert.equal(triedRiotId('Không tìm thấy kỳ thủ "모리#KR1" trên KR.'), '모리#KR1');
  assert.equal(triedRiotId('Lỗi máy chủ Riot VN2 (500).'), null);
  assert.equal(triedRiotId(undefined), null);
  assert.equal(hasRiotTag('Dinh'), false);
  assert.equal(hasRiotTag('Dinh#'), false);
  assert.equal(hasRiotTag('Dinh#2004'), true);
});

test('ladder: "chưa mở" only when the server said the Challenger call answered', () => {
  const gmFirst = [{ tierKey: 'Grandmaster' }, { tierKey: 'Master' }];
  assert.equal(challengerState(gmFirst, false), 'not-open');
  assert.equal(challengerState(gmFirst, true), 'failed');
  // No word from the server (older API, saved copy): unknown, never "chưa mở"
  assert.equal(challengerState(gmFirst, undefined), 'unknown');
  assert.equal(challengerState([{ tierKey: 'Challenger' }], true), 'present');
  assert.equal(challengerState([], true), 'failed');
  assert.equal(challengerState([], undefined), 'unknown');
});

test('ladder: the flag is read only when it is a real boolean', () => {
  assert.equal(readChallengerFailed({ challengerFailed: true }), true);
  assert.equal(readChallengerFailed({ challengerFailed: false }), false);
  assert.equal(readChallengerFailed({ challengerFailed: 'true' }), undefined);
  assert.equal(readChallengerFailed({}), undefined);
  assert.equal(readChallengerFailed(null), undefined);
});
