-- Milliy sertifikat MOCK imtihoni (faqat yangi jadvallar, eskilariga tegilmaydi)
CREATE TABLE IF NOT EXISTS mock_variants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  data TEXT NOT NULL,                     -- JSON: 45 topshiriq, javoblar, izohlar, qiyinlik
  active INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS mock_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  mock_id INTEGER NOT NULL REFERENCES mock_variants(id),
  client_id TEXT NOT NULL,                -- telefondagi urinish raqami (takror yuborilsa bitta yoziladi)
  answers TEXT NOT NULL,
  started_ms INTEGER NOT NULL,
  finished_ms INTEGER NOT NULL,
  offline INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL,
  wrong INTEGER NOT NULL,
  blank INTEGER NOT NULL,
  theta REAL NOT NULL,
  score REAL NOT NULL,
  grade TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, client_id)
);
CREATE INDEX IF NOT EXISTS idx_mock_att ON mock_attempts(user_id, finished_ms);
