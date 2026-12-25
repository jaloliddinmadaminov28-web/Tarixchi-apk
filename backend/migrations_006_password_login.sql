-- Day 11: login + parol bilan kirish (Telegramsiz). Foydalanuvchilarni admin yaratadi.
ALTER TABLE users ADD COLUMN username TEXT;
ALTER TABLE users ADD COLUMN pass_hash TEXT;
ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE TABLE IF NOT EXISTS login_fails (
  k TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  start_ms INTEGER NOT NULL
);
