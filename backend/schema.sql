-- Tarixchi 2.0 D1 sxemasi (v1)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tg_id TEXT UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','teacher','admin')),
  grade INTEGER,
  dinor INTEGER NOT NULL DEFAULT 0,
  pass_keys INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  last_active TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  icon TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  unlock_pct INTEGER NOT NULL DEFAULT 70,
  notes TEXT
);
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  options TEXT NOT NULL,          -- JSON massiv
  correct INTEGER NOT NULL,       -- to'g'ri variant indeksi
  explanation TEXT,
  created_by INTEGER REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic_id INTEGER NOT NULL REFERENCES topics(id),
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS mistakes (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  wrong_count INTEGER NOT NULL DEFAULT 1,
  box INTEGER NOT NULL DEFAULT 0,   -- oraliqli takrorlash bosqichi (0..3)
  next_review TEXT,
  PRIMARY KEY (user_id, question_id)
);
CREATE TABLE IF NOT EXISTS wallet_tx (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_q_topic ON questions(topic_id);
CREATE INDEX IF NOT EXISTS idx_att_user ON attempts(user_id, topic_id);
CREATE INDEX IF NOT EXISTS idx_tx_user ON wallet_tx(user_id);

-- Day 6: iqtisod (Pass Key, o'tkazmalar, reyting)
ALTER TABLE users ADD COLUMN code TEXT;                      -- hamyon kodi (o'tkazmalar uchun)
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_code ON users(code);
CREATE TABLE IF NOT EXISTS topic_unlocks (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  price INTEGER NOT NULL,
  charged INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, topic_id)
);
CREATE TABLE IF NOT EXISTS transfers (
  ref TEXT PRIMARY KEY,
  from_id INTEGER NOT NULL REFERENCES users(id),
  to_id INTEGER NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL,
  fee INTEGER NOT NULL,
  status INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tx_created ON wallet_tx(created_at);

CREATE TABLE IF NOT EXISTS tutor_usage (
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE IF NOT EXISTS voice_usage (
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, kind)
);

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

-- Kutubxona: javonlar (sinf darsliklari, badiiy adabiyot, audiokitoblar), kitoblar va R2 dagi fayllar
CREATE TABLE IF NOT EXISTS shelves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  section TEXT NOT NULL,
  title TEXT NOT NULL,
  grade INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shelf_id INTEGER NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  author TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS book_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS file_tickets (
  token_hash TEXT PRIMARY KEY,
  file_id INTEGER NOT NULL REFERENCES book_files(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

-- Oflayn navbat: takror yuborilgan javob qayta hisoblanmaydi
CREATE TABLE IF NOT EXISTS client_ops (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  op_id TEXT NOT NULL,
  response TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, op_id)
);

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
