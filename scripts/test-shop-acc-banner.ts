/** Who sees the shop-acc footer card. Run: npm run test:shop-acc-banner */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EMPTY_SHOP_ACC_MEMORY,
  SHOP_ACC_VISIT_GAP_MS,
  countShopAccVisit,
  parseShopAccMemory,
  shouldShowShopAccCard,
  touchShopAccMemory,
} from '../src/lib/shop-acc-banner-rules';

const NOW = Date.UTC(2026, 11, 10, 3, 0);
const second = { visits: 2, lastSeen: NOW - 1 };

test('Vietnamese site and returning visitors only', () => {
  assert.equal(shouldShowShopAccCard({ locale: 'vi', memory: second }), true);
  assert.equal(shouldShowShopAccCard({ locale: 'vi', memory: { visits: 1, lastSeen: NOW - 1 } }), false);
  assert.equal(shouldShowShopAccCard({ locale: 'vi', memory: null }), false);
  for (const locale of ['en', 'es', 'pt-br', 'ko']) assert.equal(shouldShowShopAccCard({ locale, memory: second }), false);
});

test('nothing about the shop opens by itself (owner 27/12/2026)', () => {
  const source = readFileSync('src/components/support/shop-acc-banner.tsx', 'utf8');
  assert.doesNotMatch(source, /aria-modal|role="dialog"|setTimeout/);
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
