-- Oflayn navbat: takror yuborilgan javob qayta hisoblanmaydi
CREATE TABLE IF NOT EXISTS client_ops (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  op_id TEXT NOT NULL,
  response TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, op_id)
);
