/**
 * Last good answer of a Riot-backed endpoint, kept in D1 (table api_snapshots) so pages keep showing
 * data when Riot can't be reached — the dev key expires every 24h. Reads/writes never throw.
 */
import type { DbAdapter } from './adapter';

export interface ApiSnapshot<T> {
  body: T;
  updatedAt: number;
}

export async function readApiSnapshot<T>(db: DbAdapter, key: string): Promise<ApiSnapshot<T> | null> {
  try {
    const row = await db.queryFirst<{ body_json: string; updated_at: number }>(
      'SELECT body_json, updated_at FROM api_snapshots WHERE key = ? LIMIT 1',
      [key]
    );
    return row ? { body: JSON.parse(row.body_json) as T, updatedAt: Number(row.updated_at) } : null;
  } catch {
    return null;
  }
}

/**
 * Same read, but a D1 failure throws instead of looking like "no snapshot". Use it wherever an empty
 * answer changes what is shown (tier overlays, sync counts): during a D1 overload the silent variant
 * turned "couldn't read" into "nothing there" and pages were rendered — and edge-cached — without it.
 */
export async function readApiSnapshotStrict<T>(db: DbAdapter, key: string): Promise<ApiSnapshot<T> | null> {
  const row = await db.queryFirst<{ body_json: string; updated_at: number }>(
    'SELECT body_json, updated_at FROM api_snapshots WHERE key = ? LIMIT 1',
    [key]
  );
  if (!row) return null;
  try {
    return { body: JSON.parse(row.body_json) as T, updatedAt: Number(row.updated_at) };
  } catch {
    return null; // a corrupt row really is "no snapshot"
  }
}

export async function writeApiSnapshot(db: DbAdapter, key: string, body: unknown): Promise<void> {
  try {
    await db.execute(
      `INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json, updated_at = excluded.updated_at`,
      [key, JSON.stringify(body), Date.now()]
    );
  } catch {
    // best effort: a missing snapshot only means no fallback next time
  }
}
