-- Full-ladder crawler + per-rank analytics (mirrors INIT_SQL_STATEMENTS in src/lib/db/schema.ts)

CREATE TABLE IF NOT EXISTS crawl_players (
  region TEXT NOT NULL,
  puuid TEXT NOT NULL,
  tier TEXT NOT NULL,
  lp INTEGER NOT NULL DEFAULT 0,
  last_crawled_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (region, puuid)
);

CREATE INDEX IF NOT EXISTS idx_crawl_players_rotation
  ON crawl_players (region, tier, last_crawled_at ASC);

CREATE TABLE IF NOT EXISTS crawl_ladder_cursor (
  region TEXT PRIMARY KEY,
  step INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS crawl_match_queue (
  match_id TEXT PRIMARY KEY,
  region TEXT NOT NULL,
  rank_level INTEGER NOT NULL,
  status INTEGER NOT NULL DEFAULT 0,
  discovered_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_crawl_match_queue_pending
  ON crawl_match_queue (region, status, discovered_at DESC);

CREATE TABLE IF NOT EXISTS match_rank (
  match_id TEXT PRIMARY KEY,
  rank_level INTEGER NOT NULL
);

-- One-time backfill: matches stored before rank tagging were all crawled from Challenger players
INSERT OR IGNORE INTO match_rank (match_id, rank_level)
  SELECT match_id, 8 FROM matches WHERE ingested_at < 1795824000000;

CREATE INDEX IF NOT EXISTS idx_matches_region_set_queue
  ON matches (region, tft_set_number, queue_id, game_datetime DESC);

CREATE TABLE IF NOT EXISTS meta_clusters_by_rank (
  region TEXT NOT NULL,
  bracket TEXT NOT NULL,
  cluster_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  games_sampled INTEGER NOT NULL,
  avg_place REAL NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (region, bracket, cluster_id)
);

CREATE TABLE IF NOT EXISTS entity_stats_by_rank (
  region TEXT NOT NULL,
  bracket TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  games INTEGER NOT NULL,
  avg_place REAL NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (region, bracket, entity_type, entity_id)
);
