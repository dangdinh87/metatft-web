/** Who sees the account shop: link, footer card, popup. Run: npm run test:shop-acc-banner */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EMPTY_SHOP_ACC_MEMORY,
  SHOP_ACC_POPUP_REST_MS,
  SHOP_ACC_VISIT_GAP_MS,
  countShopAccVisit,
  parseShopAccMemory,
  shopAccVisible,
  shouldShowShopAccCard,
  shouldShowShopAccPopup,
  touchShopAccMemory,
} from '../src/lib/shop-acc-banner-rules';

const NOW = Date.UTC(2026, 11, 10, 3, 0);
const second = { visits: 2, lastSeen: NOW - 1 };

test('the shop shows on the Vietnamese site opened from a Vietnamese IP only (owner 31/12/2026, 01/01/2027)', () => {
  assert.equal(shopAccVisible('vi', 'VN'), true);
  assert.equal(shopAccVisible('vi', null), false); // country unknown (Tor, no cookie, crawlers): not a Vietnamese IP
  for (const country of ['US', 'JP', 'KR', 'AU']) assert.equal(shopAccVisible('vi', country), false);
  for (const locale of ['en', 'es', 'pt-br', 'ko']) assert.equal(shopAccVisible(locale, 'VN'), false);
});

test("Choncc's shop chip follows the same rule, not the language alone", () => {
  const source = readFileSync('src/components/assistant/AssistantChatPanel.tsx', 'utf8');
  assert.ok(source.includes('shop ? SHOP_CHIP :'), 'the chip depends on the shop rule');
  assert.ok(source.includes('const shopVisible = useShopAccVisible();') && source.includes('starterChips(shopVisible)'), 'and the rule is the shared one');
});

test('the footer card waits for a returning visitor', () => {
  assert.equal(shouldShowShopAccCard({ visible: true, memory: second }), true);
  assert.equal(shouldShowShopAccCard({ visible: false, memory: second }), false);
  assert.equal(shouldShowShopAccCard({ visible: true, memory: { visits: 1, lastSeen: NOW - 1 } }), false);
  assert.equal(shouldShowShopAccCard({ visible: true, memory: null }), false);
});

test('the popup: returning visitors, once every 14 days', () => {
  const base = { visible: true, memory: second, shownAt: 0, now: NOW };
  assert.equal(shouldShowShopAccPopup(base), true);
  assert.equal(shouldShowShopAccPopup({ ...base, visible: false }), false);
  assert.equal(shouldShowShopAccPopup({ ...base, memory: { visits: 1, lastSeen: NOW - 1 } }), false);
  assert.equal(shouldShowShopAccPopup({ ...base, memory: null }), false);
  assert.equal(shouldShowShopAccPopup({ ...base, shownAt: NOW - SHOP_ACC_POPUP_REST_MS + 1 }), false);
  assert.equal(shouldShowShopAccPopup({ ...base, shownAt: NOW - SHOP_ACC_POPUP_REST_MS }), true);
});

test('the popup never covers the page (owner 27/12/2026: the full-screen one was closed by most people)', () => {
  const source = readFileSync('src/components/support/shop-acc-popup.tsx', 'utf8');
  assert.doesNotMatch(source, /aria-modal="true"\s|inset-0|\.focus\(/);
});

test('a session counts once: reloads and extra pages do not add visits', () => {
  const first = countShopAccVisit(EMPTY_SHOP_ACC_MEMORY, false, NOW);
  assert.equal(first.visits, 1);
  assert.equal(countShopAccVisit(first, true, NOW + SHOP_ACC_VISIT_GAP_MS * 4).visits, 1);
});

test('only a return after the gap counts: a newcomer opening more tabs is still on visit 1', () => {
  const first = countShopAccVisit(EMPTY_SHOP_ACC_MEMORY, false, NOW);
  assert.equal(countShopAccVisit(first, false, NOW + 10 * 60_000).visits, 1);
  // A long sitting keeps lastSeen fresh, so a tab opened 2 h in is not a return either
  const stillHere = touchShopAccMemory(first, NOW + 2 * 60 * 60_000 - 60_000);
  assert.equal(countShopAccVisit(stillHere, false, NOW + 2 * 60 * 60_000).visits, 1);
  assert.equal(countShopAccVisit(first, false, NOW + SHOP_ACC_VISIT_GAP_MS).visits, 2);
});

test('counts stored before the gap rule are not trusted; what the popup stored is ignored', () => {
  assert.deepEqual(parseShopAccMemory('{"visits":5,"hiddenUntil":999}'), { visits: 1, lastSeen: 0 });
  assert.deepEqual(parseShopAccMemory('{"visits":3.7,"hiddenUntil":123,"lastSeen":456}'), { visits: 3, lastSeen: 456 });
});

test('malformed storage reads as a fresh browser', () => {
  for (const raw of [null, '', 'x', '[]', '{"visits":"3"}', '{"visits":-2,"lastSeen":"soon"}']) {
    assert.deepEqual(parseShopAccMemory(raw), EMPTY_SHOP_ACC_MEMORY);
  }
});
