CREATE TABLE IF NOT EXISTS playboard_control (user_id TEXT PRIMARY KEY REFERENCES playboard_users(id), holder TEXT NOT NULL, expires_at INTEGER NOT NULL);
