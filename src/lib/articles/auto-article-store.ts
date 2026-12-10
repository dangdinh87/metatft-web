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

/**
 * Published auto articles, newest first (metadata only), each with the languages it is translated into.
 * Throws on a D1 error, the languages' read included: without `langs` every translated article reads as
 * untranslated (off its language's /news hub, noindex, no hreflang), and that list must not be cached as
 * complete (listAutoArticlesResult reports it as failed).
 */
export async function listPublishedAutoArticles(db: DbAdapter, limit = 100): Promise<ArticleMeta[]> {
  const rows = await db.queryAll<{ meta_json: string | null }>(
    `SELECT meta_json FROM auto_articles WHERE status = 'published' ORDER BY published_at DESC LIMIT ?`,
    [limit]
  );
  const metas = rows.map(parseMeta).filter((m): m is ArticleMeta => m !== null);
  const langs = await translatedLangsBySlug(db);
  return metas.map((m) => (langs.get(m.slug)?.length ? { ...m, langs: langs.get(m.slug) } : m));
}

// ---------------------------------------------------------------------------
// Translations (table auto_article_translations, migrations/0007)
//
// status: 'ok' = translated from the current Vietnamese text; 'failed' = no usable translation, `attempts`
// tries of the text `source_hash`; 'stale' = the current text failed `attempts` times, and the translation
// of an older text stays served (meta_json/body_md) until a retry lands. Without 'stale', a rewritten
// article whose retranslation failed once lost the translation it had (P3-11 / review 10/12/2026).
// 'ok' and 'stale' rows are served: SERVED_STATUS.
// ---------------------------------------------------------------------------

const SERVED_STATUS = `status IN ('ok', 'stale')`;

export interface AutoTranslation {
  meta: Pick<ArticleMeta, 'title' | 'description' | 'coverLabel'>;
  body: string;
}

async function translatedLangsBySlug(db: DbAdapter): Promise<Map<string, string[]>> {
  const rows = await db.queryAll<{ slug: string; lang: string }>(
    `SELECT slug, lang FROM auto_article_translations WHERE ${SERVED_STATUS}`
  );
  const out = new Map<string, string[]>();
  for (const r of rows) out.set(r.slug, [...(out.get(r.slug) ?? []), r.lang]);
  return out;
}

/** Translated metadata of every auto article in one language (slug → title/description/cover label). */
export async function listAutoTranslationMeta(
  db: DbAdapter,
  lang: string
): Promise<Record<string, AutoTranslation['meta']>> {
  const rows = await db.queryAll<{ slug: string; meta_json: string | null }>(
    `SELECT slug, meta_json FROM auto_article_translations WHERE lang = ? AND ${SERVED_STATUS}`,
    [lang]
  );
  const out: Record<string, AutoTranslation['meta']> = {};
  for (const r of rows) {
    try {
      if (r.meta_json) out[r.slug] = JSON.parse(r.meta_json);
    } catch {
      // a broken row is simply not offered
    }
  }
  return out;
}

export async function getAutoTranslation(db: DbAdapter, slug: string, lang: string): Promise<AutoTranslation | null> {
  const row = await db.queryFirst<{ meta_json: string | null; body_md: string | null }>(
    `SELECT meta_json, body_md FROM auto_article_translations WHERE slug = ? AND lang = ? AND ${SERVED_STATUS}`,
    [slug, lang]
  );
  if (!row?.meta_json || !row.body_md) return null;
  try {
    return { meta: JSON.parse(row.meta_json), body: row.body_md };
  } catch {
    return null;
  }
}

/** Current state per language of one article's translations. */
export async function getAutoTranslationStates(
  db: DbAdapter,
  slug: string
): Promise<Map<string, { status: string; attempts: number; hash: string }>> {
  const rows = await db.queryAll<{ lang: string; status: string; attempts: number; source_hash: string }>(
    `SELECT lang, status, attempts, source_hash FROM auto_article_translations WHERE slug = ?`,
    [slug]
  );
  return new Map(rows.map((r) => [r.lang, { status: r.status, attempts: r.attempts, hash: r.source_hash }]));
}

export async function saveAutoTranslation(
  db: DbAdapter,
  slug: string,
  lang: string,
  hash: string,
  translation: AutoTranslation
): Promise<void> {
  await db.execute(
    `INSERT INTO auto_article_translations (slug, lang, status, attempts, source_hash, meta_json, body_md, last_error, updated_at)
     VALUES (?, ?, 'ok', 1, ?, ?, ?, NULL, ?)
     ON CONFLICT(slug, lang) DO UPDATE SET status = 'ok', attempts = 1, source_hash = excluded.source_hash,
       meta_json = excluded.meta_json, body_md = excluded.body_md, last_error = NULL, updated_at = excluded.updated_at`,
    [slug, lang, hash, JSON.stringify(translation.meta), translation.body, Date.now()]
  );
}

/**
 * A failed try of the text `hash`. A translation already served (of an older text) stays served, as
 * 'stale', until a retry of the current text lands; attempts count for the current text either way.
 */
export async function recordAutoTranslationFailure(
  db: DbAdapter,
  slug: string,
  lang: string,
  hash: string,
  error: string
): Promise<void> {
  // SET expressions read the row as it was before this update (SQLite), so `served` holds in each
  const served = `auto_article_translations.${SERVED_STATUS}`;
  await db.execute(
    `INSERT INTO auto_article_translations (slug, lang, status, attempts, source_hash, last_error, updated_at)
     VALUES (?, ?, 'failed', 1, ?, ?, ?)
     ON CONFLICT(slug, lang) DO UPDATE SET
       attempts = CASE WHEN auto_article_translations.source_hash = excluded.source_hash THEN auto_article_translations.attempts + 1 ELSE 1 END,
       status = CASE WHEN ${served} THEN 'stale' ELSE 'failed' END,
       meta_json = CASE WHEN ${served} THEN auto_article_translations.meta_json ELSE NULL END,
       body_md = CASE WHEN ${served} THEN auto_article_translations.body_md ELSE NULL END,
       source_hash = excluded.source_hash, last_error = excluded.last_error, updated_at = excluded.updated_at`,
    [slug, lang, hash, error.slice(0, 500), Date.now()]
  );
}

/** Published auto articles with body, newest first (the translation step's work list). */
export async function listPublishedAutoArticleBodies(
  db: DbAdapter,
  limit = 20
): Promise<Array<{ meta: ArticleMeta; body: string }>> {
  const rows = await db.queryAll<{ meta_json: string | null; body_md: string | null }>(
    `SELECT meta_json, body_md FROM auto_articles WHERE status = 'published' ORDER BY published_at DESC LIMIT ?`,
    [limit]
  );
  return rows
    .map((r) => ({ meta: parseMeta(r), body: r.body_md }))
    .filter((r): r is { meta: ArticleMeta; body: string } => r.meta !== null && typeof r.body === 'string');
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
