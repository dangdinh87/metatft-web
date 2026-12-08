/** Unit tests for the "Hiệu quả" panel helpers. Run: npm run test:performance-panel */
import test from 'node:test';
import assert from 'node:assert/strict';
import { histLabel, histScaleMax, rateDiffTone, signedPoints } from '../src/components/details/detail-game/performance-panel-math';

// metatft.cc VN2, 08/12/2026
const JHIN = [13, 13, 13, 13, 12, 14, 13, 9.7];
const RAKAN = [47.4, 24, 15, 8.3, 3.4, 1.9, 0.4, 0.2];

test('even spread keeps a 25% top so bars sit around the 12.5% line', () => {
  assert.equal(histScaleMax(JHIN), 25);
  assert.equal(histScaleMax([]), 25);
});

test('lopsided spread uses its own top, rounded up to 5', () => {
  assert.equal(histScaleMax(RAKAN), 50);
  assert.equal(histScaleMax([31, 20, 10, 10, 10, 9, 5, 5]), 35);
});

test('labels: 0, under 1, one decimal under 10, whole above', () => {
  assert.deepEqual(RAKAN.map(histLabel), ['47%', '24%', '15%', '8.3%', '3.4%', '1.9%', '<1%', '<1%']);
  assert.equal(histLabel(0), '0%');
  assert.equal(histLabel(5), '5%');
  assert.equal(histLabel(Number.NaN), '0%');
});

test('signed points use a real minus and a flat band', () => {
  assert.equal(signedPoints(44.3), '+44.3%');
  assert.equal(signedPoints(-3.21), '−3.2%');
  assert.equal(signedPoints(0.02), '±0.0%');
});

test('rate tone: higher is better', () => {
  assert.equal(rateDiffTone(1.7), '#10B981');
  assert.equal(rateDiffTone(-2), '#F43F5E');
  assert.equal(rateDiffTone(0.2), '#9CA3AF');
});
