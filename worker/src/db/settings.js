import { now } from '../utils/time.js';

export function ensureKeys(db) {
  return db.prepare('CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, name TEXT, key_hash TEXT, created_at TEXT)').run();
}

export function insertKey(db, name, digest) {
  return db.prepare('INSERT INTO api_keys (id, name, key_hash, created_at) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), name, digest, now()).run();
}

export function listKeys(db) {
  return db.prepare('SELECT name, created_at FROM api_keys ORDER BY created_at DESC').all();
}

export function ensureSettings(db) {
  return db.prepare('CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY, data TEXT)').run();
}

export function saveSettings(db, data) {
  return db.prepare('INSERT INTO settings (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').bind('main', JSON.stringify(data)).run();
}

export function getSettings(db) {
  return db.prepare('SELECT data FROM settings WHERE id = ?').bind('main').first();
}

export function findKey(db, digest) {
  return db.prepare('SELECT id FROM api_keys WHERE key_hash = ?').bind(digest).first();
}
