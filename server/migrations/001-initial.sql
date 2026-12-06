CREATE TABLE accounts (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('user','staff','expert','admin','support')),
 role TEXT NOT NULL, username TEXT NOT NULL COLLATE NOCASE UNIQUE, password_hash TEXT NOT NULL,
 name TEXT NOT NULL, status TEXT NOT NULL, terms_version TEXT, terms_at TEXT,
 created_at TEXT NOT NULL, force_change INTEGER NOT NULL DEFAULT 0,
 version INTEGER NOT NULL DEFAULT 1, data TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE profile_values (account_id TEXT NOT NULL REFERENCES accounts(id), key TEXT NOT NULL,
 value TEXT NOT NULL, source_form TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(account_id,key));
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), idle_until INTEGER NOT NULL);
CREATE INDEX session_account ON sessions(account_id);
CREATE TABLE login_limits (bucket TEXT PRIMARY KEY, since INTEGER NOT NULL, count INTEGER NOT NULL);
CREATE TABLE otp (id TEXT PRIMARY KEY, binding TEXT NOT NULL, code_hash TEXT NOT NULL, expiry INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0);
CREATE TABLE sub_codes (code TEXT PRIMARY KEY, name TEXT NOT NULL, password_hash TEXT NOT NULL,
 used_by TEXT REFERENCES accounts(id), version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE cases (id TEXT PRIMARY KEY, svc TEXT NOT NULL, owner_id TEXT NOT NULL REFERENCES accounts(id),
 cur TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE case_participants (case_id TEXT NOT NULL REFERENCES cases(id), account_id TEXT NOT NULL REFERENCES accounts(id),
 relation TEXT NOT NULL CHECK(relation IN ('owner','party','expert','team')), PRIMARY KEY(case_id,account_id));
CREATE INDEX participant_account ON case_participants(account_id);
CREATE TABLE case_log (case_id TEXT NOT NULL REFERENCES cases(id), seq INTEGER NOT NULL, step TEXT NOT NULL,
 account_id TEXT NOT NULL REFERENCES accounts(id), at TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(case_id,seq));
CREATE TABLE meetings (case_id TEXT NOT NULL REFERENCES cases(id), step TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(case_id,step));
CREATE TABLE calls (id TEXT PRIMARY KEY, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE plans (id TEXT PRIMARY KEY, case_id TEXT NOT NULL UNIQUE REFERENCES cases(id),
 owner_id TEXT NOT NULL REFERENCES accounts(id), data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE orders (id TEXT PRIMARY KEY REFERENCES cases(id), plan_id TEXT NOT NULL, owner_id TEXT NOT NULL REFERENCES accounts(id));
CREATE TABLE inbox (id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), case_id TEXT, data TEXT NOT NULL,
 read INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1);
CREATE INDEX inbox_account ON inbox(account_id);
CREATE TABLE sms_log (id TEXT PRIMARY KEY, account_id TEXT REFERENCES accounts(id), kind TEXT NOT NULL, data TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'queued', created_at TEXT NOT NULL);
CREATE TABLE chats (id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), topic TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE chat_messages (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL REFERENCES chats(id), account_id TEXT NOT NULL REFERENCES accounts(id),
 text TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE files (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES accounts(id), case_id TEXT REFERENCES cases(id),
 name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL, path TEXT NOT NULL);
CREATE TABLE settings (id TEXT PRIMARY KEY, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE audit_log (id INTEGER PRIMARY KEY, account_id TEXT, action TEXT NOT NULL, at TEXT NOT NULL, ip TEXT NOT NULL);
