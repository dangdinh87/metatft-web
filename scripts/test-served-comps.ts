/**
 * The finished tier list served from one stamped row (src/lib/clustering/served-comps.ts): the same list as computing
 * it, and never an old one under a new stamp. Run: npm run test:served-comps
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { META_COMPS } from '../src/data/metaComps';
import { tftData } from '../src/data/gameData';
import { getClusteredMetaComps, getServedCompsJson } from '../src/lib/clustering/meta-engine';
import { openServed, sealServed, servedStamp } from '../src/lib/clustering/served-comps';
import { readSplusOverlay } from '../src/lib/consensus/daily-splus-job';
import { replaceRegionMetaClusters, type DbAdapter } from '../src/lib/db/adapter';
import { NodeSqliteAdapter } from '../src/lib/db/nodeSqlite';
import type { MetaComp, StatsRegion } from '../src/types/tft';

const HOUR = 3_600_000;
const NOW = Date.now();

/** Tier list of `region` as a rebuild stores it: every bundled comp with numbers, `shift` added to the placements */
async function storeList(db: DbAdapter, region: string, builtAt: number, shift = 0, bracket = 'ALL') {
  const rows = META_COMPS.slice(0, 30).map((c, i) => {
    const avgPlace = Math.round((3.9 + i * 0.03 + shift) * 100) / 100;
    const comp: MetaComp = { ...c, avgPlace, top4Rate: 60, winRate: 12, pickRate: 3, gamesSampled: 4000, lowSample: false, isLiveClustered: true, tier: i < 6 ? 'S' : 'B' };
    return { region, cluster_id: c.id, tier_filter: bracket, payload_json: JSON.stringify(comp), games_sampled: 4000, avg_place: avgPlace, updated_at: builtAt };
  });
  await replaceRegionMetaClusters(db, region, bracket, rows);
}
const snapshot = (db: DbAdapter, key: string, body: unknown, at: number) =>
  db.execute(
    'INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json, updated_at = excluded.updated_at',
    [key, typeof body === 'string' ? body : JSON.stringify(body), at]
  );
/** The counts line getMetaSyncStatus reads instead of counting matches */
const storeCounts = (db: DbAdapter, region: string, matchesSampled: number, bracket = 'ALL') =>
  snapshot(db, `sync-counts:${region}:${bracket}`, { status: { region, matchesSampled, participantsSampled: matchesSampled * 8, setNumber: tftData.setNumber, source: 'live-sqlite' }, latestPatch: null }, NOW);
const storeSplus = (db: DbAdapter, picks: string[], at: number) =>
  snapshot(db, 'splus:daily', { computedAt: at, day: '2027-01-01', picks, consensus: {}, highVotes: {}, archetypes: [], candidates: [], sources: [] }, at);
const storeHistory = (db: DbAdapter, region: string, days: Record<string, Record<string, string>>, at: number) =>
  snapshot(db, `tier-history:${region}`, { days }, at);

async function seeded(regions: string[] = ['VN2']): Promise<NodeSqliteAdapter> {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  for (const r of regions) {
    await storeList(db, r, NOW - HOUR);
    await storeCounts(db, r, 900);
  }
  return db;
}

/** `db` with every SQL text logged, and `before` run ahead of each statement (to fail one, or change data between two) */
function spied(db: DbAdapter, before: (sql: string, params: unknown[]) => void | Promise<void> = () => undefined) {
  const sql: string[] = [];
  const run = (key: 'queryFirst' | 'queryAll' | 'execute') => async (text: string, params: unknown[] = []) => {
    sql.push(text);
    await before(text, params);
    return (db[key] as (s: string, p: unknown[]) => Promise<never>).call(db, text, params);
  };
  const adapter: DbAdapter = {
    kind: db.kind,
    ensureInitialized: () => db.ensureInitialized(),
    batch: (s) => db.batch(s),
    queryFirst: run('queryFirst'),
    queryAll: run('queryAll'),
    execute: run('execute'),
  };
  return { db: adapter, sql };
}
const readsList = (sql: string[]) => sql.some((s) => /SELECT payload_json FROM meta_clusters_by_rank/.test(s));

/** `served` option whose background writes the test can wait for */
function serving(codeVersion = 'v1') {
  const work: Promise<unknown>[] = [];
  return { served: { codeVersion, waitUntil: (p: Promise<unknown>) => void work.push(p) }, settled: () => Promise.all(work), work };
}
const storedRow = (db: DbAdapter, region = 'VN2', bracket = 'ALL') =>
  db.queryFirst<{ body_json: string }>('SELECT body_json FROM api_snapshots WHERE key = ?', [`served-comps:${region}:${bracket}`]);
const stampOf = (row: { body_json: string } | null) => (row ? (JSON.parse(row.body_json) as { stamp: string }).stamp : null);
/** As JSON: a stored list cannot carry `undefined` fields, and neither can a response */
const json = (comps: MetaComp[]) => JSON.parse(JSON.stringify(comps)) as MetaComp[];

/** One served read, its background write finished */
async function read(db: DbAdapter, opts: { region?: StatsRegion; tier?: string; ranks?: string } = {}, version = 'v1') {
  const s = serving(version);
  const out = await getClusteredMetaComps(db, { region: 'VN2', ...opts, served: s.served });
  await s.settled();
  return { ...out, wrote: s.work.length };
}

test('the second read answers from the stored row, the same list, without reading the tier list', async () => {
  const db = await seeded();
  const plain = await getClusteredMetaComps(db, { region: 'VN2' });
  const first = await read(db);
  assert.equal(first.wrote, 1);
  const spy = spied(db);
  const second = await read(spy.db);
  assert.equal(second.wrote, 0);
  assert.equal(readsList(spy.sql), false);
  assert.deepEqual(first.comps, plain.comps);
  assert.deepEqual(second.comps, json(plain.comps));
  assert.deepEqual(second.sync, plain.sync);
  assert.ok(second.comps.length > 10);
});

test('the stored list is never used after a part of its stamp changed', async () => {
  const db = await seeded();
  await storeSplus(db, [], NOW - 5 * HOUR);
  await storeHistory(db, 'VN2', {}, NOW - 5 * HOUR);
  let last = stampOf((await read(db), await storedRow(db)));
  const recomputes = async (what: string, version = 'v1') => {
    const spy = spied(db);
    await read(spy.db, {}, version);
    assert.ok(readsList(spy.sql), `${what}: computed again`);
    const stamp = stampOf(await storedRow(db));
    assert.notEqual(stamp, last, `${what}: stored under its new stamp`);
    last = stamp;
    const again = spied(db);
    await read(again.db, {}, version);
    assert.equal(readsList(again.sql), false, `${what}: then served from the row`);
  };
  await storeList(db, 'VN2', NOW - 1000, 0.1);
  await recomputes('tier list rebuilt');
  await storeSplus(db, [], NOW - HOUR);
  await recomputes('S+ job ran');
  await storeHistory(db, 'VN2', { '2027-01-01': {} }, NOW - HOUR);
  await recomputes('tier snapshot taken');
  await recomputes('new deploy', 'v2');
  const label = tftData.patchLabel;
  tftData.patchLabel = `${label} x`;
  try {
    await recomputes('patch label', 'v2');
  } finally {
    tftData.patchLabel = label;
  }
});

test("a new S+ pick is in the list stored under its stamp, though this isolate still holds yesterday's picks", async () => {
  const db = await seeded();
  const id = (await getClusteredMetaComps(db, { region: 'VN2' })).comps.find((c) => c.tier === 'S')!.id;
  await storeSplus(db, [], NOW - 5 * HOUR);
  // Past any copy an earlier test left in memory
  const realNow = Date.now;
  Date.now = () => NOW + 6 * 60_000;
  try {
    assert.deepEqual((await readSplusOverlay(db)).picks, []);
    await storeSplus(db, [id], NOW - 1000);
    assert.deepEqual((await readSplusOverlay(db)).picks, [], 'the in-memory copy is the old one');
    const { comps } = await read(db);
    assert.equal(comps.find((c) => c.id === id)?.tier, 'S+');
    const again = await read(db);
    assert.equal(again.wrote, 0);
    assert.equal(again.comps.find((c) => c.id === id)?.tier, 'S+');
  } finally {
    Date.now = realNow;
  }
});

test("a new tier history is in the arrows stored under its stamp, though this isolate still holds the older one", async () => {
  const db = await seeded();
  const id = (await getClusteredMetaComps(db, { region: 'VN2' })).comps.find((c) => c.tier === 'S')!.id;
  const arrow = (comps: MetaComp[]) => comps.find((c) => c.id === id)?.tierMove;
  await storeHistory(db, 'VN2', { '2026-12-31': { [id]: 'S' } }, NOW - 5 * HOUR);
  // Past any copy an earlier test left in memory
  const realNow = Date.now;
  Date.now = () => NOW + HOUR;
  try {
    const usual = async () => arrow((await getClusteredMetaComps(db, { region: 'VN2' })).comps);
    assert.equal(await usual(), undefined);
    await storeHistory(db, 'VN2', { '2026-12-31': { [id]: 'S' }, '2027-01-01': { [id]: 'B' } }, NOW - 1000);
    assert.equal(await usual(), undefined, 'the in-memory copy is the old one');
    assert.equal(arrow((await read(db)).comps), 'up');
    const again = await read(db);
    assert.equal(again.wrote, 0);
    assert.equal(arrow(again.comps), 'up');
  } finally {
    Date.now = realNow;
  }
});

test('a rebuild landing between the stamp and the data: the row keeps the old stamp, the next read computes again', async () => {
  const db = await seeded();
  let raced = false;
  const spy = spied(db, async (sql) => {
    if (raced || !/SELECT payload_json FROM meta_clusters_by_rank/.test(sql)) return;
    raced = true;
    await storeList(db, 'VN2', NOW - 1000, 0.2);
  });
  await read(spy.db);
  assert.ok(raced);
  const next = spied(db);
  const second = await read(next.db);
  assert.ok(readsList(next.sql));
  assert.deepEqual(second.comps, (await getClusteredMetaComps(db, { region: 'VN2' })).comps);
});

test('a failed read of the S+ picks or the tier history is never stored', async () => {
  for (const key of ['splus:daily', 'tier-history:VN2']) {
    const db = await seeded();
    await storeSplus(db, [], NOW - 5 * HOUR);
    await storeHistory(db, 'VN2', {}, NOW - 5 * HOUR);
    await getClusteredMetaComps(db, { region: 'VN2' }); // leaves a good copy in memory, as a busy isolate has
    const spy = spied(db, (sql, params) => {
      if (/SELECT body_json, updated_at FROM api_snapshots/.test(sql) && params[0] === key) throw new Error('D1_ERROR: D1 DB is overloaded.');
    });
    const out = await read(spy.db);
    assert.ok(out.comps.length > 10, `${key}: the visitor still gets the list`);
    assert.equal(out.wrote, 0, `${key}: nothing stored`);
    assert.equal(await storedRow(db), null);
  }
});

test('a cut, corrupt or unreadable row is computed again; a failed write still answers', async () => {
  const db = await seeded();
  const want = json((await read(db)).comps);
  const good = (await storedRow(db))!.body_json;
  const cutInsideAList = good.slice(0, good.lastIndexOf(']}', good.length - 3) + 2);
  for (const bad of [good.slice(0, 900), cutInsideAList, good.slice(0, -1), 'null', '']) {
    await snapshot(db, 'served-comps:VN2:ALL', bad, NOW);
    const out = await read(db);
    assert.equal(out.wrote, 1);
    assert.deepEqual(json(out.comps), want);
    assert.equal((await storedRow(db))!.body_json, good);
  }
  const noStamp = spied(db, (sql) => {
    if (/AS built/.test(sql)) throw new Error('D1_ERROR: D1 DB is overloaded.');
  });
  const blind = await read(noStamp.db);
  assert.equal(blind.wrote, 0);
  assert.deepEqual(json(blind.comps), want);

  const noWrite = spied(db, (sql) => {
    if (/^\s*INSERT INTO api_snapshots/.test(sql)) throw new Error('D1_ERROR: D1 DB is overloaded.');
  });
  await storeList(db, 'VN2', NOW - 500, 0);
  const s = serving();
  const out = await getClusteredMetaComps(noWrite.db, { region: 'VN2', served: s.served });
  await s.settled(); // does not reject
  assert.deepEqual(json(out.comps).map((c) => c.id), want.map((c) => c.id));
});

test("a server without its own list shows GLOBAL's and stores nothing under its name", async () => {
  const db = await seeded(['GLOBAL']);
  // No list at all, then a stored list with no counted match behind it
  for (const prepare of [async () => storeCounts(db, 'KR', 0), async () => storeList(db, 'KR', NOW - HOUR, 1)]) {
    await prepare();
    const out = await read(db, { region: 'KR' });
    assert.equal(out.wrote, 0);
    assert.equal(await storedRow(db, 'KR'), null);
    assert.deepEqual(out.comps, (await getClusteredMetaComps(db, { region: 'GLOBAL' })).comps);
  }
});

test('a rank bracket has its own row and no arrows; a free rank pick is never stored', async () => {
  const db = await seeded();
  await storeList(db, 'VN2', NOW - HOUR, 0.4, 'MASTER');
  await storeCounts(db, 'VN2', 300, 'MASTER');
  await read(db);
  const master = await read(db, { tier: 'MASTER' });
  assert.equal(master.wrote, 1);
  assert.notDeepEqual(master.comps[0].avgPlace, (await read(db)).comps[0].avgPlace);
  // The 06:00 snapshot only moves the default list's arrows
  const snapshotOfD = Object.fromEntries(master.comps.map((c) => [c.id, 'D']));
  await storeHistory(db, 'VN2', { '2027-01-01': snapshotOfD }, NOW - 1000);
  assert.equal((await read(db, { tier: 'MASTER' })).wrote, 0);
  const list = await read(db);
  assert.equal(list.wrote, 1);
  assert.ok(list.comps.some((c) => c.tierMove === 'up'));
  // Computed with that history there, not only stored before it
  const recomputed = await read(db, { tier: 'MASTER' }, 'v2');
  assert.equal(recomputed.wrote, 1);
  assert.ok(recomputed.comps.every((c) => !c.tierMove));
  assert.equal((await read(db, { ranks: '4,7' })).wrote, 0);
  const rows = await db.queryAll<{ key: string }>("SELECT key FROM api_snapshots WHERE key LIKE 'served-comps:%' ORDER BY key");
  assert.deepEqual(rows.map((r) => r.key), ['served-comps:VN2:ALL', 'served-comps:VN2:MASTER']);
});

test('the joined JSON is the response body it replaces, on a computed and on a stored read', async () => {
  const db = await seeded();
  const { comps, sync } = await getClusteredMetaComps(db, { region: 'VN2' });
  for (const wrote of [1, 0]) {
    const s = serving();
    const out = await getServedCompsJson(db, { region: 'VN2', served: s.served });
    await s.settled();
    assert.equal(s.work.length, wrote);
    assert.equal(`{"comps":${out.compsJson},"sync":${JSON.stringify(out.sync)}}`, JSON.stringify({ comps, sync }));
  }
  const plain = await getServedCompsJson(db, { region: 'VN2' });
  assert.equal(plain.compsJson, JSON.stringify(comps));
});

test('S+ picks past their three days leave the stored list too', async () => {
  const db = await seeded();
  const id = (await getClusteredMetaComps(db, { region: 'VN2' })).comps.find((c) => c.tier === 'S')!.id;
  await storeSplus(db, [id], NOW - 71 * HOUR);
  assert.equal((await read(db)).comps.find((c) => c.id === id)?.tier, 'S+');
  const realNow = Date.now;
  Date.now = () => NOW + 2 * HOUR;
  try {
    const out = await read(db);
    assert.equal(out.wrote, 1);
    assert.notEqual(out.comps.find((c) => c.id === id)?.tier, 'S+');
    assert.equal((await read(db)).wrote, 0);
  } finally {
    Date.now = realNow;
  }
});

test('stamp and seal: exact match only', () => {
  const inputs = { built: 5, splus: NOW, history: 7, body: null };
  const stamp = servedStamp(inputs, 'v1', '19.2', NOW);
  assert.equal(openServed(sealServed('[{"id":"a"}]', stamp), stamp), '[{"id":"a"}]');
  assert.equal(openServed(sealServed('[]', stamp), servedStamp(inputs, 'v10', '19.2', NOW)), null);
  assert.equal(openServed(null, stamp), null);
  assert.deepEqual(JSON.parse(sealServed('[1]', 'a"b')).stamp, 'a"b');
});
