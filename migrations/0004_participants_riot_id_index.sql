-- Player profile pages look players up by region + case-insensitive Riot ID
-- (player-seo-data.ts: WHERE p.region = ? AND LOWER(p.riot_id) = LOWER(?)).
-- Without this index every lookup scans the whole region. IF NOT EXISTS: it was first
-- created directly on the remote DB on 2026-11-28, so applying this migration is a no-op there.
CREATE INDEX IF NOT EXISTS idx_participants_region_riot_id_lower
  ON participants (region, LOWER(riot_id));
