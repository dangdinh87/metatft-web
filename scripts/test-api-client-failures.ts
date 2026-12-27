// apiClient on a slow or failing API: every request has a deadline, a failed or timed-out request
// leaves the dedupe map (a later visit asks again), and failures say whether the thing is missing (404)
// or just did not load (5xx / 429 / offline / timeout), so pages never show "not found" for an outage.
// Run: npm run test:api-client (the esbuild define stubs Vite's import.meta.glob, which tx.ts calls at load)
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { META_COMPS } from '../src/data/metaComps';
import {
  failureOfStatus,
  fetchEntityStats,
  fetchMetaComps,
  fetchRiotLeaderboard,
  fetchRiotProfile,
  fetchTftPlayer,
  getPendingDataRequests,
  retryWhenOnline,
} from '../src/utils/apiClient';
import { fetchReadWithRetry } from '../src/utils/fetch-with-timeout';

const realFetch = globalThis.fetch;
const realTimeout = AbortSignal.timeout;

afterEach(() => {
  globalThis.fetch = realFetch;
  AbortSignal.timeout = realTimeout;
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Answers every request with `make()` and counts the calls. */
function stubFetch(make: (url: string, init?: RequestInit) => Promise<Response>) {
  const calls: string[] = [];
  globalThis.fetch = ((url: string, init?: RequestInit) => {
    calls.push(url);
    return make(url, init);
  }) as typeof fetch;
  return calls;
}

test('failureOfStatus: only a client error reads as missing', () => {
  assert.equal(failureOfStatus(404), 'missing');
  assert.equal(failureOfStatus(400), 'missing');
  for (const status of [408, 429, 500, 502, 503, 504]) assert.equal(failureOfStatus(status), 'unavailable');
});

test('a hung comps request times out, frees its dedupe slot, and the next call asks again', async () => {
  const deadlines: number[] = [];
  const timers: AbortController[] = [];
  AbortSignal.timeout = ((ms: number) => {
    deadlines.push(ms);
    const ctrl = new AbortController();
    timers.push(ctrl);
    return ctrl.signal;
  }) as typeof AbortSignal.timeout;
  // Never answers on its own: only the deadline ends it
  const calls = stubFetch(
    (_url, init) =>
      new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('timed out', 'TimeoutError')));
      })
  );

  const params = { region: 'VN2' as const, tier: 'AUTO', lang: 'vi' as const };
  const first = fetchMetaComps(params);
  const sameWhileHung = fetchMetaComps(params);
  assert.equal(calls.length, 1, 'one request while in flight');
  assert.equal(deadlines.length, 1);
  assert.ok(deadlines[0] >= 12_000 && deadlines[0] <= 15_000, `deadline ${deadlines[0]} ms`);

  timers[0].abort();
  const [res, res2] = await Promise.all([first, sameWhileHung]);
  // Contract MetaCompsPage relies on: a failure answers with the bundled array itself
  assert.equal(res.comps, META_COMPS);
  assert.equal(res.failure, 'unavailable');
  assert.equal(res2.failure, 'unavailable');
  assert.equal(getPendingDataRequests(), 0);

  AbortSignal.timeout = realTimeout;
  const live = { id: 'live-test-comp', units: [], tier: 'S' };
  stubFetch(async () => json({ comps: [live], sync: { region: 'VN2', matchesSampled: 50 } }));
  const retried = await fetchMetaComps(params);
  assert.equal(retried.failure, undefined);
  assert.equal(retried.comps.length, 1);
  assert.equal(retried.comps[0].id, 'live-test-comp');
});

test('comps: a 503 is a load failure, never data', async () => {
  stubFetch(async () => json({ error: 'D1 down' }, 503));
  const res = await fetchMetaComps({ region: 'KR', tier: 'AUTO', lang: 'vi' });
  assert.equal(res.comps, META_COMPS);
  assert.equal(res.failure, 'unavailable');
});

test('every request carries an abort signal', async () => {
  const signals: Array<AbortSignal | null | undefined> = [];
  stubFetch(async (_url, init) => {
    signals.push(init?.signal);
    return json({ rows: [] });
  });
  await fetchEntityStats({ type: 'units', region: 'VN2', lang: 'vi' });
  await fetchTftPlayer('VN2', 'Signal#VN2', 'vi');
  assert.equal(signals.length, 2);
  for (const s of signals) assert.ok(s instanceof AbortSignal);
});

test('stats: empty rows from the server are "not enough games"; a 503 or offline is a load failure', async () => {
  stubFetch(async () => json({ rows: [], sync: { region: 'VN2', matchesSampled: 3 } }));
  const empty = await fetchEntityStats({ type: 'traits', region: 'VN2', lang: 'vi' });
  assert.deepEqual(empty.rows, []);
  assert.equal(empty.failure, undefined);

  stubFetch(async () => json({ error: 'busy' }, 503));
  const down = await fetchEntityStats({ type: 'traits', region: 'VN2', lang: 'vi' });
  assert.deepEqual(down.rows, []);
  assert.equal(down.failure, 'unavailable');

  stubFetch(async () => {
    throw new TypeError('Failed to fetch');
  });
  const offline = await fetchEntityStats({ type: 'items', region: 'VN2', lang: 'vi' });
  assert.equal(offline.failure, 'unavailable');

  // An unknown with* filter (400) and the filtered-miss limit (429) are failures too, never "not enough games"
  stubFetch(async () => json({ error: 'unknown filter' }, 400));
  const badFilter = await fetchEntityStats({ type: 'units', region: 'VN2', lang: 'vi', withItem: 'TFT_Item_Nope' });
  assert.equal(badFilter.failure, 'missing');
  stubFetch(async () => json({ error: 'slow down' }, 429));
  const limited = await fetchEntityStats({ type: 'units', region: 'VN2', lang: 'vi', withItem: 'TFT_Item_Limited' });
  assert.equal(limited.failure, 'unavailable');
});

test('player lookups: a failed lookup carries the status, code and the Riot ID the server tried', async () => {
  stubFetch(async () =>
    json({ mode: 'error', code: 'not_found', error: 'Không tìm thấy "Dinh#VN2" trên VN2.', riotIdTried: 'Dinh#VN2', tagAssumed: true }, 404)
  );
  const res = await fetchTftPlayer('VN2', 'Dinh tried', 'vi');
  assert.equal(res.status, 404);
  assert.equal(res.code, 'not_found');
  assert.equal(res.riotIdTried, 'Dinh#VN2');
  assert.equal(res.tagAssumed, true);
});

test('player lookups: only a 404 / bad Riot ID is "missing"', async () => {
  const cases: Array<[string, () => Promise<Response>, 'missing' | 'unavailable' | undefined]> = [
    ['404', async () => json({ mode: 'error', error: 'Không tìm thấy kỳ thủ' }, 404), 'missing'],
    ['400', async () => json({ mode: 'error', error: 'Riot ID không hợp lệ' }, 400), 'missing'],
    ['429', async () => json({ mode: 'error', error: 'Bạn tra cứu quá nhanh', retryAfterSec: 60 }, 429), 'unavailable'],
    ['502', async () => json({ mode: 'error', error: 'Lỗi máy chủ Riot VN2 (500).' }, 502), 'unavailable'],
    ['503 html', async () => new Response('<html>Service Unavailable</html>', { status: 503 }), 'unavailable'],
    [
      'offline',
      async () => {
        throw new TypeError('Failed to fetch');
      },
      'unavailable',
    ],
    // Nothing stored and Riot not asked (crawler) or unreachable: no proof the player does not exist
    ['200 no profile', async () => json({ mode: 'demo' }), 'unavailable'],
    ['200 profile', async () => json({ mode: 'live', profile: { riotId: 'A#VN2', matches: [] } }), undefined],
  ];
  for (const [name, answer, expected] of cases) {
    stubFetch(answer);
    const viaTft = await fetchTftPlayer('VN2', `Case ${name}#VN2`, 'vi');
    assert.equal(viaTft.failure, expected, `tft-player ${name}`);
    const viaRiot = await fetchRiotProfile(`Case ${name}#VN2`, 'VN2', 'vi');
    assert.equal(viaRiot.failure, expected, `riot/profile ${name}`);
  }
});

test('leaderboard: challengerFailed passes through only as a boolean', async () => {
  stubFetch(async () => json({ mode: 'live', entries: [], scope: 'apex', challengerFailed: true }));
  assert.equal((await fetchRiotLeaderboard('KR', 'vi')).challengerFailed, true);
  stubFetch(async () => json({ mode: 'live', entries: [], scope: 'apex', challengerFailed: false }));
  assert.equal((await fetchRiotLeaderboard('JP1', 'vi')).challengerFailed, false);
  stubFetch(async () => json({ mode: 'live', entries: [], scope: 'apex' }));
  assert.equal((await fetchRiotLeaderboard('NA1', 'vi')).challengerFailed, undefined);
});

test('a failed player lookup is asked again on the next call', async () => {
  const calls = stubFetch(async () => {
    throw new TypeError('Failed to fetch');
  });
  await fetchTftPlayer('VN2', 'Again#VN2', 'vi');
  await fetchTftPlayer('VN2', 'Again#VN2', 'vi');
  assert.equal(calls.length, 2);
});

test('a read is asked once more on a server error, and only then', async () => {
  // 5xx blip, then the answer
  let answers = [json({}, 500), json({ ok: true })];
  let calls = stubFetch(async () => answers.shift()!);
  assert.equal((await fetchReadWithRetry('/api/tft/insights?a=1')).status, 200);
  assert.equal(calls.length, 2);

  // Still failing: two requests, the failure is handed on
  answers = [json({}, 503), json({}, 503), json({ ok: true })];
  calls = stubFetch(async () => answers.shift()!);
  assert.equal((await fetchReadWithRetry('/api/tft/insights?a=2')).status, 503);
  assert.equal(calls.length, 2);

  // The retry itself drops: the first answer stands, nothing throws
  let n = 0;
  calls = stubFetch(async () => {
    if (n++ === 0) return json({}, 502);
    throw new TypeError('Failed to fetch');
  });
  assert.equal((await fetchReadWithRetry('/api/tft/insights?a=3')).status, 502);

  // Missing, too many requests, offline: one request
  for (const status of [404, 400, 429]) {
    calls = stubFetch(async () => json({}, status));
    assert.equal((await fetchReadWithRetry('/api/tft/stats?a=4')).status, status);
    assert.equal(calls.length, 1, `${status} is not retried`);
  }
  calls = stubFetch(async () => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(fetchReadWithRetry('/api/tft/stats?a=5'));
  assert.equal(calls.length, 1);
});

test('retryWhenOnline fires once, and not after cleanup', () => {
  const g = globalThis as unknown as { window?: EventTarget };
  const hadWindow = 'window' in g;
  g.window = new EventTarget();
  try {
    let runs = 0;
    retryWhenOnline(() => runs++);
    g.window.dispatchEvent(new Event('online'));
    g.window.dispatchEvent(new Event('online'));
    assert.equal(runs, 1);

    let cleanedRuns = 0;
    const cleanup = retryWhenOnline(() => cleanedRuns++);
    cleanup();
    g.window.dispatchEvent(new Event('online'));
    assert.equal(cleanedRuns, 0);
  } finally {
    if (!hadWindow) delete g.window;
  }
});
