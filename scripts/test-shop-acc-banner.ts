/** When the shop-acc banner shows. Run: npm run test:shop-acc-banner */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_SHOP_ACC_MEMORY,
  SHOP_ACC_HIDE_AFTER_CLOSE_MS,
  SHOP_ACC_HIDE_AFTER_CONTACT_MS,
  countShopAccVisit,
  hideShopAcc,
  parseShopAccMemory,
  shouldShowShopAcc,
} from '../src/lib/shop-acc-banner-rules';

const NOW = Date.UTC(2026, 11, 10, 3, 0);
const second = { visits: 2, hiddenUntil: 0 };

test('Vietnamese site only, even when forced', () => {
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: second, now: NOW }), true);
  for (const locale of ['en', 'es', 'pt-br', 'ko']) {
    assert.equal(shouldShowShopAcc({ locale, memory: second, now: NOW }), false);
    assert.equal(shouldShowShopAcc({ locale, memory: second, now: NOW, forced: true }), false);
  }
});

test('first visit belongs to the community invite', () => {
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: { visits: 1, hiddenUntil: 0 }, now: NOW }), false);
  assert.equal(shouldShowShopAcc({ locale: 'vi', memory: { visits: 1, hiddenUntil: 0 }, now: NOW, forced: true }), true);
});

test('a session counts once: reloads and extra pages do not add visits', () => {
  const first = countShopAccVisit(EMPTY_SHOP_ACC_MEMORY, false);
  assert.equal(first.visits, 1);
  assert.equal(countShopAccVisit(first, true).visits, 1);
  assert.equal(countShopAccVisit(first, false).visits, 2);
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
  assert.deepEqual(parseShopAccMemory('{"visits":3.7,"hiddenUntil":123}'), { visits: 3, hiddenUntil: 123 });
});
