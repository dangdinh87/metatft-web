/**
 * D1 / SQLite storage for auto-written /news articles (table auto_articles, migrations/0003).
 * One row per official Riot post the pipeline handled. Only status 'published' rows are public;
 * 'failed' rows remember the attempt count so a broken post is not retried forever.
 */
import type { ArticleMeta } from '../../content/articles/article-types';
import type { DbAdapter } from '../db/adapter';

export type AutoArticleStatus = 'published' | 'failed';

function parseMeta(row: { meta_json: string | null }): ArticleMeta | null {
  try {
    return row.meta_json ? (JSON.parse(row.meta_json) as ArticleMeta) : null;
  } catch {
    return null;
  }
}

/** Published auto articles, newest first (metadata only). */
export async function listPublishedAutoArticles(db: DbAdapter, limit = 100): Promise<ArticleMeta[]> {
  const rows = await db.queryAll<{ meta_json: string | null }>(
    `SELECT meta_json FROM auto_articles WHERE status = 'published' ORDER BY published_at DESC LIMIT ?`,
    [limit]
  );
  return rows.map(parseMeta).filter((m): m is ArticleMeta => m !== null);
}

export async function getPublishedAutoArticle(
  db: DbAdapter,
  slug: string
): Promise<{ meta: ArticleMeta; body: string } | null> {
  const row = await db.queryFirst<{ meta_json: string | null; body_md: string | null }>(
    `SELECT meta_json, body_md FROM auto_articles WHERE slug = ? AND status = 'published'`,
    [slug]
  );
  const meta = row ? parseMeta(row) : null;
  return meta && row?.body_md ? { meta, body: row.body_md } : null;
}

export async function getAutoArticleState(
  db: DbAdapter,
  riotKey: string
): Promise<{ status: AutoArticleStatus; attempts: number } | null> {
  return db.queryFirst<{ status: AutoArticleStatus; attempts: number }>(
    `SELECT status, attempts FROM auto_articles WHERE riot_key = ?`,
    [riotKey]
  );
}

export async function isAutoSlugTaken(db: DbAdapter, slug: string, riotKey: string): Promise<boolean> {
  const row = await db.queryFirst(`SELECT 1 AS x FROM auto_articles WHERE slug = ? AND riot_key <> ?`, [slug, riotKey]);
  return row !== null;
}

export async function savePublishedAutoArticle(
  db: DbAdapter,
  riotKey: string,
  meta: ArticleMeta,
  body: string
): Promise<void> {
  const now = Date.now();
  await db.execute(
    `INSERT INTO auto_articles (riot_key, slug, status, attempts, meta_json, body_md, last_error, published_at, created_at, updated_at)
     VALUES (?, ?, 'published', 1, ?, ?, NULL, ?, ?, ?)
     ON CONFLICT(riot_key) DO UPDATE SET slug = excluded.slug, status = 'published', attempts = attempts + 1,
       meta_json = excluded.meta_json, body_md = excluded.body_md, last_error = NULL,
       published_at = excluded.published_at, updated_at = excluded.updated_at`,
    [riotKey, meta.slug, JSON.stringify(meta), body, meta.publishedAt, now, now]
  );
}

/** Failed rows get a placeholder slug so UNIQUE(slug) never blocks the eventual real one. */
export async function recordAutoArticleFailure(db: DbAdapter, riotKey: string, error: string): Promise<void> {
  const now = Date.now();
  await db.execute(
    `INSERT INTO auto_articles (riot_key, slug, status, attempts, last_error, created_at, updated_at)
     VALUES (?, ?, 'failed', 1, ?, ?, ?)
     ON CONFLICT(riot_key) DO UPDATE SET attempts = attempts + 1, last_error = excluded.last_error, updated_at = excluded.updated_at`,
    [riotKey, `pending:${riotKey}`, error.slice(0, 500), now, now]
  );
}
