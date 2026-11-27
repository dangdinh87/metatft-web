-- MetaTFT Unified SQLite (WAL) & Cloudflare D1 Schema (Migration 0001)

CREATE TABLE IF NOT EXISTS matches (
  match_id TEXT PRIMARY KEY,
  region TEXT NOT NULL,
  game_datetime INTEGER,
  game_length REAL,
  game_version TEXT,
  patch TEXT,
  queue_id INTEGER,
  tft_set_number INTEGER,
  raw_json TEXT NOT NULL,
  ingested_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_matches_region_queue_time
  ON matches (region, queue_id, game_datetime DESC);

CREATE TABLE IF NOT EXISTS participants (
  match_id TEXT NOT NULL,
  puuid TEXT NOT NULL,
  riot_id TEXT,
  region TEXT NOT NULL,
  placement INTEGER NOT NULL,
  level INTEGER,
  gold_left INTEGER,
  damage_dealt INTEGER,
  cluster_id TEXT,
  augments_json TEXT,
  traits_json TEXT,
  units_json TEXT,
  PRIMARY KEY (match_id, puuid)
);

CREATE INDEX IF NOT EXISTS idx_participants_region_cluster
  ON participants (region, cluster_id);

CREATE INDEX IF NOT EXISTS idx_participants_puuid
  ON participants (puuid);

CREATE TABLE IF NOT EXISTS meta_clusters (
  region TEXT NOT NULL,
  cluster_id TEXT NOT NULL,
  tier_filter TEXT NOT NULL DEFAULT 'CHALLENGER',
  payload_json TEXT NOT NULL,
  games_sampled INTEGER NOT NULL,
  avg_place REAL NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (region, cluster_id)
);

CREATE INDEX IF NOT EXISTS idx_meta_clusters_region_tier
  ON meta_clusters (region, tier_filter, avg_place ASC);

CREATE TABLE IF NOT EXISTS entity_stats (
  region TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  games INTEGER NOT NULL,
  avg_place REAL NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (region, entity_type, entity_id)
);

CREATE INDEX IF NOT EXISTS idx_entity_stats_region_type
  ON entity_stats (region, entity_type, avg_place ASC);

CREATE TABLE IF NOT EXISTS players_cache (
  region TEXT NOT NULL,
  riot_id_lower TEXT NOT NULL,
  puuid TEXT,
  riot_id TEXT,
  tier TEXT,
  lp INTEGER,
  profile_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (region, riot_id_lower)
);

CREATE TABLE IF NOT EXISTS sync_state (
  region TEXT PRIMARY KEY,
  last_sync_at TEXT,
  matches_count INTEGER NOT NULL DEFAULT 0,
  participants_count INTEGER NOT NULL DEFAULT 0,
  is_syncing INTEGER NOT NULL DEFAULT 0,
  last_error TEXT
);
