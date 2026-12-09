-- Схема SQLite (H2, ADR-9/ADR-10). Версия: 1.
-- node:sqlite, WAL; файл БД — data/app.db (в Git не коммитится).

CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS places (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  address TEXT,
  lat REAL,
  lon REAL,
  description TEXT,
  price INTEGER,
  duration_min INTEGER,
  min_age INTEGER,
  kids_friendly INTEGER,
  indoor INTEGER,
  opening_hours TEXT,
  website TEXT,
  photo TEXT,
  photos TEXT, -- JSON-массив
  source TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS places_category_idx ON places(category);
CREATE INDEX IF NOT EXISTS places_name_idx ON places(name);

CREATE TABLE IF NOT EXISTS game_scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mode TEXT NOT NULL DEFAULT 'word',
  player_id TEXT NOT NULL DEFAULT 'anonymous',
  nickname TEXT NOT NULL DEFAULT 'Исследователь',
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 5000),
  correct INTEGER NOT NULL CHECK (correct >= 0),
  total INTEGER NOT NULL CHECK (total BETWEEN 1 AND 20),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS game_scores_mode_created_idx ON game_scores(mode, created_at);
CREATE INDEX IF NOT EXISTS game_scores_player_idx ON game_scores(player_id);

CREATE TABLE IF NOT EXISTS game_rounds (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  used INTEGER NOT NULL DEFAULT 0 CHECK (used IN (0, 1)),
  ip_hash TEXT
);
CREATE INDEX IF NOT EXISTS game_rounds_created_idx ON game_rounds(created_at);

CREATE TABLE IF NOT EXISTS suggestions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  address TEXT NOT NULL,
  lat REAL,
  lon REAL,
  website TEXT,
  description TEXT,
  opening_hours TEXT,
  photo TEXT,
  consent INTEGER NOT NULL DEFAULT 0 CHECK (consent IN (0, 1)),
  contact TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reason TEXT,
  merged_place_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  moderated_at TEXT
);
CREATE INDEX IF NOT EXISTS suggestions_status_created_idx ON suggestions(status, created_at);

CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  age INTEGER,
  use_similar INTEGER CHECK (use_similar IN (0, 1)),
  which_services TEXT,
  usefulness INTEGER CHECK (usefulness BETWEEN 1 AND 10),
  would_use_app INTEGER CHECK (would_use_app IN (0, 1)),
  where_text TEXT,
  bugs TEXT,
  improvements TEXT,
  participate INTEGER CHECK (participate IN (0, 1)),
  participate_in TEXT, -- JSON-массив
  contact TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS feedback_created_idx ON feedback(created_at);
