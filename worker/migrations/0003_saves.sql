CREATE TABLE IF NOT EXISTS playboard_saves (
 user_id TEXT PRIMARY KEY REFERENCES playboard_users(id),
 payload TEXT NOT NULL,
 revision INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
