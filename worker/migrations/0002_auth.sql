CREATE TABLE IF NOT EXISTS playboard_users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS playboard_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES playboard_users(id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS playboard_sessions_expiry ON playboard_sessions(expires_at);
