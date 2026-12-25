CREATE TABLE email_log (
 id TEXT PRIMARY KEY,
 account_id TEXT,
 kind TEXT NOT NULL,
 data TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'mock',
 created_at TEXT NOT NULL
);
