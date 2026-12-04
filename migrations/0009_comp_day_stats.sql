-- Running per-day totals of every comp (cluster), so the tier list can use every stored match of the
-- live set, recency-weighted, without re-reading boards (src/lib/stats/comp-day-aggregates.ts).
CREATE TABLE IF NOT EXISTS comp_day_stats (
  region TEXT NOT NULL,
  set_number INTEGER NOT NULL,
  day INTEGER NOT NULL,           -- UTC epoch day of game_datetime
  patch TEXT NOT NULL,
  rank_level INTEGER NOT NULL,    -- match_rank level the match was found through (0 = untagged)
  cluster_id TEXT NOT NULL,
  games INTEGER NOT NULL,
  p1 INTEGER NOT NULL, p2 INTEGER NOT NULL, p3 INTEGER NOT NULL, p4 INTEGER NOT NULL,
  p5 INTEGER NOT NULL, p6 INTEGER NOT NULL, p7 INTEGER NOT NULL, p8 INTEGER NOT NULL,
  PRIMARY KEY (region, set_number, day, patch, rank_level, cluster_id)
);

-- Ledger of matches already counted into comp_day_stats (a re-ingested match is never counted twice)
CREATE TABLE IF NOT EXISTS comp_day_folded (
  match_id TEXT PRIMARY KEY
);

-- The fold walks matches in ingest order from a watermark
CREATE INDEX IF NOT EXISTS idx_matches_ingested_at ON matches (ingested_at);

-- The pooled (all servers) newest-boards sample filters on set + queue + time with no region: without
-- this index it scanned every match
CREATE INDEX IF NOT EXISTS idx_matches_set_queue_time ON matches (tft_set_number, queue_id, game_datetime DESC);
