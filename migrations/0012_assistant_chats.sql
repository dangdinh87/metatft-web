-- Choncc chat log: one row per answered question, so the owner can read what players ask and how
-- Choncc answered (src/lib/assistant/assistant-chat-log.ts). No IP or account is stored: `conv` is a
-- salted hash that only groups the turns of one conversation. Rows older than 90 days are pruned.
CREATE TABLE IF NOT EXISTS assistant_chats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,     -- epoch ms
  conv TEXT NOT NULL,              -- salted hash grouping one conversation's turns
  turn INTEGER NOT NULL,           -- 1 = first question of the conversation
  lang TEXT NOT NULL,
  region TEXT NOT NULL,            -- stats server the reader was viewing (numbers Choncc quoted)
  path TEXT NOT NULL,              -- page the reader was on
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  source TEXT NOT NULL,            -- workers-ai | gemini | fallback
  focus TEXT,                      -- champion apiNames the question was grounded on (comma list)
  unclear TEXT,                    -- champions a misspelt name may mean (comma list)
  ms INTEGER NOT NULL,             -- request start → answer fully streamed
  complete INTEGER NOT NULL        -- 0 when the reader closed the stream before the end
);

CREATE INDEX IF NOT EXISTS idx_assistant_chats_created ON assistant_chats (created_at);
