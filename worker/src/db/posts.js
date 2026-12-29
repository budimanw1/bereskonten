import { now } from '../utils/time.js';

export function get(db, id) {
  return db.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first();
}

export function updateStatus(db, status, postId) {
  return db.prepare('UPDATE posts SET status = ?, updated_at = ? WHERE id = ?').bind(status, now(), postId).run();
}

export function setSchedule(db, scheduledAt, post) {
  return db.prepare('UPDATE posts SET status = ?, scheduled_at = ?, updated_at = ? WHERE id = ?')
    .bind('scheduled', scheduledAt, now(), post.id).run();
}

export function insertDashboardDraft(db, postId, caption, mediaUrl, dest) {
  return db.prepare('INSERT INTO posts (id, text, media_url, destination_ids, caption_variants, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(postId, caption, mediaUrl, JSON.stringify([dest.id]), '{}', 'draft', now(), now()).run();
}

export function recent(db) {
  return db.prepare('SELECT * FROM posts ORDER BY created_at DESC LIMIT 20').all();
}

export function listByStatus(db, status) {
  return db.prepare('SELECT * FROM posts WHERE status = ? ORDER BY created_at DESC').bind(status).all();
}

export function list(db) {
  return db.prepare('SELECT * FROM posts ORDER BY created_at DESC').all();
}

export function findRequest(db, idempotencyKey) {
  return db.prepare('SELECT * FROM idempotency WHERE key = ?').bind(idempotencyKey).first();
}

export function insertDraft(db, id, body) {
  return db.prepare(
    'INSERT INTO posts (id, text, media_url, destination_ids, caption_variants, expires_at, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).bind(id, body.text, body.media_url || null, JSON.stringify(body.destination_ids), JSON.stringify(body.caption_variants || {}), body.expires_at || null, 'draft', now(), now()).run();
}

export function saveRequest(db, idempotencyKey, hash, id) {
  return db.prepare('INSERT INTO idempotency (key, hash, post_id) VALUES (?, ?, ?)').bind(idempotencyKey, hash, id).run();
}

export function patchDraft(db, keys, fields, post) {
  return db.prepare(`UPDATE posts SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
    .bind(...keys.map((k) => fields[k]), now(), post.id).run();
}

export function remove(db, post) {
  return db.prepare('DELETE FROM posts WHERE id = ?').bind(post.id).run();
}

export function cancel(db, post) {
  return db.prepare("UPDATE posts SET status = 'cancelled', updated_at = ? WHERE id = ?").bind(now(), post.id).run();
}
