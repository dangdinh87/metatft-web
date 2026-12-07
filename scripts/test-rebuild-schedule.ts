import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runRebuildSchedule } from '../src/lib/stats/data-pipeline-tick';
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

  const t1 = await runRebuildSchedule(db, regions, now, rebuild);
  assert.deepEqual(t1.done.filter((k) => k.endsWith('|ALL')), ['VN2|ALL']);
  assert.match(t1.failed[0], /GLOBAL\|ALL: D1_ERROR/);
  assert.ok(t1.stale.some((s) => s.startsWith('GLOBAL|ALL') && s.includes('overloaded')), 'stale GLOBAL reported with its error');

  // Next tick (10 min later): GLOBAL cools down, so KR gets its turn instead of GLOBAL failing again
  calls.length = 0;
  const t2 = await runRebuildSchedule(db, regions, now + 10 * 60_000, rebuild);
  assert.ok(!calls.includes('GLOBAL'));
  assert.ok(t2.done.includes('KR|ALL'));

  // After the cool-down it is tried again, and a success clears the stored error
  const ok = async () => undefined;
  const t3 = await runRebuildSchedule(db, regions, now + 40 * 60_000, ok);
  assert.ok(t3.done.includes('GLOBAL|ALL'));
  const state = JSON.parse(db.snap.get('rebuild-state')!);
  assert.equal(state['err:GLOBAL|ALL'], undefined);
  assert.equal(state['fail:GLOBAL|ALL'], undefined);
});
