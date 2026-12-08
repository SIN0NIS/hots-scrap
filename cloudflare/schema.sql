-- Feedback box (functions/api/feedback.js). Apply: npx wrangler d1 execute hotscrap-feedback --remote --file schema.sql
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,          -- ISO time, UTC
  kind TEXT NOT NULL,                -- bug / idea / etc
  message TEXT NOT NULL,
  contact TEXT,                      -- optional, what the sender typed
  page TEXT,                         -- path the box was opened on
  ua TEXT,
  ip_hash TEXT NOT NULL              -- salted hash, only for the rate limit
);
CREATE INDEX IF NOT EXISTS feedback_ip_time ON feedback (ip_hash, created_at);

-- Short share links (lib/short.js). The function makes this table by itself on first use; kept here for the record.
CREATE TABLE IF NOT EXISTS short (
  id TEXT PRIMARY KEY,               -- start of the address's SHA-256 in base 62, 6-12 letters
  path TEXT NOT NULL,                -- this site's own address, "/tier/?t=..."
  created_at TEXT NOT NULL,          -- ISO time, UTC
  ip_hash TEXT NOT NULL              -- salted hash, only for the rate limit
);
