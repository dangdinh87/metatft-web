-- Reader comments (src/lib/comments/). One table for every thread ("tier-list" today). Each comment is
-- stamped with the live patch it was written on, so the page can show the current patch's talk first.
-- A Riot ID is only stored after the writer proved they own it (profile-icon check); its rank is a
-- snapshot taken when posting. No IP is stored: ip_hash is a salted hash used for rate limits only.
CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread TEXT NOT NULL,
  parent_id INTEGER,               -- root comment this replies to (replies are one level deep)
  created_at INTEGER NOT NULL,     -- epoch ms
  patch TEXT NOT NULL,             -- "19.1b"
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  riot_id TEXT,                    -- "Name#TAG", verified
  riot_region TEXT,                -- VN2, KR, ...
  rank_tier TEXT,                  -- DIAMOND, MASTER, ...
  rank_division TEXT,              -- IV..I (empty for apex tiers)
  rank_lp INTEGER,
  is_owner INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_comments_thread ON comments (thread, hidden, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_ip ON comments (ip_hash, created_at);
