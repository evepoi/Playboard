CREATE TABLE IF NOT EXISTS playboard_metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT OR IGNORE INTO playboard_metadata (key,value) VALUES ('schema_version','1');
