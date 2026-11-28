-- Auto-written /news articles (mirrors INIT_SQL_STATEMENTS in src/lib/db/schema.ts).
-- One row per official Riot post the pipeline handled; only status 'published' is shown.

CREATE TABLE IF NOT EXISTS auto_articles (
  riot_key TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  meta_json TEXT,
  body_md TEXT,
  last_error TEXT,
  published_at TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auto_articles_status
  ON auto_articles (status, published_at DESC);
