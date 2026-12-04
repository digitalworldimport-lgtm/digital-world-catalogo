CREATE TABLE IF NOT EXISTS catalog_admin_users (
 id INTEGER PRIMARY KEY CHECK (id = 1),
 username TEXT NOT NULL UNIQUE COLLATE NOCASE,
 password_salt TEXT NOT NULL,
 password_hash TEXT NOT NULL,
 password_iterations INTEGER NOT NULL,
 recovery_salt TEXT NOT NULL,
 recovery_hash TEXT NOT NULL,
 recovery_iterations INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 password_changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS catalog_admin_sessions (
 session_hash TEXT PRIMARY KEY,
 user_id INTEGER NOT NULL REFERENCES catalog_admin_users(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 expires_at TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_catalog_admin_sessions_expiry ON catalog_admin_sessions(expires_at);
CREATE TABLE IF NOT EXISTS catalog_admin_login_attempts (
 attempt_key TEXT PRIMARY KEY,
 failure_count INTEGER NOT NULL DEFAULT 0,
 window_started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 locked_until TEXT
) WITHOUT ROWID;