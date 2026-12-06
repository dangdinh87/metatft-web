/** D1 / SQLite access for reader comments (migrations/0013_comments.sql). */
import type { DbAdapter } from '../db/adapter';

export const COMMENT_THREADS = ['tier-list'] as const;
export type CommentThread = (typeof COMMENT_THREADS)[number];

export function parseThread(raw: unknown): CommentThread | null {
  return typeof raw === 'string' && (COMMENT_THREADS as readonly string[]).includes(raw) ? (raw as CommentThread) : null;
}

/** What the page receives (no ip hash, no hidden rows). */
export interface PublicComment {
  id: number;
  parentId: number | null;
  createdAt: number;
  patch: string;
  name: string;
  body: string;
  riotId: string | null;
  region: string | null;
  rank: { tier: string; division: string; lp: number } | null;
  owner: boolean;
}

interface CommentRow {
  id: number;
  parent_id: number | null;
  created_at: number;
  patch: string;
  name: string;
  body: string;
  riot_id: string | null;
  riot_region: string | null;
  rank_tier: string | null;
  rank_division: string | null;
  rank_lp: number | null;
  is_owner: number;
}

const COLUMNS = 'id, parent_id, created_at, patch, name, body, riot_id, riot_region, rank_tier, rank_division, rank_lp, is_owner';

function toPublic(r: CommentRow): PublicComment {
  return {
    id: Number(r.id),
    parentId: r.parent_id === null ? null : Number(r.parent_id),
    createdAt: Number(r.created_at),
    patch: r.patch,
    name: r.name,
    body: r.body,
    riotId: r.riot_id,
    region: r.riot_region,
    rank: r.rank_tier ? { tier: r.rank_tier, division: r.rank_division ?? '', lp: Number(r.rank_lp ?? 0) } : null,
    owner: Number(r.is_owner) === 1,
  };
}

/** Newest roots of a thread with all their replies (replies oldest first under each root). */
export async function listComments(db: DbAdapter, thread: CommentThread, maxRoots = 100): Promise<PublicComment[]> {
  const roots = await db.queryAll<CommentRow>(
    `SELECT ${COLUMNS} FROM comments WHERE thread = ? AND hidden = 0 AND parent_id IS NULL ORDER BY created_at DESC LIMIT ?`,
    [thread, maxRoots]
  );
  if (!roots.length) return [];
  const oldest = Math.min(...roots.map((r) => Number(r.created_at)));
  const replies = await db.queryAll<CommentRow>(
    `SELECT ${COLUMNS} FROM comments WHERE thread = ? AND hidden = 0 AND parent_id IS NOT NULL AND created_at >= ? ORDER BY created_at ASC`,
    [thread, oldest]
  );
  return [...roots, ...replies].map(toPublic);
}

export async function findRoot(db: DbAdapter, thread: CommentThread, id: number): Promise<{ id: number; parentId: number | null } | null> {
  const row = await db.queryFirst<{ id: number; parent_id: number | null }>(
    'SELECT id, parent_id FROM comments WHERE id = ? AND thread = ? AND hidden = 0 LIMIT 1',
    [id, thread]
  );
  return row ? { id: Number(row.id), parentId: row.parent_id === null ? null : Number(row.parent_id) } : null;
}

export interface NewComment {
  thread: CommentThread;
  parentId: number | null;
  patch: string;
  name: string;
  body: string;
  riotId: string | null;
  region: string | null;
  rank: { tier: string; division: string; lp: number } | null;
  owner: boolean;
  ipHash: string;
}

export async function insertComment(db: DbAdapter, c: NewComment, now = Date.now()): Promise<PublicComment> {
  await db.execute(
    `INSERT INTO comments (thread, parent_id, created_at, patch, name, body, riot_id, riot_region, rank_tier, rank_division, rank_lp, is_owner, ip_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      c.thread,
      c.parentId,
      now,
      c.patch,
      c.name,
      c.body,
      c.riotId,
      c.region,
      c.rank?.tier ?? null,
      c.rank?.division ?? null,
      c.rank?.lp ?? null,
      c.owner ? 1 : 0,
      c.ipHash,
    ]
  );
  const row = await db.queryFirst<CommentRow>(
    `SELECT ${COLUMNS} FROM comments WHERE ip_hash = ? AND created_at = ? ORDER BY id DESC LIMIT 1`,
    [c.ipHash, now]
  );
  return row
    ? toPublic(row)
    : { id: 0, parentId: c.parentId, createdAt: now, patch: c.patch, name: c.name, body: c.body, riotId: c.riotId, region: c.region, rank: c.rank, owner: c.owner };
}

/** Comments this writer posted since `sinceMs` (rate limit) and whether the same text is among them. */
export async function recentByWriter(
  db: DbAdapter,
  ipHash: string,
  sinceMs: number,
  body: string
): Promise<{ count: number; duplicate: boolean }> {
  const row = await db.queryFirst<{ n: number; dup: number }>(
    'SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN body = ? THEN 1 ELSE 0 END), 0) AS dup FROM comments WHERE ip_hash = ? AND created_at >= ?',
    [body, ipHash, sinceMs]
  );
  return { count: Number(row?.n ?? 0), duplicate: Number(row?.dup ?? 0) > 0 };
}

/** Owner moderation: hides a comment and its replies. */
export async function hideComment(db: DbAdapter, id: number): Promise<number> {
  const res = await db.execute('UPDATE comments SET hidden = 1 WHERE id = ? OR parent_id = ?', [id, id]);
  return res.changes;
}
