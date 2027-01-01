-- This queue is separate from legacy user saves.
ALTER TABLE playboard_sessions ADD COLUMN rail_owner_hash TEXT;
CREATE TABLE IF NOT EXISTS rail_formation_staging (
 save_id TEXT PRIMARY KEY,
 formation_id TEXT NOT NULL,
 user_id TEXT NOT NULL REFERENCES playboard_users(id),
 payload TEXT NOT NULL,
 saved_at INTEGER NOT NULL,
 published_at INTEGER
);
CREATE INDEX IF NOT EXISTS rail_formation_staging_pending ON rail_formation_staging(published_at,saved_at);
CREATE INDEX IF NOT EXISTS rail_formation_staging_owner ON rail_formation_staging(user_id,formation_id,saved_at);
