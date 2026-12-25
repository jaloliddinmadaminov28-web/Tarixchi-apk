-- Day 11b: admin paneli alohida parol bilan ochiladi; fanlar boshqaruvi; Milliy sertifikat tayyorlov
ALTER TABLE sessions ADD COLUMN admin_until INTEGER;
ALTER TABLE subjects ADD COLUMN cert INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS cert_exams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  qids TEXT NOT NULL,
  started_ms INTEGER NOT NULL,
  limit_ms INTEGER NOT NULL,
  submitted INTEGER NOT NULL DEFAULT 0,
  score INTEGER,
  total INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cert_user ON cert_exams(user_id, id);
