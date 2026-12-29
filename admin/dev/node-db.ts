import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { promisify } from 'node:util';
import type { SiteDb } from '../server/site';
import type { Db } from '../server/store';

/** The admin's store as a file on this computer, same schema as the D1 one */
export function fileDb(path: string, adminDir: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec(readFileSync(join(adminDir, 'migrations/0001_init.sql'), 'utf8'));
  return {
    all: async <T,>(sql: string, params: unknown[] = []) => db.prepare(sql).all(...(params as SQLInputValue[])) as T[],
    batch: async (statements) => {
      db.exec('BEGIN');
      try {
        for (const [sql, params] of statements) db.prepare(sql).run(...(params as SQLInputValue[]));
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

/** The site's live database through wrangler, which is signed in on this computer. SELECT only. */
export function liveSiteDb(repo: string): SiteDb {
  const quote = (v: unknown) => (typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
  return {
    all: async <T,>(sql: string, params: unknown[] = []) => {
      if (!/^\s*SELECT\b/i.test(sql) || sql.includes(';')) throw new Error('Chỉ được đọc cơ sở dữ liệu của web');
      let i = 0;
      // wrangler would take these for its own sign-in, and this token may only read analytics
      const { CF_API_TOKEN: _token, CF_ACCOUNT_ID: _account, ...env } = process.env;
      const full = sql.replace(/\?/g, () => quote(params[i++]));
      const { stdout } = await promisify(execFile)('npx', ['wrangler', 'd1', 'execute', 'metatft-db', '--remote', '--json', '--command', full], { cwd: repo, env, maxBuffer: 64e6, timeout: 45_000 });
      return (JSON.parse(stdout.slice(stdout.indexOf('['))) as Array<{ results: T[] }>)[0].results;
    },
  };
}
