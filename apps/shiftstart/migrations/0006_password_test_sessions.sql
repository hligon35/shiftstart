-- No generated attendance records, roster fixtures or changes to previous punches.
CREATE TABLE IF NOT EXISTS clock_password_accounts(username TEXT PRIMARY KEY,employee_id TEXT NOT NULL REFERENCES employees(id),salt TEXT NOT NULL,password_hash TEXT NOT NULL,iterations INTEGER NOT NULL,active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS clock_password_sessions(token_hash TEXT PRIMARY KEY,username TEXT NOT NULL REFERENCES clock_password_accounts(username),expires_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS clock_login_attempts(key_hash TEXT PRIMARY KEY,attempts INTEGER NOT NULL,reset_ms INTEGER NOT NULL);
