-- Both APIs run this at startup, so it must be safe to run again.
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,   -- never reused, because tokens refer to it
  username      TEXT NOT NULL COLLATE NOCASE UNIQUE, -- "Bob" and "bob" are the same user
  password_hash TEXT NOT NULL,                       -- bcrypt
  role          TEXT NOT NULL DEFAULT 'user',        -- user, support or admin
  created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP -- UTC
);
