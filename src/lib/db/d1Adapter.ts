import { MAX_ATOMIC_BATCH, type DbAdapter, type DbStatement } from './adapter';
import { INIT_SQL_STATEMENTS, type DbParam } from './schema';

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; meta?: { changes?: number } }>;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run(): Promise<{ meta?: { changes?: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<Array<{ results?: T[] }>>;
}

const initializedBindings = new WeakSet<object>();

/**
 * Fingerprint of INIT_SQL_STATEMENTS, stored in one api_snapshots row once the schema is applied.
 * Every new Worker isolate used to send the whole schema batch (~70 CREATE/DROP IF [NOT] EXISTS):
 * ~10.5k isolates a day ≈ 380k of the database's ~411k read queries (D1 insights, 09/12). Now an
 * isolate reads this one row; only a schema change (or a fresh database) runs the batch again.
 */
const SCHEMA_VERSION_KEY = 'schema-version';
export const SCHEMA_VERSION = fnv1a(INIT_SQL_STATEMENTS.join('\n'));

function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0') + ':' + text.length.toString(36);
}

function bindStatement(
  d1: D1DatabaseLike,
  sql: string,
  params?: DbParam[]
): D1PreparedStatementLike {
  const stmt = d1.prepare(sql);
  if (!params || params.length === 0) return stmt;
  const normalized = params.map((p) => (p === undefined || p === null ? null : p));
  return stmt.bind(...normalized);
}

export class CloudflareD1Adapter implements DbAdapter {
  public readonly kind = 'cloudflare-d1' as const;
  private readonly d1: D1DatabaseLike;
  private initPromise: Promise<void> | null = null;

  constructor(d1: D1DatabaseLike) {
    this.d1 = d1;
  }

  async ensureInitialized(): Promise<void> {
    const ref = this.d1 as unknown as object;
    if (initializedBindings.has(ref)) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      let applied: { body_json: string } | null;
      try {
        applied = await this.d1
          .prepare('SELECT body_json FROM api_snapshots WHERE key = ? LIMIT 1')
          .bind(SCHEMA_VERSION_KEY)
          .first<{ body_json: string }>();
      } catch (err) {
        // Only a missing table means a fresh database: fall through and apply the schema. Any other error
        // (D1 "overloaded", a network blip) used to send the whole schema batch on top of a struggling
        // database; now this isolate skips it and checks again on its next query.
        if (!/no such table/i.test(err instanceof Error ? err.message : String(err))) return;
        applied = null;
      }
      if (applied?.body_json !== JSON.stringify(SCHEMA_VERSION)) {
        const stmts = INIT_SQL_STATEMENTS.map((sql) => this.d1.prepare(sql));
        stmts.push(
          this.d1
            .prepare(
              `INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)
               ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json, updated_at = excluded.updated_at`
            )
            .bind(SCHEMA_VERSION_KEY, JSON.stringify(SCHEMA_VERSION), Date.now())
        );
        await this.d1.batch(stmts);
      }
      initializedBindings.add(ref);
    })().finally(() => {
      this.initPromise = null;
    });

    return this.initPromise;
  }

  async queryAll<T = Record<string, unknown>>(sql: string, params?: DbParam[]): Promise<T[]> {
    await this.ensureInitialized();
    const stmt = bindStatement(this.d1, sql, params);
    const res = await stmt.all<T>();
    return Array.isArray(res.results) ? res.results : [];
  }

  async queryFirst<T = Record<string, unknown>>(
    sql: string,
    params?: DbParam[]
  ): Promise<T | null> {
    await this.ensureInitialized();
    const stmt = bindStatement(this.d1, sql, params);
    const row = await stmt.first<T>();
    return row ?? null;
  }

  async execute(sql: string, params?: DbParam[]): Promise<{ changes: number }> {
    await this.ensureInitialized();
    const stmt = bindStatement(this.d1, sql, params);
    const res = await stmt.run();
    return { changes: Number(res.meta?.changes ?? 0) };
  }

  /** Each call of up to MAX_ATOMIC_BATCH statements is one transaction; a longer list is not atomic as a whole */
  async batch(statements: DbStatement[]): Promise<void> {
    if (statements.length === 0) return;
    await this.ensureInitialized();
    for (let i = 0; i < statements.length; i += MAX_ATOMIC_BATCH) {
      const slice = statements.slice(i, i + MAX_ATOMIC_BATCH);
      const prepared = slice.map((s) => bindStatement(this.d1, s.sql, s.params));
      await this.d1.batch(prepared);
    }
  }
}

export function createD1Adapter(d1: D1DatabaseLike): CloudflareD1Adapter {
  return new CloudflareD1Adapter(d1);
}
