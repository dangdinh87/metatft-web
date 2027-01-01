import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claimCronTick, runRebuildSchedule } from '../src/lib/stats/data-pipeline-tick';
import { RANK_BRACKETS } from '../src/lib/rank-brackets';
import { NodeSqliteAdapter } from '../src/lib/db/nodeSqlite';
import type { DbAdapter } from '../src/lib/db/adapter';

/** In-memory api_snapshots: the only table runRebuildSchedule touches */
function fakeDb(initial: Record<string, unknown> = {}): DbAdapter & { snap: Map<string, string> } {
  const snap = new Map<string, string>(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    kind: 'node-sqlite',
    snap,
    ensureInitialized: async () => undefined,
    queryAll: async () => [],
    queryFirst: async (_sql: string, params?: unknown[]) => {
      const v = snap.get(String(params?.[0]));
      return (v ? { body_json: v, updated_at: 0 } : null) as never;
    },
    execute: async (_sql: string, params?: unknown[]) => {
      snap.set(String(params?.[0]), String(params?.[1]));
      return { changes: 1 };
    },
    batch: async () => undefined,
  };
}

const HOUR = 3_600_000;
/** Overload retries wait 11 s for real: not in tests */
const fast = { sleep: async () => undefined };

test('a rebuild that keeps failing no longer starves the other servers (GLOBAL, 04–08/12)', async () => {
  const now = 100 * HOUR;
  // GLOBAL is the oldest default tier list and fails; VN2 and KR are due too
  const db = fakeDb({ 'rebuild-state': { 'GLOBAL|ALL': now - 90 * HOUR, 'VN2|ALL': now - 80 * HOUR, 'KR|ALL': now - 70 * HOUR } });
  const calls: string[] = [];
  const rebuild = async (region: string) => {
    calls.push(region);
    if (region === 'GLOBAL') throw new Error('D1_ERROR: D1 DB is overloaded.');
  };
  const regions = ['VN2', 'KR', 'GLOBAL'] as never[];

  const t1 = await runRebuildSchedule(db, regions, now, rebuild, fast);
  assert.deepEqual(t1.done.filter((k) => k.endsWith('|ALL')), ['VN2|ALL']);
  assert.match(t1.failed[0], /GLOBAL\|ALL: D1_ERROR/);
  assert.ok(t1.stale.some((s) => s.startsWith('GLOBAL|ALL') && s.includes('overloaded')), 'stale GLOBAL reported with its error');

  // Next tick (10 min later): GLOBAL cools down, so KR gets its turn instead of GLOBAL failing again
  calls.length = 0;
  const t2 = await runRebuildSchedule(db, regions, now + 10 * 60_000, rebuild, fast);
  assert.ok(!calls.includes('GLOBAL'));
  assert.ok(t2.done.includes('KR|ALL'));

  // After the cool-down it is tried again, and a success clears the stored error
  const ok = async () => undefined;
  const t3 = await runRebuildSchedule(db, regions, now + 40 * 60_000, ok, fast);
  assert.ok(t3.done.includes('GLOBAL|ALL'));
  const state = JSON.parse(db.snap.get('rebuild-state')!);
  assert.equal(state['err:GLOBAL|ALL'], undefined);
  assert.equal(state['fail:GLOBAL|ALL'], undefined);
});

test('a rebuild cut off with the Worker is recorded and set aside; the others keep their turns (08/12)', async () => {
  const now = 200 * HOUR;
  const db = fakeDb({
    'rebuild-state': { 'VN2|ALL': now - 3 * HOUR, 'KR|ALL': now - 9 * HOUR, 'GLOBAL|ALL': now - 2 * HOUR },
  });
  const regions = ['VN2', 'KR', 'GLOBAL'] as never[];
  // Tick 1: KR is started, then the Worker is stopped inside its rebuild (the promise never settles)
  const hang = (region: string) => (region === 'KR' ? new Promise<void>(() => undefined) : Promise.resolve());
  void runRebuildSchedule(db, regions, now, hang);
  await new Promise((r) => setTimeout(r, 10));
  const mid = JSON.parse(db.snap.get('rebuild-state')!);
  assert.equal(mid['start:KR|ALL'], now, 'start mark saved before the rebuild runs');

  // Tick 2 (10 min later, tick 1 may still be running): KR is not started a second time
  const t2calls: string[] = [];
  await runRebuildSchedule(db, regions, now + 10 * 60_000, async (region: string) => {
    t2calls.push(region);
  });
  assert.ok(!t2calls.includes('KR'));
  assert.equal(JSON.parse(db.snap.get('rebuild-state')!)['start:KR|ALL'], now, 'start time kept');

  // Tick 3 (20 min after the start): KR is reported as cut off and skipped
  const calls: string[] = [];
  const t = await runRebuildSchedule(db, regions, now + 20 * 60_000, async (region: string) => {
    calls.push(region);
  });
  assert.match(t.failed[0], /KR\|ALL: cut off/);
  assert.ok(!calls.includes('KR'));
  assert.ok(t.done.every((k) => !k.startsWith('KR')));
  const state = JSON.parse(db.snap.get('rebuild-state')!);
  assert.equal(state['start:KR|ALL'], undefined);
  // still set aside two hours later (6 h wait for a cut-off rebuild), tried again after
  const later = await runRebuildSchedule(db, regions, now + 2 * HOUR, async () => undefined);
  assert.ok(!later.done.includes('KR|ALL'));
  const after = await runRebuildSchedule(db, regions, now + 7 * HOUR, async () => undefined);
  assert.ok(after.done.includes('KR|ALL'));
  assert.equal(JSON.parse(db.snap.get('rebuild-state')!)['retry:KR|ALL'], undefined);
});

test('an overloaded state read skips the tick and never wipes the stored state (08/12)', async () => {
  const now = 300 * HOUR;
  const db = fakeDb({ 'rebuild-state': { 'VN2|ALL': now - 2 * HOUR, 'KR|ALL': now - 3 * HOUR } });
  const before = db.snap.get('rebuild-state');
  const readFails = { ...db, queryFirst: async () => { throw new Error('D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window.'); } };
  const calls: string[] = [];
  const t = await runRebuildSchedule(readFails as never, ['VN2', 'KR'] as never[], now, async (r: string) => { calls.push(r); }, fast);
  assert.deepEqual(calls, []);
  assert.match(t.failed[0], /rebuild-state: not read/);
  assert.equal(db.snap.get('rebuild-state'), before);
});

test('a rebuild hit by a D1 overload is retried once after the 10 s window', async () => {
  const now = 400 * HOUR;
  const db = fakeDb({ 'rebuild-state': { 'VN2|ALL': now - 2 * HOUR } });
  let tries = 0;
  const waits: number[] = [];
  const t = await runRebuildSchedule(db, ['VN2'] as never[], now, async () => {
    tries += 1;
    if (tries === 1) throw new Error('D1_ERROR: D1 DB is overloaded.');
  }, { sleep: async (ms: number) => { waits.push(ms); } });
  assert.ok(t.done.includes('VN2|ALL'));
  assert.ok(waits[0] >= 10_000);
});

test('a state write that keeps failing stops the tick and says so', async () => {
  const now = 500 * HOUR;
  const db = fakeDb({ 'rebuild-state': { 'VN2|ALL': now - 2 * HOUR, 'KR|ALL': now - 3 * HOUR } });
  const writeFails = { ...db, execute: async () => { throw new Error('D1_ERROR: D1 DB is overloaded.'); } };
  const calls: string[] = [];
  const t = await runRebuildSchedule(writeFails as never, ['VN2', 'KR'] as never[], now, async (r: string) => { calls.push(r); }, fast);
  assert.deepEqual(calls, [], 'nothing rebuilt when even the start mark cannot be saved');
  assert.match(t.failed.join(' '), /rebuild-state: not saved/);
});

test('a failing rebuild backs off 30 min → 2 h → 6 h → 24 h, kept in the stored state (P1-6)', async () => {
  const MIN = 60_000;
  let now = 600 * HOUR;
  const db = fakeDb({ 'rebuild-state': { 'VN2|ALL': now - 2 * HOUR } });
  // Only the default list fails; the other brackets (never built here) just rebuild
  const fails = async (_r: string, bracket: string) => {
    if (bracket === 'ALL') throw new Error('D1_ERROR: D1 DB is overloaded.');
  };
  const state = () => JSON.parse(db.snap.get('rebuild-state')!);
  const tick = (at: number) => runRebuildSchedule(db, ['VN2'] as never[], at, fails, fast);

  await tick(now);
  assert.equal(state()['retry:VN2|ALL'], 30 * MIN);
  assert.equal(state()['fails:VN2|ALL'], 1);
  assert.equal(state()['since:VN2|ALL'], now);
  for (const [wait, next] of [[30 * MIN, 2 * HOUR], [2 * HOUR, 6 * HOUR], [6 * HOUR, 24 * HOUR], [24 * HOUR, 24 * HOUR]]) {
    // one minute before the wait ends: not tried
    const early = await tick(now + wait - MIN);
    assert.deepEqual(early.failed, []);
    now += wait;
    const t = await tick(now);
    assert.match(t.failed[0], /VN2\|ALL/);
    assert.equal(state()['retry:VN2|ALL'], next);
  }
  assert.equal(state()['fails:VN2|ALL'], 5);
  // a success clears the whole failure record
  await runRebuildSchedule(db, ['VN2'] as never[], now + 25 * HOUR, async () => undefined, fast);
  for (const f of ['fail', 'err', 'retry', 'fails', 'since']) assert.equal(state()[`${f}:VN2|ALL`], undefined, f);
});

test('a failing key is not re-run at once on a D1 overload (each try of a 17 s scan counts)', async () => {
  const now = 700 * HOUR;
  const db = fakeDb({ 'rebuild-state': { 'VN2|ALL': now - 5 * HOUR, 'fail:VN2|ALL': now - 3 * HOUR, 'fails:VN2|ALL': 2, 'retry:VN2|ALL': 2 * HOUR } });
  let tries = 0;
  await runRebuildSchedule(db, ['VN2'] as never[], now, async (_r: string, bracket: string) => {
    if (bracket !== 'ALL') return;
    tries += 1;
    throw new Error('D1_ERROR: D1 DB is overloaded.');
  }, fast);
  assert.equal(tries, 1);
});

test('a key that never rebuilt and keeps failing no longer heads every tick (GLOBAL|GRANDMASTER, 03–10/12)', async () => {
  const now = 800 * HOUR;
  // Every other bracket is a day old; GLOBAL|GRANDMASTER has no success, only an old failure
  const initial: Record<string, number | string> = {
    'VN2|ALL': now - 10 * 60_000,
    'GLOBAL|ALL': now - 10 * 60_000,
    'fail:GLOBAL|GRANDMASTER': now - 3 * HOUR,
    'err:GLOBAL|GRANDMASTER': 'D1_ERROR: D1 DB is overloaded.',
  };
  const brackets = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
  for (const r of ['VN2', 'GLOBAL']) for (const b of brackets) if (`${r}|${b}` !== 'GLOBAL|GRANDMASTER') initial[`${r}|${b}`] = now - 30 * HOUR;
  const db = fakeDb({ 'rebuild-state': initial });
  const calls: string[] = [];
  const t = await runRebuildSchedule(db, ['VN2', 'GLOBAL'] as never[], now, async (r: string, b: string) => {
    calls.push(`${r}|${b}`);
  }, fast);
  // Oldest-first alone picked it (age "since 1970") ahead of the 30-hour-old brackets on every tick
  // All four slots go to the 30-hour-old brackets (16 of them due), never to the stuck key
  assert.equal(calls.length, 4);
  assert.ok(!calls.includes('GLOBAL|GRANDMASTER'), calls.join(', '));
  for (const c of calls) assert.match(c, /^(VN2|GLOBAL)\|/);
  for (const c of calls) assert.ok(t.done.includes(c));
  // ...and it is reported, with its error, even though it is not a default tier list
  assert.ok(t.stale.some((s) => s.startsWith('GLOBAL|GRANDMASTER never rebuilt') && s.includes('overloaded')), t.stale.join('\n'));
});

test('a key failing for over a day is reported; a fresh failure of a built key is not', async () => {
  const now = 900 * HOUR;
  const db = fakeDb({
    'rebuild-state': {
      'VN2|ALL': now - 10 * 60_000,
      'VN2|MASTER': now - 50 * HOUR,
      'since:VN2|MASTER': now - 26 * HOUR,
      'fail:VN2|MASTER': now - 2 * HOUR,
      'fails:VN2|MASTER': 4,
      'retry:VN2|MASTER': 24 * HOUR,
      'err:VN2|MASTER': 'D1_ERROR: D1 DB is overloaded.',
      'VN2|DIAMOND': now - 26 * HOUR,
      'since:VN2|DIAMOND': now - 1 * HOUR,
      'fail:VN2|DIAMOND': now - 1 * HOUR,
      'fails:VN2|DIAMOND': 1,
      'retry:VN2|DIAMOND': 2 * HOUR,
    },
  });
  const t = await runRebuildSchedule(db, ['VN2'] as never[], now, async () => undefined, fast);
  const master = t.stale.find((s) => s.startsWith('VN2|MASTER'));
  assert.ok(master, t.stale.join('\n'));
  assert.match(master!, /rebuild stuck: failing 26h, 4 tries in a row, next try in ~22h — D1_ERROR/);
  assert.ok(!t.stale.some((s) => s.startsWith('VN2|DIAMOND')));
});

test('rank brackets rebuild after 3 h and fill the slots the default lists leave (4 a tick, 14/12)', async () => {
  const now = 1000 * HOUR;
  const brackets = ['GOLD', 'EMERALD', 'DIAMOND', 'MASTER'];
  const state: Record<string, number> = { 'VN2|ALL': now - 2 * HOUR, 'KR|ALL': now - 10 * 60_000 };
  for (const b of brackets) state[`VN2|${b}`] = now - 4 * HOUR;
  state['KR|GOLD'] = now - 2 * HOUR; // not due yet
  const db = fakeDb({ 'rebuild-state': state });
  const calls: string[] = [];
  const t = await runRebuildSchedule(db, ['VN2', 'KR'] as never[], now, async (r: string, b: string) => { calls.push(`${r}|${b}`); }, fast);
  // One default list due → three bracket slots, oldest first; KR|GOLD (2 h old) waits
  assert.equal(calls.length, 4);
  assert.equal(calls[0], 'VN2|ALL');
  assert.ok(!calls.includes('KR|GOLD'));
  assert.equal(t.done.length, 4);

  // Two default lists due → only two bracket slots
  const db2 = fakeDb({ 'rebuild-state': { ...state, 'KR|ALL': now - 2 * HOUR } });
  const calls2: string[] = [];
  await runRebuildSchedule(db2, ['VN2', 'KR'] as never[], now, async (r: string, b: string) => { calls2.push(`${r}|${b}`); }, fast);
  assert.equal(calls2.length, 4);
  assert.deepEqual(calls2.slice(0, 2).sort(), ['KR|ALL', 'VN2|ALL']);
});

test('no rank bracket starts once the tick has run past its time budget; default lists still do', async () => {
  const now = 1100 * HOUR;
  const state: Record<string, number> = { 'VN2|ALL': now - 2 * HOUR, 'KR|ALL': now - 2 * HOUR, 'VN2|GOLD': now - 5 * HOUR, 'VN2|MASTER': now - 5 * HOUR };
  const db = fakeDb({ 'rebuild-state': state });
  const calls: string[] = [];
  await runRebuildSchedule(db, ['VN2', 'KR'] as never[], now, async (r: string, b: string) => {
    calls.push(`${r}|${b}`);
    await new Promise((res) => setTimeout(res, 15));
  }, { ...fast, bracketBudgetMs: 10 });
  assert.deepEqual(calls.sort(), ['KR|ALL', 'VN2|ALL']);
  const saved = JSON.parse(db.snap.get('rebuild-state')!);
  assert.equal(saved['VN2|GOLD'], now - 5 * HOUR, 'skipped bracket keeps its old time, so it goes first next tick');
  assert.ok(!('start:VN2|GOLD' in saved));
});

test('two runs of one cron tick: only the first claims it (Cloudflare ran 00:10 twice on 15/12)', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  const [a, b] = await Promise.all([claimCronTick(db, 500), claimCronTick(db, 500)]);
  assert.deepEqual([a, b].sort(), [false, true]);
  assert.equal(await claimCronTick(db, 500), false, 'a late duplicate is skipped too');
  assert.equal(await claimCronTick(db, 501), true, 'the next tick runs');
  assert.equal(await claimCronTick(db, 499), false, 'an older slot never runs after a newer one');
});

test('a rebuild whose tier list was written is not reported cut off (KR|ALL 15/12 00:34)', async () => {
  const now = 100 * HOUR;
  const started = now - 20 * 60_000;
  // A second run of the tick left `start:KR|ALL` behind, although KR's list was written 3 min after it began
  const db = fakeDb({ 'rebuild-state': { 'KR|ALL': started - HOUR, 'start:KR|ALL': started, 'VN2|ALL': started } });
  const writtenAt = async (region: string) => (region === 'KR' ? started + 3 * 60_000 : 0);
  const r = await runRebuildSchedule(db, ['VN2', 'KR'] as never[], now, async () => undefined, { ...fast, writtenAt });
  assert.ok(!r.failed.some((f) => /cut off/.test(f)), r.failed.join('; '));
  const state = JSON.parse(db.snap.get('rebuild-state')!);
  assert.equal(state['start:KR|ALL'], undefined);
  assert.equal(state['err:KR|ALL'], undefined);
  assert.equal(state['KR|ALL'], started);

  // Not written: still a cut-off, held back for hours
  const db2 = fakeDb({ 'rebuild-state': { 'KR|ALL': started - HOUR, 'start:KR|ALL': started } });
  const r2 = await runRebuildSchedule(db2, ['KR'] as never[], now, async () => undefined, { ...fast, writtenAt: async () => started - HOUR });
  assert.ok(r2.failed.some((f) => /KR\|ALL: cut off/.test(f)));
});

test('a key already marked cut off heals once its tier list turns out written', async () => {
  const now = 100 * HOUR;
  const fail = now - 30 * 60_000;
  const msg = 'cut off mid-rebuild (Worker stopped: time or query limit)';
  const db = fakeDb({
    'rebuild-state': { 'KR|ALL': fail - HOUR, 'fail:KR|ALL': fail, 'fails:KR|ALL': 1, 'since:KR|ALL': fail, 'retry:KR|ALL': 6 * HOUR, 'err:KR|ALL': msg },
  });
  const calls: string[] = [];
  const r = await runRebuildSchedule(db, ['KR'] as never[], now, async (region, bracket) => void calls.push(`${region}|${bracket}`), {
    ...fast,
    writtenAt: async () => fail + 3 * 60_000,
  });
  const state = JSON.parse(db.snap.get('rebuild-state')!);
  assert.equal(state['err:KR|ALL'], undefined);
  assert.equal(state['KR|ALL'], fail);
  assert.ok(!calls.includes('KR|ALL'), 'built 30 min ago: not due yet');
  assert.ok(!r.stale.some((s) => s.startsWith('KR|ALL')));
});

test('rank brackets rebuild every 3 h on VN2, 12 h on GLOBAL, daily on the other servers (25/12, 01/01)', async () => {
  const now = 2000 * HOUR;
  const run = async (hours: Record<string, number>) => {
    const state: Record<string, number> = {};
    for (const r of ['VN2', 'KR', 'GLOBAL']) for (const b of RANK_BRACKETS) state[`${r}|${b}`] = now - 10 * 60_000;
    for (const [k, h] of Object.entries(hours)) state[k] = now - h * HOUR;
    const calls: string[] = [];
    await runRebuildSchedule(fakeDb({ 'rebuild-state': state }), ['VN2', 'KR', 'GLOBAL'] as never[], now, async (r: string, b: string) => { calls.push(`${r}|${b}`); }, fast);
    return calls;
  };
  // KR's bracket waits for its day; its default list does not
  assert.deepEqual((await run({ 'VN2|MASTER': 4, 'GLOBAL|MASTER': 13, 'KR|MASTER': 20, 'KR|ALL': 1 })).sort(), ['GLOBAL|MASTER', 'KR|ALL', 'VN2|MASTER']);
  // GLOBAL's too, but not its default list (01/01/2027: 72 rebuilds a day for 65 views of all its lists)
  assert.deepEqual((await run({ 'GLOBAL|MASTER': 4, 'GLOBAL|ALL': 1 })).sort(), ['GLOBAL|ALL']);
  assert.deepEqual(await run({ 'GLOBAL|MASTER': 11 }), []);
  assert.deepEqual(await run({ 'KR|MASTER': 25 }), ['KR|MASTER']);
  // Day-old quiet brackets coming due together do not push the busy ones back
  const busy = await run({ 'KR|IRON': 26, 'KR|BRONZE': 26, 'KR|SILVER': 26, 'KR|DIAMOND': 26, 'KR|MASTER': 26, 'VN2|MASTER': 5, 'GLOBAL|MASTER': 20 });
  assert.deepEqual(busy.slice(0, 2).sort(), ['GLOBAL|MASTER', 'VN2|MASTER']);
  assert.equal(busy.length, 4);
});
