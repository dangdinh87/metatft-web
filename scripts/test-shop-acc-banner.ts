/** When the shop-acc banner shows. Run: npm run test:shop-acc-banner */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_SHOP_ACC_MEMORY,
  SHOP_ACC_HIDE_AFTER_CLOSE_MS,
  SHOP_ACC_HIDE_AFTER_CONTACT_MS,
  SHOP_ACC_VISIT_GAP_MS,
  countShopAccVisit,
  shouldShowShopAccCard,
  touchShopAccMemory,
  hideShopAcc,
  parseShopAccMemory,
  shouldShowShopAcc,
} from '../src/lib/shop-acc-banner-rules';

const NOW = Date.UTC(2026, 11, 10, 3, 0);
const second = { visits: 2, hiddenUntil: 0, lastSeen: NOW - 1 };

test('Vietnamese site only, even when forced', () => {
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: second, now: NOW }), true);
  for (const locale of ['en', 'es', 'pt-br', 'ko']) {
    assert.equal(shouldShowShopAcc({ locale, memory: second, now: NOW }), false);
    assert.equal(shouldShowShopAcc({ locale, memory: second, now: NOW, forced: true }), false);
  }
});

test('first visit belongs to the community invite', () => {
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: { visits: 1, hiddenUntil: 0, lastSeen: NOW - 1 }, now: NOW }), false);
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: { visits: 1, hiddenUntil: 0, lastSeen: NOW - 1 }, now: NOW, forced: true }), true);
});

test('a session counts once: reloads and extra pages do not add visits', () => {
  const first = countShopAccVisit(EMPTY_SHOP_ACC_MEMORY, false, NOW);
  assert.equal(first.visits, 1);
  assert.equal(countShopAccVisit(first, true, NOW + SHOP_ACC_VISIT_GAP_MS * 4).visits, 1);
});

test('only a return after the gap counts: a newcomer opening more tabs is still on visit 1', () => {
  const first = countShopAccVisit(EMPTY_SHOP_ACC_MEMORY, false, NOW);
  const newTab = countShopAccVisit(first, false, NOW + 10 * 60_000);
  assert.equal(newTab.visits, 1);
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: newTab, now: NOW + 10 * 60_000 }), false);
  assert.equal(shouldShowShopAccCard({ locale: 'vi', memory: newTab }), false);
  // A long sitting keeps lastSeen fresh, so a tab opened 2 h in is not a return either
  const stillHere = touchShopAccMemory(first, NOW + 2 * 60 * 60_000 - 60_000);
  assert.equal(countShopAccVisit(stillHere, false, NOW + 2 * 60 * 60_000).visits, 1);
  // Back after the gap: returning visitor
  const back = countShopAccVisit(first, false, NOW + SHOP_ACC_VISIT_GAP_MS);
  assert.equal(back.visits, 2);
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: back, now: NOW + SHOP_ACC_VISIT_GAP_MS }), true);
  assert.equal(shouldShowShopAccCard({ locale: 'vi', memory: back }), true);
  assert.equal(shouldShowShopAccCard({ locale: 'en', memory: back }), false);
  assert.equal(shouldShowShopAccCard({ locale: 'vi', memory: null }), false);
});

test('counts stored before the gap rule are not trusted, a close still is', () => {
  assert.deepEqual(parseShopAccMemory('{"visits":5,"hiddenUntil":999}'), { visits: 1, hiddenUntil: 999, lastSeen: 0 });
});

test('close hides 14 days, a contact tap hides 30', () => {
  const closed = hideShopAcc(second, 'close', NOW);
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: closed, now: NOW + SHOP_ACC_HIDE_AFTER_CLOSE_MS - 1 }), false);
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: closed, now: NOW + SHOP_ACC_HIDE_AFTER_CLOSE_MS }), true);
  const contacted = hideShopAcc(second, 'contact', NOW);
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: contacted, now: NOW + SHOP_ACC_HIDE_AFTER_CLOSE_MS }), false);
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: contacted, now: NOW + SHOP_ACC_HIDE_AFTER_CONTACT_MS }), true);
  // ?shopacc=1 still shows it while hidden, so the owner can check the look
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: contacted, now: NOW, forced: true }), true);
});

test('malformed storage reads as a fresh browser', () => {
  for (const raw of [null, '', 'x', '[]', '{"visits":"3"}', '{"visits":-2,"hiddenUntil":"soon"}']) {
    assert.deepEqual(parseShopAccMemory(raw), EMPTY_SHOP_ACC_MEMORY);
  }
  assert.deepEqual(parseShopAccMemory('{"visits":3.7,"hiddenUntil":123,"lastSeen":456}'), { visits: 3, hiddenUntil: 123, lastSeen: 456 });
});
