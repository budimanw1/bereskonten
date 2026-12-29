import { now } from '../utils/time.js';

export function latestTikTok(db) {
  return db.prepare("SELECT * FROM destinations WHERE platform = 'tiktok' ORDER BY created_at DESC").first();
}

export function insertTikTok(db, id) {
  return db.prepare('INSERT INTO destinations (id, platform, name, chat_id, username, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, 'tiktok', 'TikTok', null, null, now(), now()).run();
}

export function list(db) {
  return db.prepare('SELECT * FROM destinations ORDER BY created_at').all();
}

export function insert(db, id, body) {
  return db.prepare('INSERT INTO destinations (id, platform, name, chat_id, username, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, body.platform, body.name, body.chat_id || null, body.username || null, now(), now()).run();
}

export function get(db, id) {
  return db.prepare('SELECT * FROM destinations WHERE id = ?').bind(id).first();
}

export function findId(db, id) {
  return db.prepare('SELECT id FROM destinations WHERE id = ?').bind(id).first();
}

export function remove(db, destination) {
  return db.prepare('DELETE FROM destinations WHERE id = ?').bind(destination.id).run();
}
