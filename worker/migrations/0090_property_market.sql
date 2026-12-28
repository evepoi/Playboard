CREATE TABLE IF NOT EXISTS property_accounts (
 user_id TEXT PRIMARY KEY,
 state TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS property_listings (
 id TEXT PRIMARY KEY,
 seller TEXT NOT NULL,
 property TEXT NOT NULL,
 asking INTEGER NOT NULL CHECK(asking>0),
 listed_at INTEGER NOT NULL,
 close_at INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('open','sold','npc','cancelled')),
 closed_at INTEGER,
 buyer TEXT
);
CREATE INDEX IF NOT EXISTS property_listings_open ON property_listings(status,close_at,listed_at);
CREATE INDEX IF NOT EXISTS property_listings_seller ON property_listings(seller,status);
CREATE TABLE IF NOT EXISTS property_transaction_guard(ok INTEGER PRIMARY KEY CHECK(ok=1));
