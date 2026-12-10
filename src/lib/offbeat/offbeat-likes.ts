/**
 * Likes on the /bai-di page (Định 09/12/2026: "thêm like nổi bật chuẩn game"). One row per comp and visitor in
 * `offbeat_likes` (migrations/0015). A visitor is a salted SHA-256 of their IP (IPv6: its /64, see
 * clientIpKey, so rotating addresses inside one prefix can't like again): no IP is stored, one like per
 * comp, a second press takes it back. Which comps this browser liked is kept client-side (localStorage); the
 * server only answers counts, so the list can be cached at the edge.
 *
 * Shared by the Worker (worker/index.ts) and the dev API (server/apiPlugin.ts).
 */
import type { DbAdapter } from '../db/adapter';
import { clientIpKey } from '../net/client-ip-key';
import offbeatSet19 from '../../data/offbeat-comps-set19.json';

/** Comp ids that can be liked: only real bài dị, never an arbitrary string from the request. */
const LIKEABLE_IDS: ReadonlySet<string> = new Set((offbeatSet19.comps as Array<{ id: string }>).map((c) => c.id));

export interface OffbeatLikeCounts {
  counts: Record<string, number>;
}

export interface OffbeatLikeResult {
  id: string;
  liked: boolean;
  count: number;
}

async function voterHash(salt: string, key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`offbeat-like:${salt}:${key}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Hashes this visitor's likes may still carry from before 10/12/2026: the full address instead of its
 * IPv6 /64, and the earlier salt (the admin token, before CHATLOG_SALT). Taking a like back removes
 * those too, and liking again replaces them, so an old like can still be undone and never counts twice.
 */
async function legacyVoters(ip: string, salt: string, legacySalts: readonly (string | undefined)[], current: string): Promise<string[]> {
  const salts = [...new Set([salt, ...legacySalts.filter((x): x is string => Boolean(x))])];
  const keys = [...new Set([ip, clientIpKey(ip)])];
  const out = new Set<string>();
  for (const s of salts) for (const k of keys) out.add(await voterHash(s, k));
  out.delete(current);
  return [...out];
}

async function countFor(db: DbAdapter, id: string): Promise<number> {
  const row = await db.queryFirst<{ n: number }>('SELECT COUNT(*) AS n FROM offbeat_likes WHERE comp_id = ?', [id]);
  return Number(row?.n ?? 0);
}

/** Like count of every bài dị that has at least one. */
export async function readOffbeatLikeCounts(db: DbAdapter): Promise<OffbeatLikeCounts> {
  const rows = await db.queryAll<{ comp_id: string; n: number }>(
    'SELECT comp_id, COUNT(*) AS n FROM offbeat_likes GROUP BY comp_id'
  );
  const counts: Record<string, number> = {};
  for (const r of rows) if (LIKEABLE_IDS.has(r.comp_id)) counts[r.comp_id] = Number(r.n);
  return { counts };
}

/**
 * Sets this visitor's like on one comp (`like: true` adds, `false` removes) and returns the new count.
 * Idempotent: liking twice keeps one row, so a double click or a retried request never counts twice.
 */
export async function setOffbeatLike(
  db: DbAdapter,
  body: unknown,
  meta: { ip: string; salt: string | undefined; legacySalts?: readonly (string | undefined)[] }
): Promise<{ status: number; body: OffbeatLikeResult | { error: string } }> {
  const input = body as { id?: unknown; like?: unknown } | null;
  const id = typeof input?.id === 'string' ? input.id : '';
  if (!LIKEABLE_IDS.has(id) || typeof input?.like !== 'boolean') return { status: 400, body: { error: 'bad request' } };
  const salt = meta.salt || 'dev';
  const voter = await voterHash(salt, clientIpKey(meta.ip));
  const legacy = await legacyVoters(meta.ip, salt, meta.legacySalts ?? [], voter);
  const legacyIn = legacy.map(() => '?').join(',');
  if (legacy.length > 0) {
    await db.execute(`DELETE FROM offbeat_likes WHERE comp_id = ? AND voter IN (${legacyIn})`, [id, ...legacy]);
  }
  if (input.like) {
    await db.execute('INSERT OR IGNORE INTO offbeat_likes (comp_id, voter, created_at) VALUES (?, ?, ?)', [id, voter, Date.now()]);
  } else {
    await db.execute('DELETE FROM offbeat_likes WHERE comp_id = ? AND voter = ?', [id, voter]);
  }
  return { status: 200, body: { id, liked: input.like, count: await countFor(db, id) } };
}
