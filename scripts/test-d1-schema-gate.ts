import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CloudflareD1Adapter, SCHEMA_VERSION, type D1DatabaseLike, type D1PreparedStatementLike } from '../src/lib/db/d1Adapter';
import { INIT_SQL_STATEMENTS } from '../src/lib/db/schema';
import { MAX_ATOMIC_BATCH } from '../src/lib/db/adapter';

/** Minimal in-memory D1: api_snapshots is the only table it understands; counts schema batches. */
function fakeD1(snapshots = new Map<string, string>(), opts: { failReads?: number } = {}) {
  let tableExists = snapshots.size > 0;
  let failReads = opts.failReads ?? 0;
  const calls = { batches: 0, schemaBatches: 0, versionReads: 0 };
  const stmt = (sql: string, args: unknown[] = []): D1PreparedStatementLike => ({
    bind: (...values: unknown[]) => stmt(sql, values),
    async first<T>() {
      if (sql.startsWith('SELECT body_json FROM api_snapshots')) {
        calls.versionReads++;
        if (failReads > 0) {
          failReads--;
          throw new Error('D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window.');
        }
        if (!tableExists) throw new Error('D1_ERROR: no such table: api_snapshots');
        const body = snapshots.get(String(args[0]));
        return (body === undefined ? null : { body_json: body }) as T | null;
      }
      return null;
    },
    async all<T>() {
      return { results: [] as T[] };
    },
    async run() {
      if (sql.includes('CREATE TABLE IF NOT EXISTS api_snapshots')) tableExists = true;
      if (sql.startsWith('INSERT INTO api_snapshots')) snapshots.set(String(args[0]), String(args[1]));
      return { meta: { changes: 1 } };
    },
  });
  const d1: D1DatabaseLike = {
    prepare: (sql: string) => stmt(sql),
    async batch(statements) {
      calls.batches++;
      if (statements.length > INIT_SQL_STATEMENTS.length) calls.schemaBatches++;
      for (const s of statements) await s.run();
      return [];
    },
  };
  return { d1, calls, snapshots };
}

test('fresh database: the schema batch runs and records its version', async () => {
  const { d1, calls, snapshots } = fakeD1();
  await new CloudflareD1Adapter(d1).ensureInitialized();
  assert.equal(calls.schemaBatches, 1);
  assert.equal(snapshots.get('schema-version'), JSON.stringify(SCHEMA_VERSION));
});

test('new isolate on an up-to-date database: one version read, no schema batch', async () => {
  const snapshots = new Map([['schema-version', JSON.stringify(SCHEMA_VERSION)]]);
  const { d1, calls } = fakeD1(snapshots);
  const db = new CloudflareD1Adapter(d1);
  await db.ensureInitialized();
  await db.ensureInitialized();
  assert.equal(calls.versionReads, 1);
  assert.equal(calls.schemaBatches, 0);
});

test('schema changed since the stored version: the batch runs again', async () => {
  const snapshots = new Map([['schema-version', JSON.stringify('00000000:old')]]);
  const { d1, calls } = fakeD1(snapshots);
  await new CloudflareD1Adapter(d1).ensureInitialized();
  assert.equal(calls.schemaBatches, 1);
  assert.equal(snapshots.get('schema-version'), JSON.stringify(SCHEMA_VERSION));
});

test('the version follows the schema text', () => {
  assert.match(SCHEMA_VERSION, /^[0-9a-f]{8}:[0-9a-z]+$/);
});

test('an overloaded version read does not send the schema batch; the next query checks again (P2-28)', async () => {
  const snapshots = new Map([['schema-version', JSON.stringify(SCHEMA_VERSION)]]);
  const { d1, calls } = fakeD1(snapshots, { failReads: 1 });
  const db = new CloudflareD1Adapter(d1);
  await db.ensureInitialized();
  assert.equal(calls.schemaBatches, 0, 'no DDL on an overloaded read');
  await db.ensureInitialized();
  assert.equal(calls.versionReads, 2, 'not marked initialized after a failed read');
  await db.ensureInitialized();
  assert.equal(calls.versionReads, 2, 'marked once the read succeeded');
  assert.equal(calls.schemaBatches, 0);
});

test('a batch longer than one transaction is sent in MAX_ATOMIC_BATCH chunks', async () => {
  const snapshots = new Map([['schema-version', JSON.stringify(SCHEMA_VERSION)]]);
  const { d1, calls } = fakeD1(snapshots);
  const db = new CloudflareD1Adapter(d1);
  await db.ensureInitialized();
  await db.batch(Array.from({ length: MAX_ATOMIC_BATCH * 2 + 1 }, () => ({ sql: 'UPDATE x SET y = 1' })));
  assert.equal(calls.batches, 3);
});
