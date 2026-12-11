CREATE TABLE IF NOT EXISTS o58_drive_oauth_state(
 state_hash TEXT PRIMARY KEY,
 session_hash TEXT NOT NULL,
 user_id TEXT NOT NULL,
 return_path TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 consumed INTEGER NOT NULL DEFAULT 0 CHECK(consumed IN (0,1))
);
CREATE INDEX IF NOT EXISTS o58_drive_oauth_state_expiry ON o58_drive_oauth_state(expires_at);
CREATE TABLE IF NOT EXISTS o58_drive_tokens(
 id INTEGER PRIMARY KEY CHECK(id=1),
 iv TEXT NOT NULL,
 ciphertext TEXT NOT NULL,
 folder_id TEXT,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS o58_drive_originals(
 sha256 TEXT PRIMARY KEY CHECK(length(sha256)=64),
 drive_file_id TEXT UNIQUE,
 file_name TEXT NOT NULL,
 mime_type TEXT NOT NULL,
 byte_size INTEGER NOT NULL CHECK(byte_size>0 AND byte_size<=20000000),
 status TEXT NOT NULL CHECK(status IN ('pending','ready')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((status='pending' AND drive_file_id IS NULL) OR (status='ready' AND drive_file_id IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS o58_drive_original_links(
 product_id TEXT NOT NULL REFERENCES catalog_products(product_id),
 sha256 TEXT NOT NULL REFERENCES o58_drive_originals(sha256),
 linked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(product_id,sha256)
);
