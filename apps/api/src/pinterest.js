import { grantList, requestedScopes } from './platform-permissions.js';
// Backend Pinterest API v5: OAuth 2.0, sync akun + board jadi destination
// (satu destination per board, chat_id = board_id), posting Pin gambar lewat
// antrean jadwal yang sama, daftar Pin, dan analytics akun/Pin.
//
// Tanpa app Pinterest Developer yang terkonfigurasi
// (PINTEREST_CLIENT_ID/PINTEREST_CLIENT_SECRET di secret Worker) semua alur
// berhenti dengan pesan jujur, tidak ada data contoh.
//
// Akses app Pinterest bertingkat: Trial (sandbox api-sandbox.pinterest.com,
// Pin hanya terlihat pemilik) lalu Standard setelah review. Host API bisa
// diganti lewat PINTEREST_API_BASE, mis. https://api-sandbox.pinterest.com/v5
// selama Trial. Token harus berasal dari host yang sama dengan panggilan API.
import { decryptToken, encryptTokenValue } from '../../../packages/shared/src/security.js';
import { validateShopeeAffiliateUrl, addAffiliateDisclosure, assertNoFalseClaims } from './pinterest-affiliate.js';

export const PINTEREST_SCOPES = 'boards:read,pins:read,pins:write,user_accounts:read';

export function pinterestScopes(env) { return requestedScopes(env.PINTEREST_SCOPES,PINTEREST_SCOPES,',','boards:read,pins:write,user_accounts:read'); }
export function pinterestConfigured(env) {
  return Boolean(env.PINTEREST_CLIENT_ID && env.PINTEREST_CLIENT_SECRET);
}
function apiBase(env) {
  return (env.PINTEREST_API_BASE || 'https://api.pinterest.com/v5').replace(/\/$/, '');
}
function err(message, code = 'failed', status = 502) {
  return Object.assign(new Error(message), { code, status });
}
export function pinterestAuthUrl(env, redirect, state) {
  const q = new URLSearchParams({
    client_id: env.PINTEREST_CLIENT_ID,
    redirect_uri: redirect,
    response_type: 'code',
    scope: pinterestScopes(env),
    state,
  });
  return 'https://www.pinterest.com/oauth/?' + q;
}
async function tokenRequest(env, body) {
  const res = await fetch(apiBase(env) + '/oauth/token', {
    method: 'POST',
    headers: {
      authorization: 'Basic ' + btoa(env.PINTEREST_CLIENT_ID + ':' + env.PINTEREST_CLIENT_SECRET),
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.access_token) {
    throw err('Periksa izin aplikasi dan hubungkan ulang Pinterest.', 'needs_reauth',401);
  }
  return data;
}
export function pinterestExchangeCode(env, code, redirect) {
  return tokenRequest(env, { grant_type: 'authorization_code', code, redirect_uri: redirect });
}
async function pinterestFetch(env, token, path, init = {}) {
  const res = await fetch(apiBase(env) + '/' + path, {
    ...init,
    headers: {
      authorization: 'Bearer ' + token,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw err('Pinterest menolak permintaan. Periksa akses board dan izin akun.', res.status === 401 || res.status === 403 ? 'needs_reauth' : 'failed', res.status);
  }
  return data;
}
export async function pinterestProfile(env, token) {
  const data = await pinterestFetch(env, token, 'user_account');
  if (!data.username) throw err('Profil Pinterest tidak memberi username (scope user_accounts:read belum disetujui, atau akun bukan Business?)', 'needs_reauth', 401);
  return data;
}
export async function pinterestBoards(env, token, limit = 100) {
  const boards = [];
  let bookmark = null;
  do {
    const q = new URLSearchParams({ page_size: String(Math.min(limit, 100)) });
    if (bookmark) q.set('bookmark', bookmark);
    const data = await pinterestFetch(env, token, 'boards?' + q);
    boards.push(...(data.items || []));
    bookmark = data.bookmark || null;
  } while (bookmark && boards.length < limit);
  return boards.slice(0, limit);
}
// Sinkronkan akun + board jadi destination (satu per board). Bila akun belum
// punya board, destination akun tetap dibuat agar koneksi terlihat; posting
// akan meminta board dibuat dulu. upsertDestination disuntik dari index.js
// agar kepemilikan/workspace/batas paket sama seperti platform lain.
export async function syncPinterestDestinations(env, upsertDestination, opts = {}) {
  const token = opts.accessToken || await pinterestToken(env, opts.connectionId, opts.ownerUserId);
  const me = await pinterestProfile(env, token);
  const boards = await pinterestBoards(env, token).catch((e) => { throw err('Board Pinterest belum bisa dibaca: ' + e.message, e.code || 'failed', e.status || 502); });
  const profileMeta = {
    account_type: me.account_type || null,
    profile_image_url: me.profile_image || null,
    website_url: me.website_url || null,
    follower_count: me.follower_count ?? null,
    following_count: me.following_count ?? null,
    monthly_views: me.monthly_views ?? null,
  };
  if (!boards.length) {
    const saved = await upsertDestination(env, {
      platform: 'pinterest',
      name: me.business_name || me.username,
      chat_id: 'account:' + me.username,
      username: me.username,
      metadata: { kind: 'account', board_id: null, ...profileMeta },
    }, opts);
    return { destinations: [saved], profile: me, boards, board_note: 'Akun Pinterest ini belum punya board. Buat board dulu di Pinterest, lalu sinkronkan ulang agar bisa posting Pin.' };
  }
  const saved = [];
  for (const board of boards) {
    saved.push(await upsertDestination(env, {
      platform: 'pinterest',
      name: board.name || 'Board Pinterest',
      chat_id: String(board.id),
      username: me.username,
      metadata: {
        kind: 'board', board_id: String(board.id),
        description: board.description || null,
        privacy: board.privacy || null,
        pin_count: board.pin_count ?? null,
        follower_count: board.follower_count ?? null,
        cover_image_url: board.media?.image_cover_url || null,
        ...profileMeta,
      },
    }, opts));
  }
  return { destinations: saved, profile: me, boards, board_note: null };
}
export async function pinterestConnection(env, connectionId, ownerUserId) {
  // Token tidak bocor antar-user: tanpa connection_id eksplisit hanya
  // koneksi milik pemilik API key yang dipakai.
  const row = connectionId
    ? await env.DB.prepare("SELECT * FROM connections WHERE id = ? AND platform = 'pinterest'").bind(connectionId).first().catch(() => null)
    : ownerUserId
      ? await env.DB.prepare("SELECT * FROM connections WHERE platform = 'pinterest' AND user_id = ? ORDER BY created_at DESC LIMIT 1").bind(ownerUserId).first().catch(() => null)
      : null; // tanpa pemilik tidak ada fallback koneksi global
  if (row && ownerUserId && row.user_id !== ownerUserId) throw err('Koneksi Pinterest ini belum terikat akunmu. Hubungkan ulang.', 'needs_reauth', 403);
  if (!row?.access_token && !row?.refresh_token) throw err('Pinterest belum terhubung. Buka /auth/pinterest/start dulu.', 'needs_reauth', 401);
  return {
    ...row,
    access_token: row.access_token ? await decryptToken(env, row.access_token) : null,
    refresh_token: row.refresh_token ? await decryptToken(env, row.refresh_token) : null,
  };
}
export async function pinterestToken(env, connectionId, ownerUserId) {
  const row = await pinterestConnection(env, connectionId, ownerUserId);
  const exp = Number(row.expires_at) || Date.parse(row.expires_at) || 0;
  if (row.access_token && exp > Date.now() + 60000) return row.access_token;
  if (!row.refresh_token) throw err('Token Pinterest kedaluwarsa dan tidak ada refresh token, hubungkan ulang di /auth/pinterest/start', 'needs_reauth', 401);
  if (!pinterestConfigured(env)) throw err('PINTEREST_CLIENT_ID/PINTEREST_CLIENT_SECRET belum dikonfigurasi di Worker', 'needs_reauth', 401);
  const data = await tokenRequest(env, { grant_type: 'refresh_token', refresh_token: row.refresh_token });
  await env.DB.prepare('UPDATE connections SET access_token = ?, refresh_token = ?, scope=coalesce(?,scope), expires_at = ?, updated_at = ? WHERE id = ?')
    .bind(
      await encryptTokenValue(env, data.access_token),
      data.refresh_token ? await encryptTokenValue(env, data.refresh_token) : await encryptTokenValue(env, row.refresh_token),
      grantList(data.scope).join(' ')||row.scope||null, Date.now() + (data.expires_in || 2592000) * 1000,
      new Date().toISOString(), row.id,
    ).run().catch(() => {});
  return data.access_token;
}
// Destination milik user lain ditolak sebelum token/API disentuh, bila
// pemanggil memberi ownerUserId (route API). Jalur delivery terjadwal
// tidak memberi ownerUserId: kepemilikan sudah dicek saat post dibuat,
// dan token dibatasi pemilik destination di bawah.
function assertDestinationOwner(destination, ownerUserId) {
  if (ownerUserId && destination?.user_id && destination.user_id !== ownerUserId) {
    throw err('Destination Pinterest ini milik user lain', 'forbidden', 403);
  }
}
// Posting Pin gambar ke board tujuan. Pin Pinterest wajib gambar (atau video);
// teks saja tidak bisa, jadi media_url publik wajib ada. ownerUserId
// opsional; tanpa itu token dibatasi pemilik destination agar destination
// tanpa connection_id tidak memakai token koneksi terakhir milik user lain.
export async function pinterestPost(env, destination, post, text, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId);
  const boardId = post.options?.board_id || destination?.chat_id;
  if (!boardId || boardId.startsWith('account:')) {
    throw err('Tujuan Pinterest belum punya board. Buat board di Pinterest lalu sinkronkan ulang akunnya.', 'invalid', 400);
  }
  if (!post.media_url) throw err('Pinterest butuh media_url gambar publik; Pin teks saja tidak didukung Pinterest', 'invalid', 400);
  const token = await pinterestToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  const lines = String(text || '').split('\n').filter(Boolean);
  const title = String(post.options?.title || post.title || lines[0] || 'Pin BeresKonten').trim().slice(0, 100);
  const body = {
    board_id: boardId,
    title,
    description: (post.options?.link_url || post.link_url) ? addAffiliateDisclosure(text) : String(text || '').slice(0, 800),
    media_source: { source_type: 'image_url', url: post.media_url },
  };
  const link = post.options?.link_url || post.link_url || post.link;
  if (link) { body.link = validateShopeeAffiliateUrl(link); assertNoFalseClaims(body.title, body.description, post.alt_text); }
  if (post.alt_text) body.alt_text = String(post.alt_text).slice(0, 500);
  const data = await pinterestFetch(env, token, 'pins', { method: 'POST', body: JSON.stringify(body) });
  if (!data.id) throw err('Pinterest menerima Pin tanpa id balasan', 'failed', 502);
  return { provider_message_id: String(data.id) };
}
// Daftar Pin pada board tujuan (atau semua Pin akun bila tujuan akun).
export async function pinterestPins(env, destination, limit = 25, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId);
  const token = await pinterestToken(env, destination?.connection_id, ownerUserId || destination?.user_id || null);
  const boardId = post.options?.board_id || destination?.chat_id;
  const q = new URLSearchParams({ page_size: String(Math.min(limit, 100)) });
  const path = boardId && !boardId.startsWith('account:')
    ? 'boards/' + encodeURIComponent(boardId) + '/pins?' + q
    : 'pins?' + q;
  const data = await pinterestFetch(env, token, path);
  return (data.items || []).map((p) => ({
    id: p.id, board_id: p.board_id || boardId || null, title: p.title || null,
    description: p.description || null, link: p.link || null,
    created_at: p.created_at || null,
    media_url: p.media?.images?.['600x']?.url || p.media?.images?.originals?.url || null,
  }));
}
// Analytics akun (business account) atau satu Pin bila pin_id diisi.
// Rentang bawaan 28 hari, maksimal 90 hari ke belakang menurut Pinterest.
export async function pinterestInsights(env, destination, opts = {}) {
  assertDestinationOwner(destination, opts.ownerUserId);
  const token = await pinterestToken(env, destination?.connection_id, opts.ownerUserId || destination?.user_id || null);
  const end = opts.end_date || new Date().toISOString().slice(0, 10);
  const start = opts.start_date || new Date(Date.now() - 27 * 86400000).toISOString().slice(0, 10);
  const metrics = opts.metric_types || 'IMPRESSION,SAVE,PIN_CLICK,OUTBOUND_CLICK,ENGAGEMENT';
  const q = new URLSearchParams({ start_date: start, end_date: end, metric_types: metrics });
  if (opts.pin_id) {
    const data = await pinterestFetch(env, token, 'pins/' + encodeURIComponent(opts.pin_id) + '/analytics?' + q);
    return { platform: 'pinterest', pin_id: opts.pin_id, start_date: start, end_date: end, analytics: data };
  }
  const data = await pinterestFetch(env, token, 'user_account/analytics?' + q);
  return { platform: 'pinterest', start_date: start, end_date: end, analytics: data };
}
