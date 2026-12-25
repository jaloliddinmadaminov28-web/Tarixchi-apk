-- Fan ichi bo'limlari: mavzu muqovasi va davomiyligi, videodarslar, Universitet yo'nalishi
ALTER TABLE topics ADD COLUMN image TEXT;
ALTER TABLE topics ADD COLUMN minutes INTEGER;
ALTER TABLE subjects ADD COLUMN uni INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cert_exams ADD COLUMN track TEXT NOT NULL DEFAULT 'cert';
CREATE TABLE IF NOT EXISTS videos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_videos_subject ON videos(subject_id, sort, id);
CREATE TABLE IF NOT EXISTS video_views (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, video_id)
);
