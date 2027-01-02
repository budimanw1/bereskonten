// TikTok Business Accounts API v1.3, terpisah dari Content Posting.
// Token Business tidak pernah dicampur ke connections Content Posting.
import { tenantConflict } from './tenant-access.js';
import { decryptToken, encryptTokenValue, tokenEncryptionKeyValid } from '../../../packages/shared/src/security.js';
import { ensureEngagementSchema, upsertComments } from './engagement.js';
import { processComment } from './automations.js';

const BASE = 'https://business-api.tiktok.com/open_api/v1.3';
export const TIKTOK_BUSINESS_SCOPES = [
  'user.info.basic', 'user.info.profile', 'user.info.stats', 'user.insights',
  'video.list', 'video.insights', 'comment.list', 'comment.list.manage',
].join(',');

const fail = (status, code, message) => Object.assign(new Error(message), { status, code });
const nowIso = () => new Date().toISOString();
const clean = (v, max = 200) => typeof v === 'string' ? v.trim().slice(0, max) : '';

export function tiktokBusinessConfig(env = {}) {
  const appId = clean(env.TIKTOK_BUSINESS_APP_ID || env.TIKTOK_BUSINESS_CLIENT_ID, 128);
  const appSecret = typeof (env.TIKTOK_BUSINESS_APP_SECRET || env.TIKTOK_BUSINESS_CLIENT_SECRET) === 'string'
    ? (env.TIKTOK_BUSINESS_APP_SECRET || env.TIKTOK_BUSINESS_CLIENT_SECRET) : '';
  return { appId, appSecret, configured: Boolean(appId && appSecret) };
}
export function tiktokBusinessStatus(env = {}, row = null) {
  const { configured } = tiktokBusinessConfig(env);
  return {
    configured,
    status: !configured ? 'not_configured' : row ? 'connected' : 'not_connected',
    status_label: !configured ? 'TikTok Business belum dikonfigurasi'
      : row ? 'TikTok Business tersambung' : 'TikTok Business belum tersambung',
    token_storage_ready: tokenEncryptionKeyValid(env),
    business_id: row?.business_id || null,
    scope: row?.scope || null,
    expires_at: row?.expires_at || null,
    connected_at: row?.created_at || null,
    updated_at: row?.updated_at || null,
    connect_path: configured ? '/auth/tiktok-business/start' : null,
    callback_path: '/auth/tiktok-business/callback',
    webhook_path: '/webhooks/tiktok-business',
    note: configured ? null
      : 'Isi TIKTOK_BUSINESS_APP_ID dan TIKTOK_BUSINESS_APP_SECRET di Worker setelah akses Accounts API disetujui. Content Posting tetap berjalan terpisah.',
  };
}
function requireConfig(env) {
  const config = tiktokBusinessConfig(env);
  if (!config.configured) throw fail(503, 'tiktok_business_not_configured',
    'TikTok Business belum dikonfigurasi. Akses Accounts API dan app ID/secret belum dipasang.');
  return config;
}

const schemaReadyDbs = new WeakSet();
export async function ensureTikTokBusinessSchema(env) {
  if (schemaReadyDbs.has(env.DB)) return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS tiktok_business_connections (
    id TEXT PRIMARY KEY, destination_id TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL, workspace_id TEXT, business_id TEXT NOT NULL,
    access_token TEXT NOT NULL, refresh_token TEXT, scope TEXT,
    expires_at TEXT, refresh_expires_at TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`).run();
  await env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_tt_business_identity
    ON tiktok_business_connections(user_id, business_id)`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS tiktok_business_webhook_events (
    id TEXT PRIMARY KEY, event_key TEXT NOT NULL UNIQUE, event TEXT NOT NULL,
    business_id TEXT, destination_id TEXT, received_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'processing', error TEXT, attempts INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT)`).run();
  for (const [column, definition] of [['status', "TEXT NOT NULL DEFAULT 'processing'"], ['error', 'TEXT'],
    ['attempts', 'INTEGER NOT NULL DEFAULT 1'], ['updated_at', 'TEXT']]) {
    try { await env.DB.prepare(`ALTER TABLE tiktok_business_webhook_events ADD COLUMN ${column} ${definition}`).run(); } catch {}
  }
  schemaReadyDbs.add(env.DB);
}

export async function getTikTokBusinessConnection(env, destinationId) {
  await ensureTikTokBusinessSchema(env);
  return env.DB.prepare('SELECT * FROM tiktok_business_connections WHERE destination_id = ?')
    .bind(destinationId).first().catch(() => null);
}

async function businessFetch(env, path, { method = 'GET', token, query, body } = {}) {
  requireConfig(env);
  const url = new URL(BASE + path);
  for (const [key, value] of Object.entries(query || {})) {
    if (value === undefined || value === null || value === '') continue;
    url.searchParams.set(key, Array.isArray(value) ? JSON.stringify(value) : String(value));
  }
  let response;
  try {
    response = await fetch(url, {
      method, redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: {
        ...(token ? { 'Access-Token': token } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw fail(502, 'tiktok_business_unreachable', 'TikTok Business tidak terjangkau; hasil belum pasti.');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result || Number(result.code) !== 0) {
    const code = Number(result?.code);
    if (response.status === 429 || code === 40100) throw fail(429, 'rate_limited', 'TikTok Business membatasi permintaan; coba lagi setelah jeda.');
    if ([401, 403].includes(response.status) || [40001, 40002, 40105, 40106].includes(code)) {
      throw fail(401, 'tiktok_business_needs_reauth', 'Izin TikTok Business belum cukup atau token kedaluwarsa; sambungkan ulang.');
    }
    throw fail(response.status >= 400 && response.status < 600 ? response.status : 502,
      'tiktok_business_failed', clean(result?.message, 300) || 'TikTok Business menolak permintaan.');
  }
  return result.data || {};
}

export async function exchangeTikTokBusinessCode(env, code, redirectUri) {
  const { appId, appSecret } = requireConfig(env);
  const data = await businessFetch(env, '/tt_user/oauth2/token/', { method: 'POST', body: {
    client_id: appId, client_secret: appSecret, grant_type: 'authorization_code',
    auth_code: code, redirect_uri: redirectUri,
  }});
  if (!data.access_token || !data.open_id) throw fail(502, 'tiktok_business_failed', 'TikTok Business tidak mengembalikan identitas akun.');
  return data;
}

export async function saveTikTokBusinessConnection(env, destination, data) {
  await ensureTikTokBusinessSchema(env);
  const stamp = nowIso();
  const expires = Number(data.expires_in) > 0
    ? new Date(Date.now() + Math.min(Number(data.expires_in), 31536000) * 1000).toISOString() : null;
  const refreshExpires = Number(data.refresh_token_expires_in) > 0
    ? new Date(Date.now() + Math.min(Number(data.refresh_token_expires_in), 63072000) * 1000).toISOString() : null;
  const access = await encryptTokenValue(env, data.access_token);
  const refresh = data.refresh_token ? await encryptTokenValue(env, data.refresh_token) : null;
  const existing = await getTikTokBusinessConnection(env, destination.id);
  const id = existing?.id || crypto.randomUUID();
  const saved=await env.DB.prepare(`INSERT INTO tiktok_business_connections
    (id,destination_id,user_id,workspace_id,business_id,access_token,refresh_token,scope,expires_at,refresh_expires_at,created_at,updated_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?
    WHERE NOT EXISTS(SELECT 1 FROM tiktok_business_connections WHERE business_id=? AND destination_id<>?)
      AND EXISTS(SELECT 1 FROM destinations WHERE id=? AND user_id=? AND workspace_id IS ? AND platform='tiktok')
    ON CONFLICT(destination_id) DO UPDATE SET
      user_id=excluded.user_id, workspace_id=excluded.workspace_id,
      business_id=excluded.business_id, access_token=excluded.access_token,
      refresh_token=excluded.refresh_token, scope=excluded.scope,
      expires_at=excluded.expires_at, refresh_expires_at=excluded.refresh_expires_at,
      updated_at=excluded.updated_at`)
    .bind(id, destination.id, destination.user_id, destination.workspace_id || null,
      String(data.open_id), access, refresh, clean(data.scope, 2000) || null,
      expires, refreshExpires, existing?.created_at || stamp, stamp,String(data.open_id),destination.id,
      destination.id,destination.user_id,destination.workspace_id || null).run();
  if (saved.meta?.changes!==1) throw tenantConflict();
  return getTikTokBusinessConnection(env, destination.id);
}

async function refreshTikTokBusinessToken(env, row) {
  const { appId, appSecret } = requireConfig(env);
  if (!row.refresh_token) throw fail(401, 'tiktok_business_needs_reauth', 'Token TikTok Business kedaluwarsa; sambungkan ulang.');
  const refresh = await decryptToken(env, row.refresh_token);
  const data = await businessFetch(env, '/tt_user/oauth2/refresh_token/', { method: 'POST', body: {
    client_id: appId, client_secret: appSecret, grant_type: 'refresh_token', refresh_token: refresh,
  }});
  if (!data.access_token) throw fail(401, 'tiktok_business_needs_reauth', 'Token TikTok Business tidak dapat diperbarui; sambungkan ulang.');
  const stamp = nowIso();
  const expires = Number(data.expires_in) > 0
    ? new Date(Date.now() + Math.min(Number(data.expires_in), 31536000) * 1000).toISOString() : null;
  const updated = await env.DB.prepare(`UPDATE tiktok_business_connections
    SET access_token=?, refresh_token=?, scope=COALESCE(?,scope), expires_at=?, updated_at=?
    WHERE id=? AND access_token IS ?`)
    .bind(await encryptTokenValue(env, data.access_token),
      await encryptTokenValue(env, data.refresh_token || refresh),
      clean(data.scope, 2000) || null, expires, stamp, row.id, row.access_token ?? null).run();
  if ((updated?.meta?.changes ?? 0) === 1) return data.access_token;
  const fresh = await getTikTokBusinessConnection(env, row.destination_id);
  if (fresh?.access_token && Date.parse(fresh.expires_at || '') > Date.now()) {
    return decryptToken(env, fresh.access_token);
  }
  throw fail(409, 'tiktok_business_changed', 'Koneksi TikTok Business berubah; coba lagi.');
}

export async function tiktokBusinessContext(env, destination) {
  requireConfig(env);
  const row = await getTikTokBusinessConnection(env, destination.id);
  if (!row) throw fail(409, 'tiktok_business_not_connected',
    'Akun TikTok ini belum menyambungkan TikTok Business. Content Posting tidak otomatis memberi izin komentar dan insight Business.');
  let token;
  if (row.expires_at && Date.parse(row.expires_at) <= Date.now() + 60000) {
    token = await refreshTikTokBusinessToken(env, row);
  } else {
    token = await decryptToken(env, row.access_token);
  }
  return { row, token, businessId: row.business_id };
}

export const normalizeTikTokBusinessComments = (comments, videoId) => (comments || []).flatMap((c) => {
  const map = (row, parent = null) => ({
    platform_comment_id: String(row.comment_id),
    platform_post_id: String(row.video_id || videoId),
    author_platform_id: row.unique_identifier || row.user_id || null,
    author_name: row.display_name || null,
    author_username: row.username || null,
    text: row.text || null,
    like_count: Number.isFinite(Number(row.likes)) ? Number(row.likes) : null,
    reply_count: Number.isFinite(Number(row.replies)) ? Number(row.replies) : null,
    hidden: row.status ? row.status === 'HIDDEN' : null,
    liked: typeof row.liked === 'boolean' ? row.liked : null,
    has_own_reply: Boolean(row.owner && (parent || row.parent_comment_id)),
    platform_created_at: row.create_time
      ? new Date(Number(row.create_time) * 1000).toISOString() : null,
  });
  return [map(c), ...(c.reply_list || []).map((r) => map(r, c.comment_id))];
});

export async function listTikTokBusinessComments(env, destination, input = {}) {
  const videoId = clean(input.video_id, 128);
  if (!videoId) throw fail(400, 'video_id_required', 'video_id wajib diisi untuk membaca komentar TikTok.');
  const { token, businessId } = await tiktokBusinessContext(env, destination);
  const data = await businessFetch(env, '/business/comment/list/', { token, query: {
    business_id: businessId, video_id: videoId,
    comment_ids: Array.isArray(input.comment_ids) ? input.comment_ids.slice(0, 30).map(String) : undefined,
    include_replies: input.include_replies ? 'true' : undefined,
    status: ['PUBLIC', 'ALL'].includes(input.status) ? input.status : undefined,
    sort_field: ['likes', 'replies', 'create_time'].includes(input.sort_field) ? input.sort_field : undefined,
    sort_order: ['asc', 'desc', 'smart'].includes(input.sort_order) ? input.sort_order : undefined,
    cursor: Number.isFinite(Number(input.cursor)) ? Math.max(0, Number(input.cursor)) : undefined,
    max_count: Math.min(30, Math.max(1, Number(input.limit) || 20)),
  }});
  const normalized = normalizeTikTokBusinessComments(data.comments, videoId);
  const sync = await upsertComments(env, { userId: destination.user_id, destination, rows: normalized });
  return { data: data.comments || [], normalized, sync, cursor: data.cursor ?? null, has_more: Boolean(data.has_more) };
}

export async function mutateTikTokBusinessComment(env, destination, action, input = {}) {
  const { token, businessId } = await tiktokBusinessContext(env, destination);
  const videoId = clean(input.video_id, 128);
  const commentId = clean(input.comment_id, 128);
  const text = clean(input.text, 1000);
  const routes = {
    create: ['/business/comment/create/', { business_id: businessId, video_id: videoId, text }],
    reply: ['/business/comment/reply/create/', { business_id: businessId, video_id: videoId, comment_id: commentId, text }],
    like: ['/business/comment/like/', { business_id: businessId, comment_id: commentId,
      action: input.action === 'UNLIKE' ? 'UNLIKE' : 'LIKE' }],
    hide: ['/business/comment/hide/', { business_id: businessId, video_id: videoId, comment_id: commentId,
      action: input.action === 'UNHIDE' ? 'UNHIDE' : 'HIDE' }],
    delete: ['/business/comment/delete/', { business_id: businessId, comment_id: commentId }],
  };
  if (!routes[action]) throw fail(400, 'invalid_action', 'Aksi komentar TikTok tidak dikenal.');
  if (['create', 'reply', 'hide'].includes(action) && !videoId) throw fail(400, 'video_id_required', 'video_id wajib diisi.');
  if (action !== 'create' && !commentId) throw fail(400, 'comment_id_required', 'comment_id wajib diisi.');
  if (['create', 'reply'].includes(action) && !text) throw fail(400, 'text_required', 'text wajib diisi.');
  const [path, body] = routes[action];
  const data = await businessFetch(env, path, { method: 'POST', token, body });
  if (action === 'reply') {
    await ensureEngagementSchema(env).catch(() => null);
    await env.DB.prepare(`UPDATE engagement_comments SET reply_status='replied', replied_at=COALESCE(replied_at,?), updated_at=?
      WHERE destination_id=? AND platform_comment_id=?`).bind(nowIso(), nowIso(), destination.id, commentId).run().catch(() => null);
  }
  if (['like', 'hide', 'delete'].includes(action)) {
    await ensureEngagementSchema(env).catch(() => null);
    if (action === 'delete') {
      await env.DB.prepare('DELETE FROM engagement_comments WHERE destination_id=? AND platform_comment_id=?')
        .bind(destination.id, commentId).run().catch(() => null);
    } else {
      const column = action === 'like' ? 'liked' : 'hidden';
      const value = action === 'like' ? (body.action === 'LIKE' ? 1 : 0) : (body.action === 'HIDE' ? 1 : 0);
      await env.DB.prepare(`UPDATE engagement_comments SET ${column}=?, updated_at=?
        WHERE destination_id=? AND platform_comment_id=?`)
        .bind(value, nowIso(), destination.id, commentId).run().catch(() => null);
    }
  }
  return { ok: true, action, data };
}

const ACCOUNT_FIELDS = [
  'is_business_account','has_advanced_access','profile_image','username','profile_deep_link',
  'display_name','bio_description','is_verified','following_count','followers_count','total_likes',
  'videos_count','video_views','unique_video_views','profile_views','likes','comments','shares',
  'phone_number_clicks','lead_submissions','app_download_clicks','bio_link_clicks','email_clicks',
  'address_clicks','daily_total_followers','daily_new_followers','daily_lost_followers',
  'audience_activity','engaged_audience','audience_ages','audience_genders',
  'audience_countries','audience_cities',
];
function dateRange(input = {}) {
  const valid = (v) => {
    const text = String(v || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
    const date = new Date(`${text}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : null;
  };
  const start = valid(input.start_date); const end = valid(input.end_date);
  if (start === null || end === null || (start && end && start > end)) {
    throw fail(400, 'invalid_date_range', 'start_date dan end_date wajib tanggal nyata dengan start_date tidak sesudah end_date.');
  }
  return { start_date: start, end_date: end };
}
export async function tiktokBusinessAccountInsights(env, destination, input = {}) {
  const { token, businessId } = await tiktokBusinessContext(env, destination);
  return businessFetch(env, '/business/get/', { token, query: {
    business_id: businessId, fields: ACCOUNT_FIELDS, ...dateRange(input),
  }});
}
export async function tiktokBusinessDemographics(env, destination, input = {}) {
  const data = await tiktokBusinessAccountInsights(env, destination, input);
  return {
    followers_count: data.followers_count ?? null,
    demographics_available: ['audience_ages','audience_genders','audience_countries','audience_cities'].some((key) => Array.isArray(data[key]) && data[key].length > 0),
    audience_ages: data.audience_ages || [],
    audience_genders: data.audience_genders || [],
    audience_countries: data.audience_countries || [],
    audience_cities: data.audience_cities || [],
    audience_activity: (data.metrics || []).map((row) => ({
      date: row.date || row.day || null, audience_activity: row.audience_activity || [],
    })),
    note: 'Demografi berasal dari TikTok Analytics. TikTok dapat mengembalikan daftar kosong bila follower di bawah ambang, Analytics belum aktif, atau data belum tersedia.',
  };
}
const VIDEO_FIELDS = [
  'item_id','create_time','thumbnail_url','share_url','embed_url','caption','video_views','likes',
  'comments','shares','reach','video_duration','full_video_watched_rate','total_time_watched',
  'average_time_watched','impression_sources','audience_countries','favorites','profile_views',
  'website_clicks','phone_number_clicks','lead_submissions','app_download_clicks','email_clicks',
  'address_clicks','video_view_retention','audience_genders','audience_cities','audience_types',
  'new_followers','engagement_likes','media_type','is_ad','is_ai_generated',
];
export async function tiktokBusinessVideoInsights(env, destination, input = {}) {
  const { token, businessId } = await tiktokBusinessContext(env, destination);
  let cursor = Number.isFinite(Number(input.cursor)) ? Math.max(0, Number(input.cursor)) : undefined;
  const wanted = input.video_id ? String(input.video_id) : null;
  for (let page = 0; page < (wanted ? 10 : 1); page++) {
    const data = await businessFetch(env, '/business/video/list/', { token, query: {
      business_id: businessId, fields: VIDEO_FIELDS, cursor,
      max_count: Math.min(20, Math.max(1, Number(input.limit) || 20)),
    }});
    const videos = data.videos || data.list || data.items || [];
    const filtered = wanted ? videos.filter((v) => String(v.item_id) === wanted) : videos;
    if (!wanted || filtered.length || !data.has_more || data.cursor == null) {
      return { data: filtered, cursor: data.cursor ?? null, has_more: Boolean(data.has_more),
        searched_pages: page + 1, truncated: Boolean(wanted && !filtered.length && data.has_more) };
    }
    cursor = data.cursor;
  }
  return { data: [], cursor, has_more: true, searched_pages: 10, truncated: true };
}

export async function subscribeTikTokBusinessWebhook(env, destination, callbackUrl) {
  const { appId, appSecret } = requireConfig(env);
  await tiktokBusinessContext(env, destination);
  const data = await businessFetch(env, '/business/webhook/update/', { method: 'POST', body: {
    app_id: appId, secret: appSecret, callback_url: callbackUrl, event_type: 'COMMENT',
  }});
  return { ok: true, event_type: 'COMMENT', callback_url: callbackUrl, data };
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const timingSafeEqual = (a, b) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
export async function verifyTikTokBusinessWebhook(env, rawBody, header, nowSeconds = Math.floor(Date.now() / 1000)) {
  const { appSecret, configured } = tiktokBusinessConfig(env);
  if (!configured || !header) return false;
  const parts = Object.fromEntries(String(header).split(',').map((part) => {
    const at = part.indexOf('=');
    return at > 0 ? [part.slice(0, at).trim(), part.slice(at + 1).trim()] : ['', ''];
  }));
  const timestamp = Number(parts.t);
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > 300 || !parts.s) return false;
  const expected = await hmacHex(appSecret, `${parts.t}.${rawBody}`);
  return timingSafeEqual(expected, String(parts.s).toLowerCase());
}

export async function processTikTokBusinessWebhook(env, payload) {
  await ensureTikTokBusinessSchema(env);
  const { appId } = requireConfig(env);
  if (String(payload?.client_key || '') !== appId) throw fail(403, 'webhook_app_mismatch', 'Webhook bukan untuk app TikTok Business ini.');
  const event = clean(payload?.event, 100);
  const businessId = clean(payload?.user_openid, 256);
  if (businessId && businessId!==payload.user_openid)
    throw fail(400,'invalid_identity','Identitas webhook tidak valid.');
  let content = {};
  try { content = typeof payload?.content === 'string' ? JSON.parse(payload.content) : (payload?.content || {}); } catch { content = {}; }
  const commentId = clean(content.comment_id || content.commentId || content.id, 128);
  const matches=businessId ? (await env.DB.prepare(
    'SELECT destination_id,user_id,workspace_id FROM tiktok_business_connections WHERE business_id=? LIMIT 2')
    .bind(businessId).all()).results : [];
  if (matches.length>1) throw tenantConflict();
  const eventKey = [event, businessId, commentId, payload?.create_time || '',
    content.action || content.status || content.event_type || ''].join(':');
  const inserted = await env.DB.prepare(`INSERT OR IGNORE INTO tiktok_business_webhook_events
    (id,event_key,event,business_id,received_at,status,attempts,updated_at)
    VALUES (?,?,?,?,?,'processing',1,?)`)
    .bind(crypto.randomUUID(), eventKey, event || 'unknown', businessId || null, nowIso(), nowIso()).run();
  if ((inserted?.meta?.changes ?? 0) !== 1) {
    const retry = await env.DB.prepare(`UPDATE tiktok_business_webhook_events
      SET status='processing', error=NULL, attempts=attempts+1, updated_at=?
      WHERE event_key=? AND status='failed'`).bind(nowIso(), eventKey).run();
    if ((retry?.meta?.changes ?? 0) !== 1) return { ok: true, duplicate: true };
  }
  const finishWebhook = async (status, error = null) => {
    await env.DB.prepare(`UPDATE tiktok_business_webhook_events SET status=?, error=?, updated_at=? WHERE event_key=?`)
      .bind(status, error, nowIso(), eventKey).run().catch(() => null);
  };
  try {
  const [row]=matches;
  if (!row || event !== 'comment.update' || !commentId) { await finishWebhook('ignored'); return { ok: true, matched: Boolean(row) }; }
  const destination = await env.DB.prepare('SELECT * FROM destinations WHERE id=?')
    .bind(row.destination_id).first().catch(() => null);
  if (!destination || destination.platform!=='tiktok' || destination.user_id!==row.user_id ||
      destination.workspace_id!==row.workspace_id) { await finishWebhook('ignored'); return { ok: true, matched: false }; }
  await env.DB.prepare('UPDATE tiktok_business_webhook_events SET destination_id=? WHERE event_key=?')
    .bind(destination.id, eventKey).run().catch(() => null);
  const action = String(content.action || content.event_type || content.status || '').toLowerCase();
  if (action.includes('delete')) {
    await ensureEngagementSchema(env).catch(() => null);
    await env.DB.prepare('DELETE FROM engagement_comments WHERE destination_id=? AND platform_comment_id=?')
      .bind(destination.id, commentId).run().catch(() => null);
    await finishWebhook('completed'); return { ok: true, matched: true, deleted: true };
  }
  if (content.text || content.comment_text) {
    await upsertComments(env, { userId: destination.user_id, destination, rows: [{
      platform_comment_id: commentId,
      platform_post_id: clean(content.video_id || content.item_id, 128) || null,
      author_platform_id: content.unique_identifier || content.user_id || null,
      author_name: content.display_name || null,
      author_username: content.username || null,
      text: content.text || content.comment_text,
      hidden: content.status ? String(content.status).toUpperCase() === 'HIDDEN' : null,
      platform_created_at: content.create_time
        ? new Date(Number(content.create_time) * 1000).toISOString() : null,
    }] });
    const videoId = clean(content.video_id || content.item_id, 128);
    if (videoId) {
      await processComment(env, {
        id: commentId, platform: 'tiktok', destination_id: destination.id,
        workspace_id: destination.workspace_id, post_id: videoId,
        commenter_id: content.unique_identifier || content.user_id || content.username || null,
        commenter_name: content.display_name || content.username || null,
        account_id: businessId, account_username: destination.username || null,
        commenter_username: content.username || null, own_comment: Boolean(content.owner), text: content.text || content.comment_text,
        created_time: content.create_time
          ? new Date(Number(content.create_time) * 1000).toISOString() : null,
      }, async (rule, comment, text) => {
        const result = await mutateTikTokBusinessComment(env, destination, 'reply', {
          video_id: videoId, comment_id: commentId,
          text: rule.public_reply_text,
        });
        return { id: result.data?.comment_id || result.data?.id || `tiktok-reply:${commentId}` };
      });
    }
  } else if (content.status) {
    await ensureEngagementSchema(env).catch(() => null);
    await env.DB.prepare(`UPDATE engagement_comments SET hidden=?, updated_at=?
      WHERE destination_id=? AND platform_comment_id=?`)
      .bind(String(content.status).toUpperCase() === 'HIDDEN' ? 1 : 0,
        nowIso(), destination.id, commentId).run().catch(() => null);
  }
  await finishWebhook('completed');
  return { ok: true, matched: true };
  } catch (err) {
    await finishWebhook('failed', clean(err?.code || err?.message || 'webhook_failed', 300));
    throw err;
  }
}

export async function disconnectTikTokBusiness(env, destination) {
  const row = await getTikTokBusinessConnection(env, destination.id);
  if (!row) return { ok: true, disconnected: false };
  const { appId, appSecret, configured } = tiktokBusinessConfig(env);
  let revoked = false;
  if (configured) {
    const token = await decryptToken(env, row.access_token).catch(() => null);
    if (token) {
      await businessFetch(env, '/tt_user/oauth2/revoke/', { method: 'POST', body: {
        client_id: appId, client_secret: appSecret, access_token: token,
      }}).then(() => { revoked = true; }).catch(() => null);
    }
  }
  await env.DB.prepare('DELETE FROM tiktok_business_connections WHERE id=?').bind(row.id).run();
  return { ok: true, disconnected: true, revoked };
}
