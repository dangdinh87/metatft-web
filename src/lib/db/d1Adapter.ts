import type { DbAdapter, DbStatement } from './adapter';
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
      const stmts = INIT_SQL_STATEMENTS.map((sql) => this.d1.prepare(sql));
      await this.d1.batch(stmts);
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

  async batch(statements: DbStatement[]): Promise<void> {
    if (statements.length === 0) return;
    await this.ensureInitialized();
    const chunkSize = 80;
    for (let i = 0; i < statements.length; i += chunkSize) {
      const slice = statements.slice(i, i + chunkSize);
      const prepared = slice.map((s) => bindStatement(this.d1, s.sql, s.params));
      await this.d1.batch(prepared);
    }
  }
}

export function createD1Adapter(d1: D1DatabaseLike): CloudflareD1Adapter {
  return new CloudflareD1Adapter(d1);
}
