import { now } from '../utils/time.js';

export function latestTikTokToken(db) {
  return db.prepare("SELECT access_token FROM connections WHERE platform = 'tiktok' ORDER BY updated_at DESC").first();
}

export function ensureOAuthConnections(db) {
  return db.prepare('CREATE TABLE IF NOT EXISTS connections (id TEXT PRIMARY KEY, platform TEXT NOT NULL, external_id TEXT, access_token TEXT NOT NULL, refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)').run();
}

export function saveConnection(db, connId, tokenBody) {
  return db.prepare('INSERT INTO connections (id, platform, external_id, access_token, refresh_token, scope, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(connId, 'tiktok', tokenBody.open_id || null, tokenBody.access_token, tokenBody.refresh_token || null, tokenBody.scope || null,
      tokenBody.expires_in ? new Date(Date.now() + tokenBody.expires_in * 1000).toISOString() : null, now(), now()).run();
}

export function findTikTokSession(db, sess) {
  return db.prepare("SELECT id FROM connections WHERE id = ? AND platform = 'tiktok'").bind(sess).first();
}

export function getToken(db, sess) {
  return db.prepare("SELECT access_token FROM connections WHERE id = ?").bind(sess).first();
}

export function ensureApiConnections(db) {
  return db.prepare('CREATE TABLE IF NOT EXISTS connections (id TEXT PRIMARY KEY, platform TEXT, open_id TEXT, access_token TEXT, refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT)').run();
}

export function listAccounts(db) {
  return db.prepare('SELECT id, platform, open_id, scope, expires_at, created_at FROM connections ORDER BY created_at').all();
}
