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
import { validateShopeeAffiliateUrl, validateHttpsUrl, addAffiliateDisclosure, assertNoFalseClaims } from './pinterest-affiliate.js';
import { fetchPublicHttps } from './http-security.js';

export const PINTEREST_SCOPES = 'boards:read,pins:read,pins:write,user_accounts:read';
export const PINTEREST_BOARDS_WRITE_SCOPE = 'boards:write';

// boards:write hanya diminta bila konfigurasi eksplisit mengizinkan
// (PINTEREST_ENABLE_BOARDS_WRITE=1). Override PINTEREST_SCOPES yang
// memuat boards:write tanpa flag itu tetap dibuang, sejalan perilaku
// lama: membuat board bukan kebutuhan bawaan dan scope ekstra bisa
// menggagalkan review/OAuth.
export function pinterestBoardsWriteEnabled(env) {
  return env.PINTEREST_ENABLE_BOARDS_WRITE === '1';
}
export function pinterestScopes(env) {
  const allowed = pinterestBoardsWriteEnabled(env)
    ? PINTEREST_SCOPES + ',' + PINTEREST_BOARDS_WRITE_SCOPE : PINTEREST_SCOPES;
  if (!env.PINTEREST_SCOPES) return allowed;
  return requestedScopes(env.PINTEREST_SCOPES, allowed, ',', 'boards:read,pins:write,user_accounts:read');
}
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

const SHOPEE_HOSTS = new Set(['shopee.co.id','www.shopee.co.id','s.shopee.co.id','shope.ee','www.shopee.com','shopee.com']);
export function isShopeeLink(value) {
  try { return SHOPEE_HOSTS.has(new URL(value).hostname.toLowerCase()); } catch { return false; }
}

// Board tujuan wajib board tersinkron milik destination ini. Opsi
// board_id yang berbeda dari destination ditolak agar Pin tidak
// mendarat di board sembarang yang tidak pernah disinkronkan/diizinkan.
export function assertPinterestBoard(destination, requestedBoardId) {
  const boardId = requestedBoardId || destination?.chat_id;
  if (!boardId || String(boardId).startsWith('account:')) {
    throw err('Tujuan Pinterest belum punya board. Buat board di Pinterest lalu sinkronkan ulang akunnya.', 'invalid', 400);
  }
  if (destination?.chat_id && !String(destination.chat_id).startsWith('account:')
      && String(boardId) !== String(destination.chat_id)) {
    throw err('board_id tidak sama dengan board destination Pinterest yang tersinkron', 'invalid_board', 400);
  }
  return String(boardId);
}

export async function pinterestPublishingLimit(env, destination, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId);
  let granted = null;
  if (destination?.connection_id || ownerUserId || destination?.user_id) {
    const row = destination?.connection_id
      ? await env.DB.prepare("SELECT scope FROM connections WHERE id=? AND platform='pinterest'").bind(destination.connection_id).first().catch(() => null)
      : await env.DB.prepare("SELECT scope FROM connections WHERE platform='pinterest' AND user_id=? ORDER BY created_at DESC LIMIT 1").bind(ownerUserId || destination.user_id).first().catch(() => null);
    granted = row ? grantList(row.scope) : null;
  }
  const sandbox = /sandbox/i.test(env.PINTEREST_API_BASE || '');
  return {
    platform: 'pinterest',
    account_id: destination?.id || null,
    board_id: destination?.chat_id && !String(destination.chat_id).startsWith('account:') ? String(destination.chat_id) : null,
    configured: pinterestConfigured(env),
    api_base: apiBase(env),
    access_tier: sandbox ? 'trial_sandbox' : 'unknown',
    access_note: sandbox
      ? 'Host sandbox Trial: Pin/board hanya terlihat pemilik sampai Standard disetujui.'
      : 'Tier akses (Trial/Standard) ditentukan Pinterest di sisi app dan tidak bisa dibaca dari token ini; tidak dikarang.',
    requested_scopes: grantList(pinterestScopes(env)),
    granted_scopes: granted,
    boards_write: {
      config_enabled: pinterestBoardsWriteEnabled(env),
      requested: grantList(pinterestScopes(env)).includes(PINTEREST_BOARDS_WRITE_SCOPE),
      granted: granted?.length ? granted.includes(PINTEREST_BOARDS_WRITE_SCOPE) : null,
      note: pinterestBoardsWriteEnabled(env)
        ? 'boards:write diizinkan konfigurasi; membuat board tetap butuh grant itu pada koneksi (hubungkan ulang bila belum).'
        : 'boards:write tidak diminta. Aktifkan PINTEREST_ENABLE_BOARDS_WRITE=1 lalu hubungkan ulang untuk membuat board lewat API.',
    },
    title_limit: 100, description_limit: 800, alt_text_limit: 500,
    content_types: ['image', 'video'],
    quota: null,
    quota_note: 'Sisa kuota Pin/board tidak dibuka API Pinterest untuk app ini; batas volume akun berlaku di sisi Pinterest.',
  };
}

// Buat board resmi POST /v5/boards. Hanya bila konfigurasi mengizinkan
// boards:write DAN grant koneksi memuatnya (bila grant tercatat).
// Tanpa itu berhenti jujur sebelum memanggil API.
export async function pinterestCreateBoard(env, destination, input = {}, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId);
  const name = String(input.name || '').trim();
  if (!name) throw err('name board Pinterest wajib diisi', 'invalid', 400);
  if (name.length > 180) throw err('name board Pinterest maksimal 180 karakter', 'invalid', 400);
  const privacy = String(input.privacy || 'PUBLIC').toUpperCase();
  if (!['PUBLIC', 'PROTECTED', 'SECRET'].includes(privacy)) {
    throw err('privacy board Pinterest harus PUBLIC, PROTECTED, atau SECRET', 'invalid', 400);
  }
  const description = input.description ? String(input.description).trim().slice(0, 500) : null;
  if (!pinterestBoardsWriteEnabled(env)) {
    throw err('Membuat board Pinterest belum diaktifkan: boards:write tidak diminta konfigurasi ini (PINTEREST_ENABLE_BOARDS_WRITE=1 lalu hubungkan ulang)', 'boards_write_not_enabled', 403);
  }
  const row = await pinterestConnection(env, destination?.connection_id, ownerUserId || destination?.user_id || null);
  const granted = grantList(row.scope);
  if (granted.length && !granted.includes(PINTEREST_BOARDS_WRITE_SCOPE)) {
    throw err('Koneksi Pinterest ini belum memberi boards:write. Hubungkan ulang setelah scope itu diaktifkan.', 'needs_reauth', 403);
  }
  const token = await pinterestToken(env, destination?.connection_id, ownerUserId || destination?.user_id || null);
  const body = { name, privacy, ...(description ? { description } : {}) };
  const data = await pinterestFetch(env, token, 'boards', { method: 'POST', body: JSON.stringify(body) });
  if (!data.id) throw err('Pinterest menerima board tanpa id balasan', 'failed', 502);
  return normalizePinterestBoard(data);
}

export function normalizePinterestBoard(board) {
  return {
    id: board?.id ? String(board.id) : null,
    name: board?.name || null,
    description: board?.description || null,
    privacy: board?.privacy || null,
    pin_count: board?.pin_count ?? null,
    follower_count: board?.follower_count ?? null,
    cover_image_url: board?.media?.image_cover_url || null,
    created_at: board?.created_at || null,
  };
}

async function uploadPinterestVideo(env, token, mediaUrl) {
  const media = await fetchPublicHttps(mediaUrl, { timeoutMs: 60000 });
  if (!media.ok) throw err('Video media_url tidak bisa diambil: HTTP ' + media.status, 'invalid', 400);
  const maxBytes = 200 * 1024 * 1024;
  const declared = Number(media.headers.get('content-length')) || 0;
  if (declared > maxBytes) throw err('Video media_url melebihi 200 MB', 'invalid', 400);
  const ctype = (media.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (ctype && !ctype.startsWith('video/') && ctype !== 'application/octet-stream') {
    throw err('media_url bukan video', 'invalid', 400);
  }
  const chunks = []; let total = 0;
  if (media.body?.getReader) {
    const reader = media.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel().catch(() => {}); throw err('Video media_url melebihi 200 MB', 'invalid', 400); }
      chunks.push(value); }
  } else { const buf = new Uint8Array(await media.arrayBuffer()); total = buf.byteLength; chunks.push(buf); }
  if (!total) throw err('Video media_url kosong', 'invalid', 400);
  const bytes = new Uint8Array(total); let off = 0;
  for (const c of chunks) { bytes.set(c, off); off += c.byteLength; }

  const registered = await pinterestFetch(env, token, 'media', {
    method: 'POST', body: JSON.stringify({ media_type: 'video' }),
  });
  const mediaId = registered.media_id;
  if (!mediaId || !registered.upload_url) throw err('Pinterest tidak memberi media_id/upload_url video', 'failed', 502);
  const form = new FormData();
  for (const [key, value] of Object.entries(registered.upload_parameters || {})) form.append(key, String(value));
  const ext = /\.mov(?:\?|$)/i.test(mediaUrl) ? 'mov' : 'mp4';
  form.append('file', new Blob([bytes], { type: ctype && ctype.startsWith('video/') ? ctype : 'video/mp4' }), 'pin-video.' + ext);
  const upload = await fetch(registered.upload_url, { method: 'POST', body: form });
  if (!upload.ok) throw err('Unggah video ke Pinterest gagal HTTP ' + upload.status, 'failed', upload.status);
  for (let i = 0; i < 15; i++) {
    const status = await pinterestFetch(env, token, 'media/' + encodeURIComponent(mediaId));
    if (status.status === 'succeeded') return String(mediaId);
    if (status.status === 'failed') throw err('Pemrosesan video Pinterest gagal', 'failed', 502);
    if (i < 14) await new Promise((r) => setTimeout(r, 2000));
  }
  throw err('Video Pinterest masih diproses dan belum succeeded; coba lagi nanti', 'failed', 502);
}

function isVideoPin(item, options) {
  return options?.media_type === 'video' || item?.type === 'video'
    || /\.(mp4|mov|m4v)(?:\?|$)/i.test(item?.url || '');
}

// Posting Pin gambar/video ke board tujuan. Pin Pinterest wajib gambar (atau video);
// teks saja tidak bisa, jadi media_url publik wajib ada. ownerUserId
// opsional; tanpa itu token dibatasi pemilik destination agar destination
// tanpa connection_id tidak memakai token koneksi terakhir milik user lain.
export async function pinterestPost(env, destination, post, text, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId);
  const options = post.options || {};
  const boardId = assertPinterestBoard(destination, options.board_id);
  const media = post.media_items?.length ? post.media_items : (post.media_url ? [{ url: post.media_url }] : []);
  if (!media.length) throw err('Pinterest butuh media_url gambar/video publik; Pin teks saja tidak didukung Pinterest', 'invalid', 400);
  if (media.length > 1) throw err('Pin Pinterest memakai satu media; multi-media belum didukung jalur ini', 'invalid', 400);
  const item = media[0];
  validateHttpsUrl(item.url, 'media_url');
  const altText = String(item.alt_text || options.alt_text || post.alt_text || '').trim();
  if (altText.length > 500) throw err('alt_text maksimal 500 karakter', 'invalid', 400);
  const titleRaw = String(options.title || post.title || String(text || '').split('\n').filter(Boolean)[0] || 'Pin BeresKonten').trim();
  if (titleRaw.length > 100) throw err('title maksimal 100 karakter untuk Pin Pinterest', 'invalid', 400);
  const linkRaw = options.link_url || post.link_url || post.link || null;
  let link = null; let shopee = false;
  if (linkRaw) {
    // Link non-Shopee sah untuk Pin umum. Aturan affiliate (validasi
    // Shopee, disclosure, klaim) hanya berlaku bila link memang Shopee.
    link = validateHttpsUrl(linkRaw, 'link_url').toString();
    shopee = isShopeeLink(link);
    if (shopee) link = validateShopeeAffiliateUrl(link);
  }
  const descriptionRaw = String(options.description || text || '');
  if (!shopee && descriptionRaw.length > 800) throw err('Deskripsi Pin Pinterest maksimal 800 karakter', 'invalid', 400);
  if (shopee) assertNoFalseClaims(titleRaw, descriptionRaw, altText);
  const token = await pinterestToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  const body = {
    board_id: boardId,
    title: titleRaw,
    description: shopee ? addAffiliateDisclosure(descriptionRaw) : descriptionRaw,
  };
  if (link) body.link = link;
  if (altText) body.alt_text = altText;
  if (isVideoPin(item, options)) {
    const mediaId = await uploadPinterestVideo(env, token, item.url);
    const cover = options.cover_image_url || post.cover_image_url || null;
    body.media_source = { source_type: 'video_id', media_id: mediaId,
      ...(cover ? { cover_image_url: validateHttpsUrl(cover, 'cover_image_url').toString() }
        : { cover_image_key_frame_time: 0 }) };
  } else {
    body.media_source = { source_type: 'image_url', url: item.url };
  }
  const data = await pinterestFetch(env, token, 'pins', { method: 'POST', body: JSON.stringify(body) });
  if (!data.id) throw err('Pinterest menerima Pin tanpa id balasan', 'failed', 502);
  return { provider_message_id: String(data.id) };
}
// Daftar Pin pada board tujuan (atau semua Pin akun bila tujuan akun).
export function normalizePinterestPin(pin, boardId = null) {
  const images = pin?.media?.images || {};
  return {
    id: pin?.id ? String(pin.id) : null,
    board_id: pin?.board_id ? String(pin.board_id) : boardId,
    title: pin?.title || null,
    description: pin?.description || null,
    alt_text: pin?.alt_text || null,
    link: pin?.link || null,
    created_at: pin?.created_at || null,
    media_type: pin?.media?.media_type || pin?.creative_type || null,
    media_url: images['600x']?.url || images.originals?.url || null,
    share_url: pin?.id ? 'https://www.pinterest.com/pin/' + pin.id + '/' : null,
  };
}
export async function pinterestPins(env, destination, limit = 25, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId);
  const token = await pinterestToken(env, destination?.connection_id, ownerUserId || destination?.user_id || null);
  const boardId = destination?.chat_id;
  const q = new URLSearchParams({ page_size: String(Math.min(Math.max(Number(limit) || 25, 1), 100)) });
  const path = boardId && !String(boardId).startsWith('account:')
    ? 'boards/' + encodeURIComponent(boardId) + '/pins?' + q
    : 'pins?' + q;
  const data = await pinterestFetch(env, token, path);
  return (data.items || []).map((pin) => normalizePinterestPin(pin, boardId && !String(boardId).startsWith('account:') ? String(boardId) : null));
}
export async function pinterestPinById(env, destination, pinId, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId);
  if (!pinId) throw err('pin_id Pinterest wajib diisi', 'invalid', 400);
  const token = await pinterestToken(env, destination?.connection_id, ownerUserId || destination?.user_id || null);
  const data = await pinterestFetch(env, token, 'pins/' + encodeURIComponent(pinId));
  const pin = normalizePinterestPin(data);
  const boardId = destination?.chat_id;
  if (boardId && !String(boardId).startsWith('account:') && pin.board_id && pin.board_id !== String(boardId)) {
    throw err('Pin ini bukan milik board destination tersebut', 'forbidden', 403);
  }
  return pin;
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


// Audiens Pinterest: profil resmi (follower/monthly views) + analytics
// akun bisnis. Demografi audiens organik tidak dibuka API ini.
export async function pinterestAudience(env, destination, opts = {}) {
  assertDestinationOwner(destination, opts.ownerUserId);
  const token = await pinterestToken(env, destination?.connection_id, opts.ownerUserId || destination?.user_id || null);
  const profile = await pinterestProfile(env, token);
  let analytics = null; let analyticsError = null;
  try {
    analytics = await pinterestInsights(env, destination, { ...opts, ownerUserId: opts.ownerUserId });
  } catch (e) { analyticsError = e.message; }
  return {
    platform: 'pinterest', account_id: destination?.id || null,
    available: true, demographics_available: false,
    username: profile.username || null,
    account_type: profile.account_type || null,
    follower_count: profile.follower_count ?? null,
    following_count: profile.following_count ?? null,
    monthly_views: profile.monthly_views ?? null,
    analytics: analytics?.analytics ?? null,
    start_date: analytics?.start_date || null, end_date: analytics?.end_date || null,
    ...(analyticsError ? { analytics_error: analyticsError } : {}),
    note: 'Follower/monthly views dan analytics dari API resmi; demografi audiens organik tidak dibuka, jadi tidak dikarang.',
  };
}
