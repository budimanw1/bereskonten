import { now } from '../utils/time.js';

export function statuses(db, postId) {
  return db.prepare('SELECT status FROM deliveries WHERE post_id = ?').bind(postId).all();
}

export function update(db, keys, fields, delivery) {
  return db.prepare(`UPDATE deliveries SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
    .bind(...keys.map((k) => fields[k]), now(), delivery.id).run();
}

export function due(db, ts) {
  return db.prepare(
    `SELECT * FROM deliveries WHERE (status = 'scheduled' AND scheduled_at <= ?) OR (status = 'retry_wait' AND next_attempt_at <= ?) LIMIT 50`,
  ).bind(ts, ts).all();
}

export function active(db, post, destinationId) {
  return db.prepare(
    "SELECT id FROM deliveries WHERE post_id = ? AND destination_id = ? AND status != 'cancelled'",
  ).bind(post.id, destinationId).first();
}

export function insert(db, post, destinationId, scheduledAt) {
  return db.prepare(
    'INSERT INTO deliveries (id, post_id, destination_id, status, scheduled_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).bind(crypto.randomUUID(), post.id, destinationId, 'scheduled', scheduledAt, now(), now()).run();
}

export function forPost(db, post) {
  return db.prepare('SELECT * FROM deliveries WHERE post_id = ?').bind(post.id).all();
}

export function removeForPost(db, post) {
  return db.prepare('DELETE FROM deliveries WHERE post_id = ?').bind(post.id).run();
}

export function cancelForPost(db, post) {
  return db.prepare("UPDATE deliveries SET status = 'cancelled', updated_at = ? WHERE post_id = ? AND status IN ('scheduled', 'retry_wait', 'action_required')")
    .bind(now(), post.id).run();
}

export function list(db, postId, status) {
  let query = 'SELECT * FROM deliveries WHERE 1 = 1';
  const binds = [];
  if (postId) { query += ' AND post_id = ?'; binds.push(postId); }
  if (status) { query += ' AND status = ?'; binds.push(status); }
  return db.prepare(query).bind(...binds).all();
}

export function get(db, id) {
  return db.prepare('SELECT * FROM deliveries WHERE id = ?').bind(id).first();
}

export function markDone(db, delivery) {
  return db.prepare("UPDATE deliveries SET status = 'published', published_at = ?, reported_manually = 1, updated_at = ? WHERE id = ?")
    .bind(now(), now(), delivery.id).run();
}

export function retry(db, delivery) {
  return db.prepare("UPDATE deliveries SET status = 'scheduled', scheduled_at = ?, attempts = 0, error = NULL, updated_at = ? WHERE id = ?")
    .bind(now(), now(), delivery.id).run();
}
