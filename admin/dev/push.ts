/**
 * Numbers only this computer can read (Google Analytics and Search Console behind a sign-in, video views, the AI
 * wallet, the patch checklist) go to the online admin's database through wrangler. No address of the admin takes
 * writes, so there is no key to leak.
 */
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { lastDays, vnDate, type Db } from '../server/store';

const SOURCES = ['ga', 'video'];
const SNAPSHOTS = ['gsc', 'videos', 'vietapi', 'patch'];
const quote = (v: unknown) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
const list = (names: string[]) => names.map(quote).join(',');

/** The last `n` days of those sources and their latest snapshots, as statements that can run twice */
export async function pushSql(db: Db, now = Date.now(), n = 8): Promise<string[]> {
  const since = lastDays(vnDate(now), n)[0];
  const days = await db.all<{ source: string; day: string; state: string; at: number }>(`SELECT source, day, state, at FROM days WHERE source IN (${list(SOURCES)}) AND day >= ?`, [since]);
  const daily = await db.all<{ metric: string; day: string; key: string; value: number }>(`SELECT metric, day, key, value FROM daily WHERE (metric LIKE 'ga.%' OR metric LIKE 'video.%') AND day >= ? ORDER BY day, metric, key`, [since]);
  const snapshots = await db.all<{ name: string; body: string; at: number }>(`SELECT name, body, at FROM snapshots WHERE name IN (${list(SNAPSHOTS)}) AND at > 0`);
  const out = [`DELETE FROM daily WHERE (metric LIKE 'ga.%' OR metric LIKE 'video.%') AND day IN (${list([...new Set(daily.map((r) => r.day))]) || "''"});`];
  for (let i = 0; i < daily.length; i += 200) out.push(`INSERT OR REPLACE INTO daily (metric, day, key, value) VALUES ${daily.slice(i, i + 200).map((r) => `(${[r.metric, r.day, r.key, r.value].map(quote).join(',')})`).join(',')};`);
  for (const d of days) out.push(`INSERT OR REPLACE INTO days (source, day, state, at) VALUES (${[d.source, d.day, d.state, d.at].map(quote).join(',')});`);
  for (const s of snapshots) out.push(`INSERT INTO snapshots (name, body, at) VALUES (${[s.name, s.body, s.at].map(quote).join(',')}) ON CONFLICT(name) DO UPDATE SET body = excluded.body, at = excluded.at, error = NULL, error_at = NULL;`);
  return out;
}

export async function push(db: Db, adminDir: string, dataDir: string): Promise<number> {
  const statements = await pushSql(db);
  const file = join(dataDir, 'push.sql');
  writeFileSync(file, statements.join('\n'));
  const { CF_API_TOKEN: _token, CF_ACCOUNT_ID: _account, ...env } = process.env;
  await promisify(execFile)('npx', ['wrangler', 'd1', 'execute', 'metatft-admin', '--remote', '--yes', '--file', file], { cwd: adminDir, env, timeout: 60_000, maxBuffer: 8e6 });
  return statements.length;
}
