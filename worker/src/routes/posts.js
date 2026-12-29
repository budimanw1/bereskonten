import * as destinationsDB from '../db/destinations.js';
import * as postsDB from '../db/posts.js';
import * as deliveriesDB from '../db/deliveries.js';
import { now } from '../utils/time.js';
import { sha256 } from '../utils/hash.js';
import { json, fail } from '../utils/response.js';
import { publicPost } from '../services/platforms.js';
import { schedulePost } from '../services/posts.js';
import { runDueDeliveries } from '../services/scheduler.js';

export async function postRoutes({ path, method, env, url, request }, body) {
  if (path === '/v1/posts' && method === 'GET') {
    const status = url.searchParams.get('status');
    const { results } = status
      ? await postsDB.listByStatus(env.DB, status)
      : await postsDB.list(env.DB);
    return json({ data: results.map(publicPost) });
  }
  if (path === '/v1/posts' && method === 'POST') {
    const idempotencyKey = request.headers.get('idempotency-key');
    let hash = null;
    if (idempotencyKey) {
      hash = await sha256(JSON.stringify(body));
      const seen = await postsDB.findRequest(env.DB, idempotencyKey);
      if (seen && seen.hash !== hash) return fail(409, 'idempotency_conflict', 'Idempotency-Key sama tetapi isi permintaan berbeda');
      if (seen) {
        const post = await postsDB.get(env.DB, seen.post_id);
        return json(publicPost(post), 201);
      }
    }
    if (!body.text || typeof body.text !== 'string') return fail(400, 'invalid_text', 'text wajib diisi');
    if (!Array.isArray(body.destination_ids) || !body.destination_ids.length) return fail(400, 'invalid_destinations', 'destination_ids wajib berisi minimal satu tujuan');
    for (const id of body.destination_ids) {
      const found = await destinationsDB.findId(env.DB, id);
      if (!found) return fail(400, 'unknown_destination', `Destination ${id} tidak ditemukan`);
    }
    if (body.expires_at && Number.isNaN(Date.parse(body.expires_at))) return fail(400, 'invalid_expires_at', 'expires_at harus tanggal ISO');
    const id = crypto.randomUUID();
    await postsDB.insertDraft(env.DB, id, body);
    if (idempotencyKey) {
      await postsDB.saveRequest(env.DB, idempotencyKey, hash, id);
    }
    const post = await postsDB.get(env.DB, id);
    return json(publicPost(post), 201);
  }
  const postMatch = path.match(/^\/v1\/posts\/([^/]+)(\/(schedule|publish-now|cancel))?$/);
  if (postMatch) {
    const post = await postsDB.get(env.DB, postMatch[1]);
    if (!post) return fail(404, 'not_found', 'Post tidak ditemukan');
    const action = postMatch[3];
    if (!action && method === 'GET') {
      const { results } = await deliveriesDB.forPost(env.DB, post);
      return json({ ...publicPost(post), deliveries: results });
    }
    if (!action && method === 'PATCH') {
      if (post.status !== 'draft') return fail(409, 'not_draft', 'Hanya draf yang bisa diubah');
      const fields = {};
      if ('text' in body) fields.text = body.text;
      if ('media_url' in body) fields.media_url = body.media_url;
      if ('destination_ids' in body) fields.destination_ids = JSON.stringify(body.destination_ids);
      if ('caption_variants' in body) fields.caption_variants = JSON.stringify(body.caption_variants);
      if ('expires_at' in body) fields.expires_at = body.expires_at;
      const keys = Object.keys(fields);
      if (keys.length) {
        await postsDB.patchDraft(env.DB, keys, fields, post);
      }
      const fresh = await postsDB.get(env.DB, post.id);
      return json(publicPost(fresh));
    }
    if (!action && method === 'DELETE') {
      await deliveriesDB.removeForPost(env.DB, post);
      await postsDB.remove(env.DB, post);
      return json({ ok: true });
    }
    if (action === 'schedule' && method === 'POST') {
      if (!body.scheduled_at || Number.isNaN(Date.parse(body.scheduled_at))) return fail(400, 'invalid_scheduled_at', 'scheduled_at wajib tanggal ISO, mis. 2026-12-30T12:00:00+07:00');
      if (post.expires_at && Date.parse(body.scheduled_at) > Date.parse(post.expires_at)) return fail(400, 'schedule_after_expiry', 'Jadwal tidak boleh melewati expires_at');
      const scheduled = await schedulePost(env, post, new Date(body.scheduled_at).toISOString());
      return json(publicPost(scheduled), 202);
    }
    if (action === 'publish-now' && method === 'POST') {
      await schedulePost(env, post, now());
      await runDueDeliveries(env);
      const fresh = await postsDB.get(env.DB, post.id);
      const { results } = await deliveriesDB.forPost(env.DB, post);
      return json({ ...publicPost(fresh), deliveries: results });
    }
    if (action === 'cancel' && method === 'POST') {
      await deliveriesDB.cancelForPost(env.DB, post);
      await postsDB.cancel(env.DB, post);
      const fresh = await postsDB.get(env.DB, post.id);
      return json(publicPost(fresh));
    }
  }
}
