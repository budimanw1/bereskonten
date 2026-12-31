CREATE TABLE IF NOT EXISTS destinations (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL,
  name TEXT NOT NULL,
  chat_id TEXT,
  username TEXT,
  user_id TEXT,
  workspace_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  title TEXT,
  media_url TEXT,
  link_url TEXT,
  alt_text TEXT,
  destination_ids TEXT NOT NULL,
  caption_variants TEXT NOT NULL DEFAULT '{}',
  expires_at TEXT,
  scheduled_at TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS deliveries (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  destination_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',
  scheduled_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT,
  published_at TEXT,
  provider_message_id TEXT,
  reported_manually INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_deliveries_due ON deliveries(status, scheduled_at);
CREATE TABLE IF NOT EXISTS idempotency (
  key TEXT PRIMARY KEY,
  hash TEXT NOT NULL,
  post_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL,
  external_id TEXT,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  scope TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  colour TEXT NOT NULL DEFAULT 'Default',
  timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workspaces_user ON workspaces(user_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_workspaces_one_default ON workspaces(user_id) WHERE is_default = 1;
CREATE INDEX IF NOT EXISTS idx_destinations_workspace ON destinations(workspace_id);
CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  name TEXT,
  key_hash TEXT,
  user_id TEXT,
  created_at TEXT
);
