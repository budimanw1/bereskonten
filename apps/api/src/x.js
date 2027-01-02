// Backend X (Twitter): OAuth 2.0 authorization code + PKCE (S256) terpisah,
// token user tersimpan terenkripsi di tabel connections, posting teks/media/
// reply/thread, history, insights metrik publik, dan kuota/biaya pay-per-use
// yang jujur. Tanpa X_CLIENT_ID semua alur berhenti "belum dikonfigurasi";
// tidak ada data contoh dan tidak ada pembayaran/top-up dari sini.
//
// Biaya X bersifat pay-per-use dan dibayar pemilik app lewat kredit di
// developer console X. Tarif estimasi di bawah adalah tarif yang diketahui
// per Desember 2026 dan dapat berubah; angka ini estimasi, bukan saldo dan
// bukan biaya aktual. Tanpa kredit, X dapat menolak posting/read walaupun
// OAuth berhasil — penolakan itu diteruskan apa adanya.
import { decryptToken, encryptTokenValue, base64UrlEncode } from '../../../packages/shared/src/security.js';
import { fetchPublicHttps } from './http-security.js';
import { grantList, requestedScopes } from './platform-permissions.js';

export const X_SCOPES = 'tweet.read tweet.write users.read media.write offline.access';
export const X_RATES_USD = {
  post_without_url: 0.015,
  post_with_url: 0.20,
  summoned_reply: 0.01,
  read_post: 0.005,
  read_user: 0.010,
  owned_read: 0.001,
  media_metadata: 0.005,
};
export const X_RATES_NOTE = 'Estimasi tarif pay-per-use X yang diketahui per Desember 2026; tarif dapat berubah dan biaya aktual ditentukan X. Kredit dibayar pemilik app di developer console X; BeresKonten tidak melakukan pembayaran.';

export function xConfigured(env) { return Boolean(env.X_CLIENT_ID); }
export function xScopes(env) {
  if (env.X_SCOPES) return requestedScopes(env.X_SCOPES, X_SCOPES, ' ', X_SCOPES);
  return X_SCOPES;
}
function err(message, code = 'failed', status = 502) {
  return Object.assign(new Error(message), { code, status });
}
function notConfigured() {
  return err('X belum dikonfigurasi: X_CLIENT_ID belum dipasang di Worker. Buat app di developer console X, daftarkan redirect URI /auth/x/callback, lalu pasang X_CLIENT_ID (dan X_CLIENT_SECRET bila confidential client).', 'platform_not_configured', 503);
}

// PKCE S256: verifier acak 64 byte, challenge = base64url(SHA-256(verifier)).
export async function xPkcePair() {
  const bytes = new Uint8Array(64);
  crypto.getRandomValues(bytes);
  const verifier = base64UrlEncode(bytes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: base64UrlEncode(new Uint8Array(digest)) };
}
export function xAuthUrl(env, redirect, state, challenge) {
  if (!xConfigured(env)) throw notConfigured();
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: env.X_CLIENT_ID,
    redirect_uri: redirect,
    scope: xScopes(env),
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  return 'https://x.com/i/oauth2/authorize?' + q;
}
async function xTokenRequest(env, params) {
  if (!xConfigured(env)) throw notConfigured();
  const headers = { 'content-type': 'application/x-www-form-urlencoded' };
  const body = new URLSearchParams(params);
  if (env.X_CLIENT_SECRET) {
    // Confidential client: HTTP Basic client_id:client_secret.
    headers.authorization = 'Basic ' + btoa(env.X_CLIENT_ID + ':' + env.X_CLIENT_SECRET);
  } else {
    // Public client: PKCE + client_id di body.
    body.set('client_id', env.X_CLIENT_ID);
  }
  const res = await fetch('https://api.x.com/2/oauth2/token', { method: 'POST', headers, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw err('X menolak otorisasi. Periksa izin app dan hubungkan ulang.', 'needs_reauth', 401);
  }
  return data;
}
export function xExchangeCode(env, code, redirect, verifier) {
  return xTokenRequest(env, {
    grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier,
  });
}

async function xFetch(env, token, path, init = {}) {
  const res = await fetch('https://api.x.com/2/' + path, {
    ...init,
    headers: {
      authorization: 'Bearer ' + token,
      ...(init.body && typeof init.body === 'string' ? { 'content-type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail || data?.title || '';
    if (res.status === 429) {
      const reset = Number(res.headers.get('x-rate-limit-reset')) || 0;
      const retryAfter = reset ? Math.max(1, reset - Math.floor(Date.now() / 1000)) : 60;
      throw Object.assign(err('X membatasi laju permintaan (429). Coba lagi setelah jeda rate limit.', 'rate_limited', 429), { retryAfter });
    }
    if (res.status === 401 || res.status === 403) {
      throw err('X menolak permintaan: izin/kredit app tidak cukup atau token tidak berlaku. ' + detail, 'needs_reauth', res.status);
    }
    if (res.status === 402) {
      throw err('X menolak permintaan: kredit pay-per-use app habis atau belum diisi pemilik app.', 'x_credit_required', 402);
    }
    throw err('X menolak permintaan (HTTP ' + res.status + '). ' + detail, 'failed', res.status);
  }
  return { data, headers: res.headers };
}
export async function xProfile(env, token) {
  const { data } = await xFetch(env, token,
    'users/me?user.fields=created_at,description,profile_image_url,public_metrics,verified');
  if (!data.data?.id) throw err('Profil X tidak memberi id pengguna (scope users.read belum disetujui?)', 'needs_reauth', 401);
  return data.data;
}
export async function syncXDestination(env, upsertDestination, opts = {}) {
  const token = opts.accessToken || await xToken(env, opts.connectionId, opts.ownerUserId);
  const me = await xProfile(env, token);
  const saved = await upsertDestination(env, {
    platform: 'x',
    name: me.name || ('@' + me.username),
    chat_id: String(me.id),
    username: me.username || null,
    metadata: {
      kind: 'user', picture_url: me.profile_image_url || null,
      description: me.description || null, verified: me.verified ?? null,
      public_metrics: me.public_metrics || null,
      cost_note: 'Posting X berbayar pay-per-use dari kredit app pemilik.',
    },
  }, opts);
  return { destinations: [saved], profile: me };
}
export async function xConnection(env, connectionId, ownerUserId) {
  const row = connectionId
    ? await env.DB.prepare("SELECT * FROM connections WHERE id = ? AND platform = 'x'").bind(connectionId).first().catch(() => null)
    : ownerUserId
      ? await env.DB.prepare("SELECT * FROM connections WHERE platform = 'x' AND user_id = ? ORDER BY created_at DESC LIMIT 1").bind(ownerUserId).first().catch(() => null)
      : null;
  if (row && ownerUserId && row.user_id !== ownerUserId) {
    throw err('Koneksi X ini belum terikat akunmu. Hubungkan ulang.', 'needs_reauth', 403);
  }
  if (!row?.access_token && !row?.refresh_token) {
    throw err('X belum terhubung. Buka /auth/x/start dulu.', 'needs_reauth', 401);
  }
  return {
    ...row,
    access_token: row.access_token ? await decryptToken(env, row.access_token) : null,
    refresh_token: row.refresh_token ? await decryptToken(env, row.refresh_token) : null,
    _stored_refresh_token: row.refresh_token || null,
  };
}
export async function xToken(env, connectionId, ownerUserId) {
  const row = await xConnection(env, connectionId, ownerUserId);
  const exp = Number(row.expires_at) || Date.parse(row.expires_at) || 0;
  if (row.access_token && exp > Date.now() + 60000) return row.access_token;
  if (!row.refresh_token) throw err('Token X kedaluwarsa dan tidak ada refresh token (scope offline.access). Hubungkan ulang di /auth/x/start.', 'needs_reauth', 401);
  const data = await xTokenRequest(env, { grant_type: 'refresh_token', refresh_token: row.refresh_token });
  // Refresh token X berotasi: update bersyarat pada token lama agar proses
  // bersamaan tidak menimpa token yang lebih baru.
  const updated = await env.DB.prepare(
    'UPDATE connections SET access_token = ?, refresh_token = ?, scope = ?, expires_at = ?, updated_at = ? WHERE id = ? AND refresh_token = ?')
    .bind(
      await encryptTokenValue(env, data.access_token),
      await encryptTokenValue(env, data.refresh_token || row.refresh_token),
      grantList(data.scope).join(' ') || row.scope || null,
      Date.now() + (data.expires_in || 7200) * 1000,
      new Date().toISOString(), row.id,
      row._stored_refresh_token,
    ).run().catch(() => null);
  if (!updated?.meta?.changes) {
    // Baris berubah di proses lain: pakai token segar dari database bila ada.
    const fresh = await xConnection(env, row.id, ownerUserId).catch(() => null);
    const freshExp = Number(fresh?.expires_at) || 0;
    if (fresh?.access_token && freshExp > Date.now()) return fresh.access_token;
  }
  return data.access_token;
}

// ------------------------------------------------------------ biaya jujur
const URL_RE = /(https?:\/\/|www\.)\S+|\b[\w-]+\.(com|net|org|io|co|id|me|tv|gg|xyz|app|dev|link|site|online|store|info|biz|edu|gov)\b/i;
export function xTextHasUrl(text) { return URL_RE.test(String(text || '')); }
export function xCostEstimate({ text = '', threadParts = [], replyToId = null } = {}) {
  const parts = [String(text || ''), ...threadParts.map((p) => String(p?.text || p || ''))];
  const items = parts.map((part, i) => {
    const withUrl = xTextHasUrl(part);
    return {
      index: i,
      kind: i === 0 && replyToId ? 'reply' : 'post',
      has_url: withUrl,
      estimated_usd: withUrl ? X_RATES_USD.post_with_url : X_RATES_USD.post_without_url,
    };
  });
  return {
    currency: 'USD',
    estimated_total_usd: Math.round(items.reduce((a, b) => a + b.estimated_usd, 0) * 1000) / 1000,
    items,
    rates_usd: X_RATES_USD,
    note: X_RATES_NOTE,
  };
}
export async function xQuota(env, destination, ownerUserId) {
  const base = {
    platform: 'x',
    configured: xConfigured(env),
    destination_id: destination?.id || null,
    rates_usd: X_RATES_USD,
    note: X_RATES_NOTE,
    rate_limits: {
      create_post_per_user_15m: 100,
      create_post_per_app_24h: 10000,
      note: 'Batas laju yang diketahui; header x-rate-limit-* dari respons X lebih otoritatif.',
    },
  };
  if (!xConfigured(env)) return { ...base, status: 'not_configured', usage: null };
  if (!env.X_BEARER_TOKEN) {
    return {
      ...base, status: 'usage_not_configured', usage: null,
      usage_note: 'X_BEARER_TOKEN (app bearer) belum dipasang, jadi pemakaian kredit tidak dibaca. Pasang bearer token app untuk membaca GET /2/usage/tweets; saldo kredit tetap hanya terlihat di developer console X.',
    };
  }
  const res = await fetch('https://api.x.com/2/usage/tweets', {
    headers: { authorization: 'Bearer ' + env.X_BEARER_TOKEN },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ...base, status: 'usage_unavailable', usage: null, usage_note: 'X menolak membaca usage (HTTP ' + res.status + '). Periksa bearer token app dan kredit.' };
  }
  return { ...base, status: 'ok', usage: data.data || data };
}

// ---------------------------------------------------------------- posting
async function fetchMediaBytes(item, maxBytes) {
  const res = await fetchPublicHttps(item.url, { timeoutMs: 60000 });
  if (!res.ok) throw err('Media tidak bisa diambil: HTTP ' + res.status, 'invalid', 400);
  const declared = Number(res.headers.get('content-length')) || 0;
  if (declared > maxBytes) throw err('Media melebihi batas ukuran X', 'invalid', 400);
  const ctype = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.byteLength > maxBytes) throw err('Media melebihi batas ukuran X', 'invalid', 400);
  if (!buf.byteLength) throw err('Media kosong', 'invalid', 400);
  return { bytes: buf, contentType: ctype || 'application/octet-stream' };
}
function mediaKind(item, contentType) {
  const type = String(item.type || '').toLowerCase();
  if (type === 'video' || contentType.startsWith('video/') || /\.(mp4|mov)(?:\?|$)/i.test(item.url)) return 'video';
  if (contentType === 'image/gif' || /\.gif(?:\?|$)/i.test(item.url)) return 'gif';
  return 'image';
}
async function xUploadMedia(env, token, item, altText) {
  const { bytes, contentType } = await fetchMediaBytes(item, 512 * 1024 * 1024);
  const kind = mediaKind(item, contentType);
  const category = kind === 'video' ? 'tweet_video' : kind === 'gif' ? 'tweet_gif' : 'tweet_image';
  let mediaId;
  if (bytes.byteLength <= 5 * 1024 * 1024 && kind === 'image') {
    const form = new FormData();
    form.append('media', new Blob([bytes], { type: contentType }), 'media');
    form.append('media_category', category);
    const { data } = await xFetch(env, token, 'media/upload', { method: 'POST', body: form });
    mediaId = data.data?.id || data.media_id_string || data.id;
  } else {
    const { data: init } = await xFetch(env, token, 'media/upload/initialize', {
      method: 'POST',
      body: JSON.stringify({ media_type: contentType, total_bytes: bytes.byteLength, media_category: category }),
    });
    mediaId = init.data?.id || init.media_id_string || init.id;
    if (!mediaId) throw err('X tidak memberi id unggahan media', 'failed', 502);
    const chunk = 4 * 1024 * 1024;
    for (let i = 0, seg = 0; i < bytes.byteLength; i += chunk, seg++) {
      const form = new FormData();
      form.append('segment_index', String(seg));
      form.append('media', new Blob([bytes.subarray(i, i + chunk)], { type: contentType }), 'media');
      await xFetch(env, token, 'media/upload/' + encodeURIComponent(mediaId) + '/append', { method: 'POST', body: form });
    }
    const { data: fin } = await xFetch(env, token, 'media/upload/' + encodeURIComponent(mediaId) + '/finalize', { method: 'POST' });
    let info = fin.data?.processing_info || fin.processing_info;
    for (let attempt = 0; info && info.state !== 'succeeded' && attempt < 15; attempt++) {
      if (info.state === 'failed') throw err('X gagal memproses media unggahan', 'failed', 502);
      await new Promise((r) => setTimeout(r, Math.min(5000, (info.check_after_secs || 2) * 1000)));
      try {
        const { data: st } = await xFetch(env, token,
          'media/upload?command=STATUS&media_id=' + encodeURIComponent(mediaId));
        info = st.data?.processing_info || st.processing_info;
      } catch { break; }
    }
    if (info && info.state !== 'succeeded' && info.state !== 'in_progress' && info.state !== 'pending') {
      throw err('X belum selesai memproses media unggahan', 'failed', 502);
    }
  }
  if (!mediaId) throw err('X tidak memberi id media', 'failed', 502);
  let altApplied = null;
  const alt = String(item.alt_text || altText || '').trim();
  if (alt) {
    try {
      await xFetch(env, token, 'media/metadata', {
        method: 'POST',
        body: JSON.stringify({ id: String(mediaId), metadata: { alt_text: { text: alt.slice(0, 1000) } } }),
      });
      altApplied = true;
    } catch { altApplied = false; }
  }
  return { id: String(mediaId), kind, alt_text_applied: altApplied };
}
async function xCreatePost(env, token, { text, mediaIds, replyToId }) {
  const body = {};
  if (text) body.text = text;
  if (mediaIds?.length) body.media = { media_ids: mediaIds };
  if (replyToId) body.reply = { in_reply_to_tweet_id: String(replyToId) };
  const { data, headers } = await xFetch(env, token, 'tweets', { method: 'POST', body: JSON.stringify(body) });
  if (!data.data?.id) throw err('X menerima post tanpa id balasan', 'failed', 502);
  return {
    id: String(data.data.id),
    rate_limit: {
      limit: headers.get('x-rate-limit-limit'), remaining: headers.get('x-rate-limit-remaining'),
      reset: headers.get('x-rate-limit-reset'),
    },
  };
}
// Post teks/media/reply; thread_parts menjadi rantai reply ke post sendiri.
// Tiap bagian thread adalah request berbayar sendiri. Kegagalan di tengah
// thread dilaporkan parsial dengan id yang sudah tayang, tidak diklaim sukses
// penuh dan tidak diulang membabi buta (duplikasi berbayar).
export async function xPost(env, destination, post, text, ownerUserId) {
  if (ownerUserId && destination?.user_id && destination.user_id !== ownerUserId) {
    throw err('Destination X ini milik user lain', 'forbidden', 403);
  }
  if (!xConfigured(env)) throw notConfigured();
  const token = await xToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  const options = post.options || {};
  const media = post.media_items?.length ? post.media_items : (post.media_url ? [{ url: post.media_url }] : []);
  if (media.length > 4) throw err('X menerima maksimal 4 media per post', 'invalid', 422);
  const rootText = String(text || '');
  if (rootText.length > 280) throw err('Teks X maksimal 280 karakter untuk akun standar', 'invalid', 422);
  if (!rootText && !media.length) throw err('Post X wajib berisi teks atau media', 'invalid', 422);
  const kinds = media.map((item) => mediaKind(item, ''));
  if (kinds.filter((k) => k !== 'image').length > 1
      || (kinds.some((k) => k !== 'image') && media.length > 1)) {
    throw err('X hanya menerima 1 video/GIF atau sampai 4 foto per post, tidak campuran', 'invalid', 422);
  }
  const uploaded = [];
  for (const item of media) uploaded.push(await xUploadMedia(env, token, item, options.alt_text));
  const estimate = xCostEstimate({ text: rootText, threadParts: post.thread_parts || [], replyToId: options.reply_to_id });
  const root = await xCreatePost(env, token, {
    text: rootText, mediaIds: uploaded.map((u) => u.id), replyToId: options.reply_to_id || null,
  });
  const published = [root.id];
  let parentId = root.id;
  for (const part of post.thread_parts || []) {
    try {
      const partText = String(part.text || '');
      if (partText.length > 280) throw err('Thread part X maksimal 280 karakter', 'invalid', 422);
      const partMedia = [];
      for (const item of part.media_items || []) partMedia.push(await xUploadMedia(env, token, item, null));
      const created = await xCreatePost(env, token, {
        text: partText, mediaIds: partMedia.map((u) => u.id), replyToId: parentId,
      });
      published.push(created.id);
      parentId = created.id;
    } catch (e) {
      throw Object.assign(
        err('Thread X tayang sebagian: ' + published.length + ' post sudah terbit (root ' + root.id + '), lanjutannya gagal: ' + e.message + ' Jangan kirim ulang seluruh thread; lanjutkan manual dari post terakhir.', 'partial_thread', e.status || 502),
        { provider_message_id: root.id, published_ids: published, partial: true });
    }
  }
  return {
    provider_message_id: root.id,
    published_ids: published,
    estimated_cost_usd: estimate.estimated_total_usd,
    cost_note: X_RATES_NOTE,
    rate_limit: root.rate_limit,
  };
}
export async function xReply(env, destination, { text, replyToId }, ownerUserId) {
  return xPost(env, destination, { media_items: [], thread_parts: [], options: { reply_to_id: replyToId } }, text, ownerUserId);
}
// History resmi: timeline pengguna sendiri. Read berbayar per resource;
// penolakan izin/kredit diteruskan, tidak diisi data karangan.
export async function xPosts(env, destination, { limit = 25, paginationToken = null } = {}, ownerUserId) {
  if (!xConfigured(env)) throw notConfigured();
  const userId = destination?.chat_id;
  if (!userId) throw err('Tujuan X belum sinkron (id pengguna kosong)', 'needs_reauth', 401);
  const token = await xToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  const q = new URLSearchParams({
    max_results: String(Math.max(5, Math.min(limit, 100))),
    'tweet.fields': 'created_at,public_metrics,referenced_tweets,attachments',
    expansions: 'attachments.media_keys',
    'media.fields': 'type,url,preview_image_url,alt_text',
  });
  if (paginationToken) q.set('pagination_token', paginationToken);
  const { data } = await xFetch(env, token, 'users/' + encodeURIComponent(userId) + '/tweets?' + q);
  const mediaByKey = new Map((data.includes?.media || []).map((m) => [m.media_key, m]));
  return {
    platform: 'x',
    data: (data.data || []).map((t) => ({
      id: t.id, text: t.text || null, created_at: t.created_at || null,
      public_metrics: t.public_metrics || null,
      referenced_tweets: t.referenced_tweets || [],
      media: (t.attachments?.media_keys || []).map((k) => mediaByKey.get(k)).filter(Boolean),
      url: destination.username ? 'https://x.com/' + destination.username + '/status/' + t.id : null,
    })),
    next_token: data.meta?.next_token || null,
    read_cost_note: 'Membaca post X berbayar per resource dari kredit app (owned read lebih murah bila app membaca datanya sendiri). ' + X_RATES_NOTE,
  };
}
export async function xMentions(env, destination, { limit = 25 } = {}, ownerUserId) {
  if (!xConfigured(env)) throw notConfigured();
  const userId = destination?.chat_id;
  if (!userId) throw err('Tujuan X belum sinkron (id pengguna kosong)', 'needs_reauth', 401);
  const token = await xToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  const q = new URLSearchParams({
    max_results: String(Math.max(5, Math.min(limit, 100))),
    'tweet.fields': 'created_at,public_metrics,referenced_tweets,author_id,conversation_id',
    expansions: 'author_id',
    'user.fields': 'username,name,profile_image_url',
  });
  const { data } = await xFetch(env, token, 'users/' + encodeURIComponent(userId) + '/mentions?' + q);
  const users = new Map((data.includes?.users || []).map((u) => [u.id, u]));
  return (data.data || []).map((t) => ({
    id: t.id, text: t.text || null, created_at: t.created_at || null,
    author_id: t.author_id || null,
    author_username: users.get(t.author_id)?.username || null,
    author_name: users.get(t.author_id)?.name || null,
    conversation_id: t.conversation_id || null,
    referenced_tweets: t.referenced_tweets || [],
    public_metrics: t.public_metrics || null,
  }));
}
// Insights sejauh resmi: metrik publik profil + post terakhir. Metrik
// non-publik/organik hanya untuk post sendiri dan bergantung izin; bila X
// menolak, bagian itu dinyatakan tidak tersedia, bukan nol karangan.
export async function xInsights(env, destination, { postId = null, limit = 10 } = {}, ownerUserId) {
  if (!xConfigured(env)) throw notConfigured();
  const token = await xToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  if (postId) {
    const q = new URLSearchParams({ 'tweet.fields': 'created_at,public_metrics,non_public_metrics,organic_metrics' });
    try {
      const { data } = await xFetch(env, token, 'tweets/' + encodeURIComponent(postId) + '?' + q);
      return { platform: 'x', post: data.data || null, note: X_RATES_NOTE };
    } catch (e) {
      const q2 = new URLSearchParams({ 'tweet.fields': 'created_at,public_metrics' });
      const { data } = await xFetch(env, token, 'tweets/' + encodeURIComponent(postId) + '?' + q2);
      return {
        platform: 'x', post: data.data || null,
        non_public_metrics: null,
        note: 'Metrik non-publik/organik tidak tersedia untuk post ini (izin/akses X): ' + e.message,
      };
    }
  }
  const me = await xProfile(env, token);
  const history = await xPosts(env, destination, { limit }, ownerUserId);
  const totals = { retweet_count: 0, reply_count: 0, like_count: 0, quote_count: 0, impression_count: 0 };
  let withImpressions = 0;
  for (const p of history.data) {
    const m = p.public_metrics || {};
    for (const k of Object.keys(totals)) totals[k] += Number(m[k]) || 0;
    if (m.impression_count != null) withImpressions++;
  }
  return {
    platform: 'x',
    profile: {
      id: me.id, username: me.username, name: me.name,
      public_metrics: me.public_metrics || null,
    },
    recent_posts: history.data,
    recent_totals: totals,
    recent_posts_count: history.data.length,
    impression_coverage: withImpressions + '/' + history.data.length + ' post terakhir memberi impression_count',
    note: 'Metrik publik resmi X. ' + X_RATES_NOTE,
  };
}
