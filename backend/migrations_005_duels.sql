-- Day 9: Bellashuv (1:1 asinxron duel)
CREATE TABLE IF NOT EXISTS duels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT UNIQUE,
  topic_id INTEGER NOT NULL REFERENCES topics(id),
  creator_id INTEGER NOT NULL REFERENCES users(id),
  opponent_id INTEGER REFERENCES users(id),
  invited_id INTEGER,
  stake INTEGER NOT NULL DEFAULT 0,
  qids TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',      -- open | active | done | expired
  c_paid INTEGER NOT NULL DEFAULT 0, o_paid INTEGER NOT NULL DEFAULT 0, paid_out INTEGER NOT NULL DEFAULT 0,
  c_start INTEGER, c_score INTEGER, c_ms INTEGER,
  o_start INTEGER, o_score INTEGER, o_ms INTEGER,
  winner_id INTEGER,                        -- done + NULL = durang
  created_ms INTEGER NOT NULL, joined_ms INTEGER, finished_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_duels_status ON duels(status, created_ms);
CREATE INDEX IF NOT EXISTS idx_duels_c ON duels(creator_id);
CREATE INDEX IF NOT EXISTS idx_duels_o ON duels(opponent_id);
