-- metatft.cc/v/<slug>: one short address per video, sent to the page the video is about (worker/video-links.ts).
-- A row per video, written by the owner's machine when a video is posted; an unknown slug opens the home page.
CREATE TABLE IF NOT EXISTS video_links (
  slug TEXT PRIMARY KEY,
  to_path TEXT NOT NULL,          -- site path, "/items/…"
  title TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
