-- Translations of auto-written /news articles into the other site languages (one row per slug + lang).
-- status 'ok' rows are served; 'failed' rows count attempts so a translation that never passes the
-- checks is not retried forever. source_hash marks which Vietnamese version it was made from.
CREATE TABLE IF NOT EXISTS auto_article_translations (
  slug TEXT NOT NULL,
  lang TEXT NOT NULL,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  source_hash TEXT NOT NULL,
  meta_json TEXT,
  body_md TEXT,
  last_error TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (slug, lang)
);
