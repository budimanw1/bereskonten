// BeresKonten API — Cloudflare Worker + D1 + Cron Trigger.
// Endpoint sama dengan versi Node di ../src/app.js.
const PLATFORMS = ['telegram', 'instagram', 'tiktok', 'threads', 'youtube', 'facebook', 'x', 'pinterest', 'linkedin', 'discord'];
const MAX_RETRIES = 3;
const RETRY_DELAYS_MS = [30_000, 120_000, 600_000];
const ENDPOINTS = [
  'GET /health', 'GET /v1/openapi.json', 'GET /v1/me',
  'GET /v1/destinations', 'POST /v1/destinations', 'GET /v1/destinations/{id}', 'DELETE /v1/destinations/{id}', 'POST /v1/destinations/{id}/test',
  'GET /v1/posts', 'POST /v1/posts', 'GET /v1/posts/{id}', 'PATCH /v1/posts/{id}', 'DELETE /v1/posts/{id}',
  'POST /v1/posts/{id}/schedule', 'POST /v1/posts/{id}/publish-now', 'POST /v1/posts/{id}/cancel',
  'GET /v1/deliveries', 'POST /v1/deliveries/{id}/retry', 'POST /v1/deliveries/{id}/mark-done',
  'GET /v1/insights/summary',
];


const page = (title, body) => new Response(
  `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — BeresKonten</title></head><body style="font-family:system-ui;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.6"><h1>${title}</h1>${body}</body></html>`,
  { headers: { 'content-type': 'text/html; charset=utf-8' } },
);

const now = () => new Date().toISOString();
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const fail = (status, code, message) => json({ error: { code, message } }, status);

const AUTOMATIC_PLATFORMS = ['tiktok', 'instagram', 'threads', 'facebook', 'telegram'];
function publicDestination(d) {
  return { ...d, capability: AUTOMATIC_PLATFORMS.includes(d.platform) ? 'automatic' : 'action_needed' };
}
function publicPost(p) {
  return { ...p, destination_ids: JSON.parse(p.destination_ids), caption_variants: JSON.parse(p.caption_variants || '{}') };
}

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function telegramCall(env, method, payload) {
  if (!env.TELEGRAM_BOT_TOKEN) {
    const err = new Error('TELEGRAM_BOT_TOKEN belum diset');
    err.code = 'needs_reauth';
    throw err;
  }
  let res;
  try {
    res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
    });
  } catch (e) {
    const err = new Error(`Telegram tidak terjangkau: ${e.message}`);
    err.code = 'unknown';
    throw err;
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) {
    const err = new Error(body.description || `Telegram HTTP ${res.status}`);
    err.code = res.status === 401 || res.status === 403 ? 'needs_reauth' : 'failed';
    err.retryAfter = body.parameters?.retry_after || null;
    throw err;
  }
  return body.result;
}

function platformError(message, status) {
  const err = new Error(message);
  err.code = status === 401 || status === 403 ? 'needs_reauth' : 'failed';
  return err;
}
async function graphCall(url, token, payload) {
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  } catch (e) {
    const err = new Error(`Platform tidak terjangkau: ${e.message}`);
    err.code = 'unknown';
    throw err;
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw platformError(body.error?.message || `HTTP ${res.status}`, res.status);
  return body;
}
function requireToken(env, names, label) {
  for (const name of names) if (env[name]) return env[name];
  const err = new Error(`${label} belum disambungkan (${names.join(' / ')} belum diset)`);
  err.code = 'needs_reauth';
  throw err;
}

// Fokus utama: TikTok + Meta (Instagram, Threads, Fanspage).
async function sendToPlatform(env, destination, post, text) {
  const externalId = destination.chat_id;
  if (destination.platform === 'facebook') {
    const token = requireToken(env, ['META_PAGE_ACCESS_TOKEN', 'META_ACCESS_TOKEN'], 'Fanspage');
    if (!externalId) throw platformError('chat_id Fanspage (Page ID) wajib diisi', 400);
    const result = post.media_url
      ? await graphCall(`https://graph.facebook.com/v21.0/${externalId}/photos`, token, { url: post.media_url, caption: text })
      : await graphCall(`https://graph.facebook.com/v21.0/${externalId}/feed`, token, { message: text });
    return { provider_message_id: String(result.post_id || result.id) };
  }
  if (destination.platform === 'instagram') {
    const token = requireToken(env, ['INSTAGRAM_ACCESS_TOKEN', 'META_ACCESS_TOKEN'], 'Instagram');
    if (!externalId) throw platformError('chat_id Instagram (IG User ID) wajib diisi', 400);
    if (!post.media_url) throw platformError('Instagram butuh media_url (foto/video publik)', 400);
    const container = await graphCall(`https://graph.facebook.com/v21.0/${externalId}/media`, token, { image_url: post.media_url, caption: text });
    const published = await graphCall(`https://graph.facebook.com/v21.0/${externalId}/media_publish`, token, { creation_id: container.id });
    return { provider_message_id: String(published.id) };
  }
  if (destination.platform === 'threads') {
    const token = requireToken(env, ['THREADS_ACCESS_TOKEN'], 'Threads');
    if (!externalId) throw platformError('chat_id Threads (Threads User ID) wajib diisi', 400);
    const container = await graphCall(`https://graph.threads.net/v1.0/${externalId}/threads`, token,
      post.media_url ? { media_type: 'IMAGE', image_url: post.media_url, text } : { media_type: 'TEXT', text });
    const published = await graphCall(`https://graph.threads.net/v1.0/${externalId}/threads_publish`, token, { creation_id: container.id });
    return { provider_message_id: String(published.id) };
  }
  if (destination.platform === 'tiktok') {
    let token = env.TIKTOK_ACCESS_TOKEN;
    if (!token) {
      const conn = await env.DB.prepare("SELECT access_token FROM connections WHERE platform = 'tiktok' ORDER BY updated_at DESC").first().catch(() => null);
      token = conn?.access_token;
    }
    if (!token) {
      const err = new Error('TikTok belum disambungkan, buka /auth/tiktok/start untuk otorisasi');
      err.code = 'needs_reauth';
      throw err;
    }
    if (!post.media_url) throw platformError('TikTok foto butuh media_url publik', 400);
    // Belum lolos audit TikTok: Direct Post terkunci SELF_ONLY. Setelah audit, set TIKTOK_PRIVACY_LEVEL=PUBLIC_TO_EVERYONE.
    const result = await graphCall('https://open.tiktokapis.com/v2/post/publish/content/init/', token, {
      post_info: {
        title: text.slice(0, 2200),
        privacy_level: env.TIKTOK_PRIVACY_LEVEL || 'SELF_ONLY',
        disable_comment: false,
        auto_add_music: true,
      },
      source_info: { source: 'PULL_FROM_URL', photo_cover_index: 0, photo_images: [post.media_url] },
      post_mode: 'DIRECT_POST',
      media_type: 'PHOTO',
    });
    if (result.error?.code && result.error.code !== 'ok') throw platformError(result.error.message || 'TikTok menolak posting', 400);
    return { provider_message_id: String(result.data?.publish_id || '') };
  }
  if (destination.platform === 'telegram') {
    const result = post.media_url
      ? await telegramCall(env, 'sendPhoto', { chat_id: destination.chat_id, photo: post.media_url, caption: text.slice(0, 900) })
      : await telegramCall(env, 'sendMessage', { chat_id: destination.chat_id, text: text.slice(0, 3500) });
    return { provider_message_id: String(result.message_id) };
  }
  const err = new Error(`Platform ${destination.platform} belum otomatis`);
  err.code = 'manual';
  throw err;
}

async function refreshPostStatus(env, postId) {
  const { results } = await env.DB.prepare('SELECT status FROM deliveries WHERE post_id = ?').bind(postId).all();
  if (!results.length) return;
  let status;
  if (results.every((d) => d.status === 'published')) status = 'published';
  else if (results.some((d) => d.status === 'published')) status = 'partially_published';
  else if (results.every((d) => ['failed', 'expired', 'cancelled', 'needs_reauth', 'unknown'].includes(d.status))) status = 'failed';
  else if (results.some((d) => d.status === 'action_required')) status = 'action_required';
  if (status) await env.DB.prepare('UPDATE posts SET status = ?, updated_at = ? WHERE id = ?').bind(status, now(), postId).run();
}

async function attemptDelivery(env, delivery) {
  const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(delivery.post_id).first();
  const destination = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(delivery.destination_id).first();
  if (!post || !destination) return;
  const update = (fields) => {
    const keys = Object.keys(fields);
    return env.DB.prepare(`UPDATE deliveries SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
      .bind(...keys.map((k) => fields[k]), now(), delivery.id).run();
  };
  if (post.expires_at && Date.now() > Date.parse(post.expires_at)) {
    await update({ status: 'expired', error: 'Promo sudah kedaluwarsa sebelum tayang' });
    return refreshPostStatus(env, post.id);
  }
  if (!AUTOMATIC_PLATFORMS.includes(destination.platform)) {
    await update({ status: 'action_required', error: null });
    return refreshPostStatus(env, post.id);
  }
  const attempts = delivery.attempts + 1;
  await update({ status: 'sending', attempts });
  try {
    const variants = JSON.parse(post.caption_variants || '{}');
    const text = variants[destination.id] || post.text;
    const result = await sendToPlatform(env, destination, post, text);
    await update({ status: 'published', error: null, provider_message_id: result.provider_message_id, published_at: now() });
  } catch (err) {
    if (err.code === 'unknown') await update({ status: 'unknown', error: err.message });
    else if (err.code === 'needs_reauth') await update({ status: 'needs_reauth', error: err.message });
    else if (attempts < MAX_RETRIES) {
      const delay = err.retryAfter ? err.retryAfter * 1000 : RETRY_DELAYS_MS[attempts - 1] || 600_000;
      await update({ status: 'retry_wait', error: err.message, next_attempt_at: new Date(Date.now() + delay).toISOString() });
    } else await update({ status: 'failed', error: err.message });
  }
  return refreshPostStatus(env, post.id);
}

async function runDueDeliveries(env) {
  const ts = now();
  const { results } = await env.DB.prepare(
    `SELECT * FROM deliveries WHERE (status = 'scheduled' AND scheduled_at <= ?) OR (status = 'retry_wait' AND next_attempt_at <= ?) LIMIT 50`,
  ).bind(ts, ts).all();
  for (const delivery of results) await attemptDelivery(env, delivery);
  return results.length;
}

async function schedulePost(env, post, scheduledAt) {
  for (const destinationId of JSON.parse(post.destination_ids)) {
    const existing = await env.DB.prepare(
      "SELECT id FROM deliveries WHERE post_id = ? AND destination_id = ? AND status != 'cancelled'",
    ).bind(post.id, destinationId).first();
    if (existing) continue;
    await env.DB.prepare(
      'INSERT INTO deliveries (id, post_id, destination_id, status, scheduled_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).bind(crypto.randomUUID(), post.id, destinationId, 'scheduled', scheduledAt, now(), now()).run();
  }
  await env.DB.prepare('UPDATE posts SET status = ?, scheduled_at = ?, updated_at = ? WHERE id = ?')
    .bind('scheduled', scheduledAt, now(), post.id).run();
  return env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runDueDeliveries(env));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '') || '/';
    const method = request.method;
    try {

      if (path === '/') return page('BeresKonten', '<p><strong>Konten tayang, urusan beres.</strong></p><p>BeresKonten adalah penjadwal dan penerbit konten untuk kreator affiliate, UMKM, dan freelancer Indonesia, dengan fokus TikTok, Instagram, Threads, dan Fanspage.</p><p><a href="/privacy">Kebijakan Privasi</a> · <a href="/terms">Syarat Layanan</a></p>');
      if (path === '/privacy') return page('Kebijakan Privasi', '<p>BeresKonten hanya memakai data yang diperlukan untuk menjadwalkan dan menerbitkan konten yang Anda buat sendiri: isi konten, jadwal, dan token akses platform yang Anda sambungkan. Token disimpan terenkripsi sebagai secret dan tidak dijual atau dibagikan ke pihak lain. Konten hanya diterbitkan ke akun yang Anda sambungkan dan Anda setujui. Anda dapat mencabut akses kapan saja dari pengaturan platform terkait dan meminta penghapusan data melalui halaman ini. Kami tidak meminta kata sandi akun media sosial Anda.</p>');
      if (path === '/terms') return page('Syarat Layanan', '<p>Dengan memakai BeresKonten Anda setuju hanya menerbitkan konten yang Anda miliki haknya, mematuhi aturan tiap platform, dan meninjau konten sebelum tayang. Layanan disediakan apa adanya selama masa pengembangan; ketersediaan fitur tiap platform mengikuti izin resmi platform tersebut.</p>');

      if (path === '/auth/tiktok/start') {
        if (!env.TIKTOK_CLIENT_KEY) return page('TikTok belum siap', '<p>TIKTOK_CLIENT_KEY belum diset di server.</p>');
        const state = crypto.randomUUID();
        const authUrl = 'https://www.tiktok.com/v2/auth/authorize/?' + new URLSearchParams({
          client_key: env.TIKTOK_CLIENT_KEY,
          scope: 'user.info.basic,video.publish,video.upload',
          response_type: 'code',
          redirect_uri: `${url.origin}/auth/tiktok/callback`,
          state,
        }).toString();
        return Response.redirect(authUrl, 302);
      }
      if (path === '/auth/tiktok/callback') {
        const code = url.searchParams.get('code');
        if (!code) return page('TikTok belum tersambung', '<p>Kode otorisasi tidak ditemukan. Coba lagi dari /auth/tiktok/start.</p>');
        if (!env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET) return page('TikTok belum siap', '<p>Client key/secret TikTok belum diset di server.</p>');
        const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_key: env.TIKTOK_CLIENT_KEY,
            client_secret: env.TIKTOK_CLIENT_SECRET,
            code,
            grant_type: 'authorization_code',
            redirect_uri: `${url.origin}/auth/tiktok/callback`,
          }).toString(),
        });
        const tokenBody = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenBody.access_token) {
          return page('TikTok gagal tersambung', `<p>${tokenBody.error_description || tokenBody.message || 'Penukaran kode gagal.'}</p>`);
        }
        await env.DB.prepare('CREATE TABLE IF NOT EXISTS connections (id TEXT PRIMARY KEY, platform TEXT NOT NULL, external_id TEXT, access_token TEXT NOT NULL, refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)').run();
        await env.DB.prepare('INSERT INTO connections (id, platform, external_id, access_token, refresh_token, scope, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(crypto.randomUUID(), 'tiktok', tokenBody.open_id || null, tokenBody.access_token, tokenBody.refresh_token || null, tokenBody.scope || null,
            tokenBody.expires_in ? new Date(Date.now() + tokenBody.expires_in * 1000).toISOString() : null, now(), now()).run();
        return page('TikTok tersambung', '<p>Akun TikTok berhasil disambungkan ke BeresKonten. Anda dapat menutup halaman ini.</p>');
      }
      if (path === '/tiktok-developers-site-verification.txt') return new Response('tiktok-developers-site-verification=7h4O3Qw3I6T7rFyq4jWQ2r0C1zYg6FqM', { headers: { 'content-type': 'text/plain' } });
      if (path === '/health') return json({ ok: true, service: 'bereskonten', version: '0.1.0' });
      if (path === '/v1/openapi.json') return json({ openapi: '3.1.0', info: { title: 'BeresKonten API', version: '0.1.0' }, endpoints: ENDPOINTS });
      if (env.BERESKONTEN_API_KEY && request.headers.get('authorization') !== `Bearer ${env.BERESKONTEN_API_KEY}`) {
        return fail(401, 'unauthorized', 'Header Authorization: Bearer <api_key> wajib dan harus benar');
      }
      const body = method === 'GET' || method === 'DELETE' ? {} : await request.json().catch(() => ({}));

      if (path === '/v1/me' && method === 'GET') return json({ name: 'BeresKonten', timezone: 'Asia/Jakarta', platforms: PLATFORMS });

      if (path === '/v1/destinations' && method === 'GET') {
        const { results } = await env.DB.prepare('SELECT * FROM destinations ORDER BY created_at').all();
        return json({ data: results.map(publicDestination) });
      }
      if (path === '/v1/destinations' && method === 'POST') {
        if (!PLATFORMS.includes(body.platform)) return fail(400, 'invalid_platform', `platform harus salah satu: ${PLATFORMS.join(', ')}`);
        if (!body.name) return fail(400, 'invalid_name', 'name wajib diisi');
        if (body.platform === 'telegram' && !body.chat_id) return fail(400, 'invalid_chat_id', 'chat_id wajib untuk Telegram, mis. @namachannel');
        const id = crypto.randomUUID();
        await env.DB.prepare('INSERT INTO destinations (id, platform, name, chat_id, username, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(id, body.platform, body.name, body.chat_id || null, body.username || null, now(), now()).run();
        const row = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(id).first();
        return json(publicDestination(row), 201);
      }
      const destMatch = path.match(/^\/v1\/destinations\/([^/]+)(\/test)?$/);
      if (destMatch) {
        const destination = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(destMatch[1]).first();
        if (!destination) return fail(404, 'not_found', 'Destination tidak ditemukan');
        if (destMatch[2] === '/test' && method === 'POST') {
          if (!AUTOMATIC_PLATFORMS.includes(destination.platform)) return fail(400, 'manual_platform', 'Platform ini masih manual, belum bisa tes otomatis');
          try {
            const result = await sendToPlatform(env, destination, { media_url: null, caption_variants: '{}' }, 'BeresKonten tersambung. Konten tayang, urusan beres.');
            return json({ ok: true, provider_message_id: result.provider_message_id });
          } catch (err) {
            return fail(502, err.code || 'failed', err.message);
          }
        }
        if (method === 'GET') return json(publicDestination(destination));
        if (method === 'DELETE') {
          await env.DB.prepare('DELETE FROM destinations WHERE id = ?').bind(destination.id).run();
          return json({ ok: true });
        }
      }

      if (path === '/v1/posts' && method === 'GET') {
        const status = url.searchParams.get('status');
        const { results } = status
          ? await env.DB.prepare('SELECT * FROM posts WHERE status = ? ORDER BY created_at DESC').bind(status).all()
          : await env.DB.prepare('SELECT * FROM posts ORDER BY created_at DESC').all();
        return json({ data: results.map(publicPost) });
      }
      if (path === '/v1/posts' && method === 'POST') {
        const idempotencyKey = request.headers.get('idempotency-key');
        let hash = null;
        if (idempotencyKey) {
          hash = await sha256(JSON.stringify(body));
          const seen = await env.DB.prepare('SELECT * FROM idempotency WHERE key = ?').bind(idempotencyKey).first();
          if (seen && seen.hash !== hash) return fail(409, 'idempotency_conflict', 'Idempotency-Key sama tetapi isi permintaan berbeda');
          if (seen) {
            const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(seen.post_id).first();
            return json(publicPost(post), 201);
          }
        }
        if (!body.text || typeof body.text !== 'string') return fail(400, 'invalid_text', 'text wajib diisi');
        if (!Array.isArray(body.destination_ids) || !body.destination_ids.length) return fail(400, 'invalid_destinations', 'destination_ids wajib berisi minimal satu tujuan');
        for (const id of body.destination_ids) {
          const found = await env.DB.prepare('SELECT id FROM destinations WHERE id = ?').bind(id).first();
          if (!found) return fail(400, 'unknown_destination', `Destination ${id} tidak ditemukan`);
        }
        if (body.expires_at && Number.isNaN(Date.parse(body.expires_at))) return fail(400, 'invalid_expires_at', 'expires_at harus tanggal ISO');
        const id = crypto.randomUUID();
        await env.DB.prepare(
          'INSERT INTO posts (id, text, media_url, destination_ids, caption_variants, expires_at, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).bind(id, body.text, body.media_url || null, JSON.stringify(body.destination_ids), JSON.stringify(body.caption_variants || {}), body.expires_at || null, 'draft', now(), now()).run();
        if (idempotencyKey) {
          await env.DB.prepare('INSERT INTO idempotency (key, hash, post_id) VALUES (?, ?, ?)').bind(idempotencyKey, hash, id).run();
        }
        const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first();
        return json(publicPost(post), 201);
      }
      const postMatch = path.match(/^\/v1\/posts\/([^/]+)(\/(schedule|publish-now|cancel))?$/);
      if (postMatch) {
        const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(postMatch[1]).first();
        if (!post) return fail(404, 'not_found', 'Post tidak ditemukan');
        const action = postMatch[3];
        if (!action && method === 'GET') {
          const { results } = await env.DB.prepare('SELECT * FROM deliveries WHERE post_id = ?').bind(post.id).all();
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
            await env.DB.prepare(`UPDATE posts SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
              .bind(...keys.map((k) => fields[k]), now(), post.id).run();
          }
          const fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          return json(publicPost(fresh));
        }
        if (!action && method === 'DELETE') {
          await env.DB.prepare('DELETE FROM deliveries WHERE post_id = ?').bind(post.id).run();
          await env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(post.id).run();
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
          const fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          const { results } = await env.DB.prepare('SELECT * FROM deliveries WHERE post_id = ?').bind(post.id).all();
          return json({ ...publicPost(fresh), deliveries: results });
        }
        if (action === 'cancel' && method === 'POST') {
          await env.DB.prepare("UPDATE deliveries SET status = 'cancelled', updated_at = ? WHERE post_id = ? AND status IN ('scheduled', 'retry_wait', 'action_required')")
            .bind(now(), post.id).run();
          await env.DB.prepare("UPDATE posts SET status = 'cancelled', updated_at = ? WHERE id = ?").bind(now(), post.id).run();
          const fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          return json(publicPost(fresh));
        }
      }

      if (path === '/v1/deliveries' && method === 'GET') {
        const postId = url.searchParams.get('post_id');
        const status = url.searchParams.get('status');
        let query = 'SELECT * FROM deliveries WHERE 1 = 1';
        const binds = [];
        if (postId) { query += ' AND post_id = ?'; binds.push(postId); }
        if (status) { query += ' AND status = ?'; binds.push(status); }
        const { results } = await env.DB.prepare(query).bind(...binds).all();
        return json({ data: results });
      }
      const deliveryMatch = path.match(/^\/v1\/deliveries\/([^/]+)\/(retry|mark-done)$/);
      if (deliveryMatch && method === 'POST') {
        const delivery = await env.DB.prepare('SELECT * FROM deliveries WHERE id = ?').bind(deliveryMatch[1]).first();
        if (!delivery) return fail(404, 'not_found', 'Delivery tidak ditemukan');
        if (deliveryMatch[2] === 'mark-done') {
          if (delivery.status !== 'action_required') return fail(409, 'not_action_required', 'Hanya delivery manual yang menunggu tindakan yang bisa ditandai selesai');
          await env.DB.prepare("UPDATE deliveries SET status = 'published', published_at = ?, reported_manually = 1, updated_at = ? WHERE id = ?")
            .bind(now(), now(), delivery.id).run();
          await refreshPostStatus(env, delivery.post_id);
          const fresh = await env.DB.prepare('SELECT * FROM deliveries WHERE id = ?').bind(delivery.id).first();
          return json(fresh);
        }
        if (!['failed', 'needs_reauth'].includes(delivery.status)) {
          return fail(409, 'not_retryable', 'Hanya delivery gagal yang aman dicoba lagi; status unknown harus dicek manual dulu agar tidak dobel');
        }
        await env.DB.prepare("UPDATE deliveries SET status = 'scheduled', scheduled_at = ?, attempts = 0, error = NULL, updated_at = ? WHERE id = ?")
          .bind(now(), now(), delivery.id).run();
        await runDueDeliveries(env);
        const fresh = await env.DB.prepare('SELECT * FROM deliveries WHERE id = ?').bind(delivery.id).first();
        return json(fresh);
      }

      if (path === '/v1/insights/summary' && method === 'GET') {
        const { results: byStatusRows } = await env.DB.prepare('SELECT status, COUNT(*) AS n FROM deliveries GROUP BY status').all();
        const { results: byPlatformRows } = await env.DB.prepare(
          `SELECT COALESCE(d.platform, 'unknown') AS platform, COUNT(*) AS total,
                  SUM(CASE WHEN dl.status = 'published' THEN 1 ELSE 0 END) AS published
           FROM deliveries dl LEFT JOIN destinations d ON d.id = dl.destination_id GROUP BY platform`,
        ).all();
        const counts = await env.DB.prepare(
          'SELECT (SELECT COUNT(*) FROM destinations) AS destinations, (SELECT COUNT(*) FROM posts) AS posts',
        ).first();
        return json({
          destinations: counts.destinations,
          posts: counts.posts,
          deliveries_by_status: Object.fromEntries(byStatusRows.map((r) => [r.status, r.n])),
          deliveries_by_platform: Object.fromEntries(byPlatformRows.map((r) => [r.platform, { total: r.total, published: r.published }])),
        });
      }

      return fail(404, 'not_found', `Endpoint ${method} ${path} tidak ada`);
    } catch (err) {
      return fail(500, 'internal_error', err.message);
    }
  },
};
