// "Thêm vào màn hình chính": the right steps per browser, and the strip only when it should ask.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installGuideFor, shouldInviteInstall } from '../src/lib/pwa/install-guide';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko)';

const CASES: [string, string, ReturnType<typeof installGuideFor>][] = [
  ['Safari 27', `${IPHONE} Version/27.0 Mobile/15E148 Safari/604.1`, 'ios27'],
  ['Safari 26 (OS part frozen at 18_6)', `${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`, 'ios26'],
  ['Safari 18', `${IPHONE} Version/18.6 Mobile/15E148 Safari/604.1`, 'ios'],
  ['Chrome on iPhone', `${IPHONE} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, 'ios-chrome'],
  ['Firefox on iPhone', `${IPHONE} FxiOS/145.0 Mobile/15E148 Safari/605.1.15`, 'ios'],
  ['Facebook on iPhone', `${IPHONE} Mobile/15E148 [FBAN/FBIOS;FBAV/540.0]`, 'in-app'],
  ['TikTok on iPhone', `${IPHONE} Mobile/15E148 musical_ly_42.0.0 BytedanceWebview/d8a21c6`, 'in-app'],
  ['Zalo on iPhone', `${IPHONE} Mobile/15E148 Zalo iOS/600`, 'in-app'],
  ['Chrome on Android', `${ANDROID} Chrome/143.0.0.0 Mobile Safari/537.36`, 'android'],
  ['Samsung Internet', `${ANDROID} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`, 'samsung'],
  ['Android webview', 'Mozilla/5.0 (Linux; Android 16; SM-S931B; wv) AppleWebKit/537.36 Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36', 'in-app'],
  ['Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36', null],
];
for (const [name, ua, want] of CASES) test(`${name} → ${want}`, () => assert.equal(installGuideFor(ua), want));

test('strip: returning visitors, once, never on top of another prompt', () => {
  const ok = { guide: 'ios27' as const, installed: false, visits: 2, alreadyAsked: false, otherPromptDue: false };
  assert.equal(shouldInviteInstall(ok), true);
  assert.equal(shouldInviteInstall({ ...ok, visits: 1 }), false);
  assert.equal(shouldInviteInstall({ ...ok, alreadyAsked: true }), false);
  assert.equal(shouldInviteInstall({ ...ok, otherPromptDue: true }), false);
  assert.equal(shouldInviteInstall({ ...ok, installed: true }), false);
  assert.equal(shouldInviteInstall({ ...ok, guide: 'in-app' }), false);
  assert.equal(shouldInviteInstall({ ...ok, guide: null }), false);
});
