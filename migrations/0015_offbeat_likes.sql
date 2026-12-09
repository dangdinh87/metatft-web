-- Likes on the /bai-di page (src/lib/offbeat/offbeat-likes.ts): one row per comp and visitor. No IP is stored:
-- voter is a salted SHA-256 of the IP, so a visitor can like a comp once and take it back.
CREATE TABLE IF NOT EXISTS offbeat_likes (
  comp_id TEXT NOT NULL,
  voter TEXT NOT NULL,
  created_at INTEGER NOT NULL,     -- epoch ms
  PRIMARY KEY (comp_id, voter)
) WITHOUT ROWID;
