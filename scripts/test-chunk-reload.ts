/**
 * Guards for lib/chunk-reload.ts preloadQuietly (22/12/2026): an idle warm-up of a chunk gone after a deploy used to
 * reload the page the reader was on and leave an uncaught "Failed to fetch dynamically imported module". While a
 * warm-up is in flight the vite:preloadError handler stands aside (isWarmingChunks) and the failure is swallowed.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWarmingChunks, preloadQuietly } from '../src/lib/chunk-reload';

const tick = () => new Promise((r) => setTimeout(r, 0));

test('a warm-up counts as in flight until it settles, then stops counting', async () => {
  let done!: () => void;
  preloadQuietly(() => new Promise<void>((r) => (done = r)));
  assert.equal(isWarmingChunks(), true);
  done();
  await tick();
  assert.equal(isWarmingChunks(), false);
});

test('a failed warm-up is swallowed (no unhandled rejection) and stops counting', async () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (e: unknown) => unhandled.push(e);
  process.on('unhandledRejection', onUnhandled);
  preloadQuietly(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module: /assets/X-abc.js')));
  assert.equal(isWarmingChunks(), true);
  await tick();
  await tick();
  process.off('unhandledRejection', onUnhandled);
  assert.equal(isWarmingChunks(), false);
  assert.deepEqual(unhandled, []);
});

test('a loader that throws synchronously never leaves the counter up', () => {
  preloadQuietly(() => {
    throw new Error('boom');
  });
  assert.equal(isWarmingChunks(), false);
});
