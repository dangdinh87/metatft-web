/** What was already posted (table distribution_state, migrations/0005): one row per post key. */
import type { DbAdapter } from '../db/adapter';
import type { DistributionChannel } from './types';

/** post_key → channels that already received it. Keys without a row are absent. */
export async function loadPosted(db: DbAdapter, keys: string[]): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  if (keys.length === 0) return out;
  const rows = await db.queryAll<{ post_key: string; channels: string | null }>(
    `SELECT post_key, channels FROM distribution_state WHERE post_key IN (${keys.map(() => '?').join(', ')})`,
    keys
  );
  for (const r of rows) out.set(r.post_key, new Set((r.channels ?? '').split(',').filter(Boolean)));
  return out;
}

export async function markPosted(
  db: DbAdapter,
  key: string,
  delivered: ReadonlySet<DistributionChannel | string>,
  nowMs: number
): Promise<void> {
  await db.execute(
    `INSERT INTO distribution_state (post_key, posted_at, channels) VALUES (?, ?, ?)
     ON CONFLICT(post_key) DO UPDATE SET posted_at = excluded.posted_at, channels = excluded.channels`,
    [key, nowMs, [...delivered].sort().join(',')]
  );
}
