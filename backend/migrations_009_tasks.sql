-- Alohida bo'limlar (Universitet, Sertifikat) va qo'shimcha topshiriq turlari (moslashtirish, krossvord, Eyler-Venn)
ALTER TABLE subjects ADD COLUMN section TEXT NOT NULL DEFAULT 'main';
CREATE TABLE IF NOT EXISTS topic_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  rule TEXT,
  minutes INTEGER,
  data TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_topic_tasks_topic ON topic_tasks(topic_id);
CREATE TABLE IF NOT EXISTS task_results (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id INTEGER NOT NULL REFERENCES topic_tasks(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  best_pct INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, task_id)
);
