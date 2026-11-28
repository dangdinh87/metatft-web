-- Rank / LP history and distribution state (mirrors INIT_SQL_STATEMENTS in src/lib/db/schema.ts).
-- Every statement is IF NOT EXISTS, so applying this after the Worker already created the tables
-- on first use is a no-op.

-- One row per ladder player per ~6h at most, copied from data the crawler already fetched
-- (src/lib/players/rank-snapshots.ts). rank is the division (I-IV); Master+ rows use 'I'.
-- The primary key also serves the per-player history query (puuid, region, captured_at).
CREATE TABLE IF NOT EXISTS rank_snapshots (
  puuid TEXT NOT NULL,
  region TEXT NOT NULL,
  tier TEXT NOT NULL,
  rank TEXT,
  lp INTEGER NOT NULL,
  captured_at INTEGER NOT NULL,
  PRIMARY KEY (puuid, region, captured_at)
);

-- What the distribution cron step (src/lib/distribution) already posted to Telegram / Discord.
-- post_key: 'article:{slug}' or 'weekly:{YYYY-MM-DD}' (Monday, Asia/Saigon). One row = never posted again.
CREATE TABLE IF NOT EXISTS distribution_state (
  post_key TEXT PRIMARY KEY,
  posted_at INTEGER NOT NULL,
  channels TEXT
);
