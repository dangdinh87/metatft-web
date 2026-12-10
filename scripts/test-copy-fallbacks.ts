/** Copy fallback + retryable lazy loads (audit 10/12/2026 P3-28). Run: npm run test:copy-fallbacks */
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyText } from '../src/lib/ui/copy-text';
import { retryableOnce } from '../src/lib/retryable-once';

function withNavigator(nav: unknown, run: () => Promise<void>): Promise<void> {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true, writable: true });
  return run().finally(() => {
    if (prev) Object.defineProperty(globalThis, 'navigator', prev);
  });
}

test('copyText: clipboard works → true, no fallback', async () => {
  const written: string[] = [];
  let failed = 0;
  await withNavigator({ clipboard: { writeText: async (t: string) => void written.push(t) } }, async () => {
    assert.equal(await copyText('ABC', { onFail: () => failed++ }), true);
  });
  assert.deepEqual(written, ['ABC']);
  assert.equal(failed, 0);
});

test('copyText: clipboard blocked and no execCommand (webview) → false and the fallback gets the text', async () => {
  const shown: string[] = [];
  await withNavigator(
    { clipboard: { writeText: async () => Promise.reject(new Error('NotAllowedError')) } },
    async () => {
      assert.equal(await copyText('02f1a', { onFail: (t) => shown.push(t) }), false);
    }
  );
  assert.deepEqual(shown, ['02f1a']);
});

test('copyText: onFail=false stays silent; the default sheet is a no-op without a DOM', async () => {
  await withNavigator({}, async () => {
    assert.equal(await copyText('x', { onFail: false }), false);
    assert.equal(await copyText('x'), false); // no document in node: must not throw
  });
});

test('retryableOnce: memoizes success, forgets failure so the next call retries', async () => {
  let calls = 0;
  const load = retryableOnce(async () => {
    calls++;
    if (calls === 1) throw new Error('chunk 404');
    return calls;
  });
  await assert.rejects(load(), /chunk 404/);
  assert.equal(await load(), 2);
  assert.equal(await load(), 2);
  assert.equal(calls, 2);
});

test('retryableOnce: concurrent callers share one in-flight load', async () => {
  let calls = 0;
  const load = retryableOnce(async () => ++calls);
  const [a, b] = await Promise.all([load(), load()]);
  assert.deepEqual([a, b, calls], [1, 1, 1]);
});
