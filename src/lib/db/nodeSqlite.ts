import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import type { DbAdapter, DbStatement } from './adapter';
import { INIT_SCHEMA_SQL, type DbParam } from './schema';

function normalizeParams(params?: DbParam[]): Array<string | number | null> {
  if (!params || params.length === 0) return [];
  return params.map((p) => (p === undefined || p === null ? null : p));
}

export class NodeSqliteAdapter implements DbAdapter {
  public readonly kind = 'node-sqlite' as const;
  private readonly dbPath: string;
  private db: DatabaseSync | null = null;
  private initialized = false;
  private stmtCache = new Map<string, StatementSync>();

  constructor(dbPath = path.resolve(process.cwd(), 'data/metatft.db')) {
    this.dbPath = dbPath;
  }

  private openSync(): DatabaseSync {
    if (this.db && this.initialized) return this.db;

    const dir = path.dirname(this.dbPath);
    fs.mkdirSync(dir, { recursive: true });

    const conn = this.db ?? new DatabaseSync(this.dbPath);
    this.db = conn;

    conn.exec('PRAGMA journal_mode = WAL;');
    conn.exec('PRAGMA synchronous = NORMAL;');
    conn.exec('PRAGMA busy_timeout = 5000;');
    conn.exec('PRAGMA temp_store = MEMORY;');

    const migrationPath = path.resolve(process.cwd(), 'migrations/0001_init.sql');
    let schemaSql = INIT_SCHEMA_SQL;
    try {
      if (fs.existsSync(migrationPath)) {
        const fromDisk = fs.readFileSync(migrationPath, 'utf-8').trim();
        if (fromDisk) schemaSql = fromDisk;
      }
    } catch {
      schemaSql = INIT_SCHEMA_SQL;
    }

    conn.exec(schemaSql);
    // Tables added after 0001 (crawl queue, per-rank stats, auto articles): every statement is
    // CREATE … IF NOT EXISTS, so running the full list on an existing DB is a no-op
    if (schemaSql !== INIT_SCHEMA_SQL) conn.exec(INIT_SCHEMA_SQL);
    this.initialized = true;
    return conn;
  }

  private prepare(conn: DatabaseSync, sql: string): StatementSync {
    let stmt = this.stmtCache.get(sql);
    if (!stmt) {
      stmt = conn.prepare(sql);
      if (this.stmtCache.size > 250) {
        this.stmtCache.clear();
      }
      this.stmtCache.set(sql, stmt);
    }
    return stmt;
  }

  async ensureInitialized(): Promise<void> {
    this.openSync();
  }

  async queryAll<T = Record<string, unknown>>(sql: string, params?: DbParam[]): Promise<T[]> {
    const conn = this.openSync();
    const stmt = this.prepare(conn, sql);
    const rows = stmt.all(...normalizeParams(params));
    return rows as unknown as T[];
  }

  async queryFirst<T = Record<string, unknown>>(
    sql: string,
    params?: DbParam[]
  ): Promise<T | null> {
    const conn = this.openSync();
    const stmt = this.prepare(conn, sql);
    const row = stmt.get(...normalizeParams(params));
    return (row as unknown as T | undefined) ?? null;
  }

  async execute(sql: string, params?: DbParam[]): Promise<{ changes: number }> {
    const conn = this.openSync();
    const stmt = this.prepare(conn, sql);
    const res = stmt.run(...normalizeParams(params));
    return { changes: Number(res.changes ?? 0) };
  }

  async batch(statements: DbStatement[]): Promise<void> {
    if (statements.length === 0) return;
    const conn = this.openSync();
    conn.exec('BEGIN IMMEDIATE;');
    try {
      for (const st of statements) {
        const stmt = this.prepare(conn, st.sql);
        stmt.run(...normalizeParams(st.params));
      }
      conn.exec('COMMIT;');
    } catch (err) {
      try {
        conn.exec('ROLLBACK;');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  close(): void {
    this.stmtCache.clear();
    if (this.db) {
      this.db.close();
      this.db = null;
      this.initialized = false;
    }
  }
}

let sharedNodeDb: NodeSqliteAdapter | null = null;

export function createNodeSqliteAdapter(dbPath?: string): NodeSqliteAdapter {
  return new NodeSqliteAdapter(dbPath);
}

export function getNodeSqliteDb(dbPath?: string): NodeSqliteAdapter {
  if (!sharedNodeDb) {
    sharedNodeDb = new NodeSqliteAdapter(dbPath);
  }
  return sharedNodeDb;
}
