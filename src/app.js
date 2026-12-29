import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { Store } from './store.js';
import { createTelegramAdapter } from './telegram.js';

const PLATFORMS = ['telegram', 'instagram', 'tiktok', 'threads', 'youtube', 'facebook', 'x', 'pinterest', 'linkedin', 'discord'];
const MAX_RETRIES = 3;
const RETRY_DELAYS_MS = [30_000, 120_000, 600_000];

export const ENDPOINTS = [
  'GET /health',
  'GET /v1/openapi.json',
  'GET /v1/me',
  'GET /v1/destinations', 'POST /v1/destinations', 'GET /v1/destinations/{id}', 'DELETE /v1/destinations/{id}', 'POST /v1/destinations/{id}/test',
  'GET /v1/posts', 'POST /v1/posts', 'GET /v1/posts/{id}', 'PATCH /v1/posts/{id}', 'DELETE /v1/posts/{id}',
  'POST /v1/posts/{id}/schedule', 'POST /v1/posts/{id}/publish-now', 'POST /v1/posts/{id}/cancel',
  'GET /v1/deliveries', 'POST /v1/deliveries/{id}/retry', 'POST /v1/deliveries/{id}/mark-done',
  'GET /v1/insights/summary',
];

function publicDestination(d) {
  const { ...rest } = d;
  return { ...rest, capability: d.platform === 'telegram' ? 'automatic' : 'action_needed' };
}

export function createApp(options = {}) {
  const store = options.store || new Store(options.dataFile ?? null);
  const apiKey = options.apiKey ?? process.env.BERESKONTEN_API_KEY ?? null;
  const telegram = options.telegram || createTelegramAdapter({
    token: options.telegramToken ?? process.env.TELEGRAM_BOT_TOKEN,
    base: options.telegramBase ?? process.env.TELEGRAM_API_BASE,
  });

  function sendJson(res, status, body) {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  }
  function fail(res, status, code, message) {
    sendJson(res, status, { error: { code, message } });
  }
  async function readBody(req) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    if (!chunks.length) return {};
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }

  function refreshPostStatus(post) {
    const deliveries = store.list('deliveries', (d) => d.post_id === post.id);
    if (!deliveries.length) return post;
    let status = post.status;
    if (deliveries.every((d) => d.status === 'published')) status = 'published';
    else if (deliveries.some((d) => d.status === 'published')) status = 'partially_published';
    else if (deliveries.every((d) => ['failed', 'expired', 'cancelled', 'needs_reauth', 'unknown'].includes(d.status))) status = 'failed';
    else if (deliveries.some((d) => d.status === 'action_required')) status = 'action_required';
    if (status !== post.status) store.update('posts', post.id, { status });
    return store.get('posts', post.id);
  }

  async function attemptDelivery(delivery) {
    const post = store.get('posts', delivery.post_id);
    const destination = store.get('destinations', delivery.destination_id);
    if (!post || !destination) return;
    if (post.expires_at && Date.now() > Date.parse(post.expires_at)) {
      store.update('deliveries', delivery.id, { status: 'expired', error: 'Promo sudah kedaluwarsa sebelum tayang' });
      refreshPostStatus(post);
      return;
    }
    if (destination.platform !== 'telegram') {
      store.update('deliveries', delivery.id, { status: 'action_required', error: null });
      refreshPostStatus(post);
      return;
    }
    store.update('deliveries', delivery.id, { status: 'sending', attempts: delivery.attempts + 1 });
    try {
      const result = await telegram.send(destination, post);
      store.update('deliveries', delivery.id, {
        status: 'published', error: null,
        provider_message_id: result.provider_message_id,
        published_at: new Date().toISOString(),
      });
    } catch (err) {
      const current = store.get('deliveries', delivery.id);
      if (err.code === 'unknown') {
        store.update('deliveries', delivery.id, { status: 'unknown', error: err.message });
      } else if (err.code === 'needs_reauth') {
        store.update('deliveries', delivery.id, { status: 'needs_reauth', error: err.message });
      } else if (current.attempts < MAX_RETRIES) {
        const delay = err.retryAfter ? err.retryAfter * 1000 : RETRY_DELAYS_MS[current.attempts - 1] || 600_000;
        store.update('deliveries', delivery.id, {
          status: 'retry_wait', error: err.message,
          next_attempt_at: new Date(Date.now() + delay).toISOString(),
        });
      } else {
        store.update('deliveries', delivery.id, { status: 'failed', error: err.message });
      }
    }
    refreshPostStatus(post);
  }

  async function runDueDeliveries(now = Date.now()) {
    const due = store.list('deliveries', (d) =>
      (d.status === 'scheduled' && Date.parse(d.scheduled_at) <= now) ||
      (d.status === 'retry_wait' && Date.parse(d.next_attempt_at) <= now));
    for (const delivery of due) await attemptDelivery(delivery);
    return due.length;
  }

  function schedulePost(post, scheduledAt) {
    for (const destinationId of post.destination_ids) {
      const existing = store.list('deliveries', (d) => d.post_id === post.id && d.destination_id === destinationId && d.status !== 'cancelled');
      if (existing.length) continue;
      store.insert('deliveries', {
        post_id: post.id, destination_id: destinationId,
        status: 'scheduled', scheduled_at: scheduledAt,
        attempts: 0, next_attempt_at: null, published_at: null,
        provider_message_id: null, error: null,
      });
    }
    store.update('posts', post.id, { status: 'scheduled', scheduled_at: scheduledAt });
    return store.get('posts', post.id);
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const path = url.pathname.replace(/\/$/, '') || '/';
      const method = req.method;

      if (path === '/health') return sendJson(res, 200, { ok: true, service: 'bereskonten', version: '0.1.0' });
      if (path === '/v1/openapi.json') {
        return sendJson(res, 200, { openapi: '3.1.0', info: { title: 'BeresKonten API', version: '0.1.0' }, endpoints: ENDPOINTS });
      }
      if (apiKey && req.headers.authorization !== `Bearer ${apiKey}`) {
        return fail(res, 401, 'unauthorized', 'Header Authorization: Bearer <api_key> wajib dan harus benar');
      }

      if (path === '/v1/me' && method === 'GET') {
        return sendJson(res, 200, { name: 'BeresKonten', timezone: 'Asia/Jakarta', platforms: PLATFORMS });
      }

      // Destinations
      if (path === '/v1/destinations' && method === 'GET') {
        return sendJson(res, 200, { data: store.list('destinations').map(publicDestination) });
      }
      if (path === '/v1/destinations' && method === 'POST') {
        const body = await readBody(req);
        if (!PLATFORMS.includes(body.platform)) return fail(res, 400, 'invalid_platform', `platform harus salah satu: ${PLATFORMS.join(', ')}`);
        if (!body.name) return fail(res, 400, 'invalid_name', 'name wajib diisi');
        if (body.platform === 'telegram' && !body.chat_id) return fail(res, 400, 'invalid_chat_id', 'chat_id wajib untuk Telegram, mis. @namachannel');
        const destination = store.insert('destinations', {
          platform: body.platform, name: body.name, chat_id: body.chat_id || null, username: body.username || null,
        });
        return sendJson(res, 201, publicDestination(destination));
      }
      const destMatch = path.match(/^\/v1\/destinations\/([^/]+)(\/test)?$/);
      if (destMatch) {
        const destination = store.get('destinations', destMatch[1]);
        if (!destination) return fail(res, 404, 'not_found', 'Destination tidak ditemukan');
        if (destMatch[2] === '/test' && method === 'POST') {
          if (destination.platform !== 'telegram') return fail(res, 400, 'manual_platform', 'Platform ini masih manual, belum bisa tes otomatis');
          try {
            const result = await telegram.test(destination);
            return sendJson(res, 200, { ok: true, ...result });
          } catch (err) {
            return fail(res, 502, err.code || 'failed', err.message);
          }
        }
        if (method === 'GET') return sendJson(res, 200, publicDestination(destination));
        if (method === 'DELETE') { store.remove('destinations', destination.id); return sendJson(res, 200, { ok: true }); }
      }

      // Posts
      if (path === '/v1/posts' && method === 'GET') {
        const status = url.searchParams.get('status');
        const posts = store.list('posts', (p) => !status || p.status === status);
        return sendJson(res, 200, { data: posts });
      }
      if (path === '/v1/posts' && method === 'POST') {
        const body = await readBody(req);
        const idempotencyKey = req.headers['idempotency-key'];
        if (idempotencyKey) {
          const hash = createHash('sha256').update(JSON.stringify(body)).digest('hex');
          const seen = store.data.idempotency[idempotencyKey];
          if (seen && seen.hash !== hash) return fail(res, 409, 'idempotency_conflict', 'Idempotency-Key sama tetapi isi permintaan berbeda');
          if (seen) return sendJson(res, 201, store.get('posts', seen.post_id));
          var pendingIdempotency = { key: idempotencyKey, hash };
        }
        if (!body.text || typeof body.text !== 'string') return fail(res, 400, 'invalid_text', 'text wajib diisi');
        if (!Array.isArray(body.destination_ids) || !body.destination_ids.length) return fail(res, 400, 'invalid_destinations', 'destination_ids wajib berisi minimal satu tujuan');
        for (const id of body.destination_ids) {
          if (!store.get('destinations', id)) return fail(res, 400, 'unknown_destination', `Destination ${id} tidak ditemukan`);
        }
        if (body.expires_at && Number.isNaN(Date.parse(body.expires_at))) return fail(res, 400, 'invalid_expires_at', 'expires_at harus tanggal ISO');
        const post = store.insert('posts', {
          text: body.text,
          media_url: body.media_url || null,
          destination_ids: body.destination_ids,
          caption_variants: body.caption_variants || {},
          expires_at: body.expires_at || null,
          scheduled_at: null,
          status: 'draft',
        });
        if (pendingIdempotency) {
          store.data.idempotency[pendingIdempotency.key] = { hash: pendingIdempotency.hash, post_id: post.id };
          store.save();
        }
        return sendJson(res, 201, post);
      }
      const postMatch = path.match(/^\/v1\/posts\/([^/]+)(\/(schedule|publish-now|cancel))?$/);
      if (postMatch) {
        const post = store.get('posts', postMatch[1]);
        if (!post) return fail(res, 404, 'not_found', 'Post tidak ditemukan');
        const action = postMatch[3];
        if (!action && method === 'GET') {
          return sendJson(res, 200, { ...post, deliveries: store.list('deliveries', (d) => d.post_id === post.id) });
        }
        if (!action && method === 'PATCH') {
          if (post.status !== 'draft') return fail(res, 409, 'not_draft', 'Hanya draf yang bisa diubah');
          const body = await readBody(req);
          const patch = {};
          for (const key of ['text', 'media_url', 'destination_ids', 'caption_variants', 'expires_at']) {
            if (key in body) patch[key] = body[key];
          }
          return sendJson(res, 200, store.update('posts', post.id, patch));
        }
        if (!action && method === 'DELETE') {
          store.remove('posts', post.id);
          for (const d of store.list('deliveries', (d) => d.post_id === post.id)) store.remove('deliveries', d.id);
          return sendJson(res, 200, { ok: true });
        }
        if (action === 'schedule' && method === 'POST') {
          const body = await readBody(req);
          if (!body.scheduled_at || Number.isNaN(Date.parse(body.scheduled_at))) return fail(res, 400, 'invalid_scheduled_at', 'scheduled_at wajib tanggal ISO, mis. 2026-12-30T12:00:00+07:00');
          if (post.expires_at && Date.parse(body.scheduled_at) > Date.parse(post.expires_at)) return fail(res, 400, 'schedule_after_expiry', 'Jadwal tidak boleh melewati expires_at');
          const scheduled = schedulePost(post, new Date(body.scheduled_at).toISOString());
          return sendJson(res, 202, scheduled);
        }
        if (action === 'publish-now' && method === 'POST') {
          schedulePost(post, new Date().toISOString());
          await runDueDeliveries();
          const fresh = store.get('posts', post.id);
          return sendJson(res, 200, { ...fresh, deliveries: store.list('deliveries', (d) => d.post_id === post.id) });
        }
        if (action === 'cancel' && method === 'POST') {
          for (const d of store.list('deliveries', (d) => d.post_id === post.id && ['scheduled', 'retry_wait', 'action_required'].includes(d.status))) {
            store.update('deliveries', d.id, { status: 'cancelled' });
          }
          return sendJson(res, 200, store.update('posts', post.id, { status: 'cancelled' }));
        }
      }

      // Deliveries
      if (path === '/v1/deliveries' && method === 'GET') {
        const postId = url.searchParams.get('post_id');
        const status = url.searchParams.get('status');
        return sendJson(res, 200, { data: store.list('deliveries', (d) => (!postId || d.post_id === postId) && (!status || d.status === status)) });
      }
      const deliveryMatch = path.match(/^\/v1\/deliveries\/([^/]+)\/(retry|mark-done)$/);
      if (deliveryMatch && method === 'POST') {
        const delivery = store.get('deliveries', deliveryMatch[1]);
        if (!delivery) return fail(res, 404, 'not_found', 'Delivery tidak ditemukan');
        if (deliveryMatch[2] === 'mark-done') {
          if (delivery.status !== 'action_required') return fail(res, 409, 'not_action_required', 'Hanya delivery manual yang menunggu tindakan yang bisa ditandai selesai');
          store.update('deliveries', delivery.id, { status: 'published', published_at: new Date().toISOString(), reported_manually: true });
          refreshPostStatus(store.get('posts', delivery.post_id));
          return sendJson(res, 200, store.get('deliveries', delivery.id));
        }
        if (!['failed', 'needs_reauth'].includes(delivery.status)) {
          return fail(res, 409, 'not_retryable', 'Hanya delivery gagal yang aman dicoba lagi; status unknown harus dicek manual dulu agar tidak dobel');
        }
        store.update('deliveries', delivery.id, { status: 'scheduled', scheduled_at: new Date().toISOString(), attempts: 0, error: null });
        await runDueDeliveries();
        return sendJson(res, 200, store.get('deliveries', delivery.id));
      }

      if (path === '/v1/insights/summary' && method === 'GET') {
        const byStatus = {};
        for (const d of store.list('deliveries')) byStatus[d.status] = (byStatus[d.status] || 0) + 1;
        const byPlatform = {};
        for (const d of store.list('deliveries')) {
          const destination = store.get('destinations', d.destination_id);
          const platform = destination?.platform || 'unknown';
          byPlatform[platform] = byPlatform[platform] || { total: 0, published: 0 };
          byPlatform[platform].total += 1;
          if (d.status === 'published') byPlatform[platform].published += 1;
        }
        return sendJson(res, 200, {
          destinations: store.list('destinations').length,
          posts: store.list('posts').length,
          deliveries_by_status: byStatus,
          deliveries_by_platform: byPlatform,
        });
      }

      return fail(res, 404, 'not_found', `Endpoint ${method} ${path} tidak ada`);
    } catch (err) {
      if (err instanceof SyntaxError) return fail(res, 400, 'invalid_json', 'Body harus JSON yang valid');
      return fail(res, 500, 'internal_error', err.message);
    }
  });

  return { server, store, runDueDeliveries };
}
