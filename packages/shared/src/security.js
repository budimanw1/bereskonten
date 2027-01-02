// Keamanan backend BeresKonten: rate limit berbasis D1, token CSRF terikat
// sesi, dan enkripsi token OAuth (AES-GCM). Modul murni tanpa import dan
// tanpa UI: pemanggil (index.js / handler lain) yang memasangnya ke route.
//
// Secret env yang dipakai modul ini:
//   TOKEN_ENCRYPTION_KEY  base64 dari 32 byte acak. Wajib: tanpa kunci
//                         valid encryptToken menolak menyimpan (fail
//                         closed), tidak pernah menulis plaintext baru.
//   CSRF_SECRET           opsional tapi dianjurkan: string acak panjang.
//                         Tanpa ini token CSRF di-HMAC dengan token sesi
//                         itu sendiri (tetap tidak bisa dipalsukan tanpa
//                         cookie sesi httpOnly), dengan ini ada lapisan
//                         secret server tambahan.
//
// Semua fungsi kripto async (WebCrypto, tersedia di Workers dan Node >= 20).

const RATE_LIMIT_TABLE = 'rate_limits';
const CSRF_FIELD = '_csrf';
const CSRF_HEADER = 'x-csrf-token';
const SESSION_COOKIE = 'bk_session';
const ENC_PREFIX = 'enc:v1:';
const ENC_AAD = 'bereskonten:oauth-token:v1';

// ---------------------------------------------------------------- util murni

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function base64UrlEncode(bytes) {
  let bin = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i += 0x8000) {
    bin += String.fromCharCode(...arr.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlDecode(text) {
  const b64 = String(text).replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Terima base64 standar maupun base64url (untuk TOKEN_ENCRYPTION_KEY).
function base64DecodeLoose(text) {
  return base64UrlDecode(String(text).trim().replace(/\s+/g, ''));
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(String(text)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacSha256(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    'raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(String(message)));
  return new Uint8Array(sig);
}

// Bandingkan dua string tanpa bocor lewat waktu (panjang tetap terlihat,
// itu tidak masalah untuk token berpanjang tetap).
export function timingSafeEqual(a, b) {
  const sa = String(a ?? '');
  const sb = String(b ?? '');
  let diff = sa.length ^ sb.length;
  const len = Math.max(sa.length, sb.length);
  for (let i = 0; i < len; i++) {
    diff |= (sa.charCodeAt(i % (sa.length || 1)) || 0) ^ (sb.charCodeAt(i % (sb.length || 1)) || 0);
  }
  return diff === 0 && sa.length === sb.length;
}

const codedError = (message, code, status = 503) => Object.assign(new Error(message), { code, status });

// ------------------------------------------------------------- rate limit D1
//
// Jendela tetap per menit (fixed window): hitungan per kunci per menit
// kalender epoch. Kunci yang disimpan adalah hash SHA-256 dari
// identitas+route, jadi IP mentah tidak pernah masuk database. Identitas =
// api-key-id bila ada (route API), selain itu IP klien (route publik/auth).

export async function ensureRateLimitSchema(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS ${RATE_LIMIT_TABLE} (
    key TEXT NOT NULL,
    window_start INTEGER NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (key, window_start))`).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON ${RATE_LIMIT_TABLE}(window_start)`).run();
}

// IP klien di belakang Cloudflare; fallback header proxy lain untuk lokal.
export function clientIp(request) {
  if (!request?.headers) return null;
  return request.headers.get('cf-connecting-ip')
    || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim()
    || request.headers.get('x-real-ip')
    || null;
}

// Route ternormalisasi "METHOD /path" bila pemanggil tidak memberi pola
// route sendiri (pola seperti "POST /api/auth/login" lebih baik daripada
// path mentah yang bisa mengandung id).
export function normalizeRoute(request, route) {
  if (route) return String(route);
  if (!request) return 'unknown';
  try {
    return `${String(request.method || 'GET').toUpperCase()} ${new URL(request.url).pathname}`;
  } catch {
    return String(request.method || 'GET').toUpperCase();
  }
}

export async function rateLimitKey({ ip, route, apiKeyId } = {}) {
  const identity = apiKeyId ? `key:${apiKeyId}` : `ip:${ip || 'unknown'}`;
  return sha256Hex(`rl:v1:${identity}|${route || 'unknown'}`);
}

export function rateLimitWindowStart(nowMs = Date.now(), windowSeconds = 60) {
  const sec = Math.floor(nowMs / 1000);
  return Math.floor(sec / windowSeconds) * windowSeconds;
}

// Hitung satu request dan putuskan boleh lewat atau tidak.
//   checkRateLimit(env, request, { limit, windowSeconds, route, apiKeyId, ip, failClosed, now })
// Mengembalikan { allowed, limit, count, remaining, retryAfter, resetAt,
// windowStart, key } — retryAfter/resetAt dalam detik epoch relatif.
// Bila D1 error: fail-open (allowed:true, degraded:true) agar layanan tidak
// mati total, kecuali opts.failClosed untuk route sensitif (login dsb).
export async function checkRateLimit(env, request, opts = {}) {
  const limit = Math.max(1, Math.floor(opts.limit ?? 60));
  const windowSeconds = Math.max(1, Math.floor(opts.windowSeconds ?? 60));
  const nowMs = opts.now ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const windowStart = rateLimitWindowStart(nowMs, windowSeconds);
  const resetAt = windowStart + windowSeconds;
  const route = normalizeRoute(request, opts.route);
  const ip = opts.ip ?? clientIp(request);
  const key = await rateLimitKey({ ip, route, apiKeyId: opts.apiKeyId });
  const base = { limit, windowStart, resetAt, key, route };
  try {
    await ensureRateLimitSchema(env);
    const row = await env.DB.prepare(
      `INSERT INTO ${RATE_LIMIT_TABLE} (key, window_start, count, updated_at)
       VALUES (?, ?, 1, ?)
       ON CONFLICT(key, window_start)
       DO UPDATE SET count = count + 1, updated_at = excluded.updated_at
       RETURNING count`).bind(key, windowStart, nowSec).first();
    let count = Number(row?.count);
    if (!Number.isFinite(count)) {
      const fallback = await env.DB.prepare(
        `SELECT count FROM ${RATE_LIMIT_TABLE} WHERE key = ? AND window_start = ?`)
        .bind(key, windowStart).first();
      count = Number(fallback?.count ?? 1);
    }
    const allowed = count <= limit;
    return {
      ...base,
      allowed,
      count,
      remaining: Math.max(0, limit - count),
      retryAfter: allowed ? 0 : Math.max(1, resetAt - nowSec),
      degraded: false,
    };
  } catch (error) {
    if (opts.failClosed) {
      return {
        ...base, allowed: false, count: limit + 1, remaining: 0,
        retryAfter: Math.max(1, resetAt - nowSec), degraded: true,
        error: String(error?.message || error),
      };
    }
    return {
      ...base, allowed: true, count: 0, remaining: limit, retryAfter: 0,
      degraded: true, error: String(error?.message || error),
    };
  }
}

export function rateLimitHeaders(result) {
  const headers = {
    'x-ratelimit-limit': String(result.limit),
    'x-ratelimit-remaining': String(result.remaining),
    'x-ratelimit-reset': String(result.resetAt),
  };
  if (!result.allowed) headers['retry-after'] = String(Math.max(1, result.retryAfter || 1));
  return headers;
}

// Response 429 siap kirim, format JSON sejalan API lain ({ ok:false, ... }).
export function rateLimitResponse(result) {
  return new Response(JSON.stringify({
    ok: false,
    error: 'rate_limited',
    message: 'Terlalu banyak permintaan. Coba lagi sebentar lagi.',
    retry_after: Math.max(1, result.retryAfter || 1),
  }), {
    status: 429,
    headers: { 'content-type': 'application/json', ...rateLimitHeaders(result) },
  });
}

// Pintasan untuk handler: kembalikan Response 429 bila kena limit, atau
// null bila boleh lanjut. Hasil hitungan lengkap ada di checkRateLimit.
export async function enforceRateLimit(env, request, opts = {}) {
  const result = await checkRateLimit(env, request, opts);
  return result.allowed ? null : rateLimitResponse(result);
}

// Bersihkan jendela lama (panggil sesekali, mis. dari cron yang sudah ada).
export async function pruneRateLimits(env, { olderThanSeconds = 3600, now } = {}) {
  await ensureRateLimitSchema(env);
  const cutoff = Math.floor((now ?? Date.now()) / 1000) - olderThanSeconds;
  const res = await env.DB.prepare(
    `DELETE FROM ${RATE_LIMIT_TABLE} WHERE window_start < ?`).bind(cutoff).run();
  return { deleted: Number(res?.meta?.changes ?? 0), cutoff };
}

// ---------------------------------------------------------------------- CSRF
//
// Token = base64url(HMAC-SHA256(kunci, "csrf:v1:" + tokenSesi)). Terikat
// sesi: token dari sesi lain tidak akan cocok, dan tanpa cookie sesi
// httpOnly token tidak bisa dibuat. Kunci = CSRF_SECRET bila ada, selain
// itu token sesi itu sendiri. Rotasi CSRF_SECRET = semua form lama harus
// dimuat ulang (token lama gagal verifikasi), sesi login tidak terpengaruh.

export function sessionTokenFromRequest(request, cookieName = SESSION_COOKIE) {
  const cookie = request?.headers?.get('cookie') || '';
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${cookieName}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export async function createCsrfToken(env, sessionToken) {
  if (!sessionToken) return null;
  const keyMaterial = env?.CSRF_SECRET
    ? encoder.encode(String(env.CSRF_SECRET))
    : encoder.encode(`csrf-session-key:${sessionToken}`);
  const sig = await hmacSha256(keyMaterial, `csrf:v1:${sessionToken}`);
  return base64UrlEncode(sig);
}

export async function verifyCsrfToken(env, sessionToken, token) {
  if (!sessionToken || !token) return false;
  const expected = await createCsrfToken(env, sessionToken);
  return timingSafeEqual(expected, String(token).trim());
}

// Ambil token dari header x-csrf-token, atau field _csrf pada FormData /
// objek body yang sudah diparsing pemanggil. Tidak membaca body request
// sendiri agar tidak menghabiskan stream yang dibutuhkan handler.
export function extractCsrfToken(request, formDataOrBody) {
  const header = request?.headers?.get(CSRF_HEADER);
  if (header) return header.trim();
  if (formDataOrBody) {
    if (typeof formDataOrBody.get === 'function') {
      const value = formDataOrBody.get(CSRF_FIELD);
      if (value) return String(value).trim();
    } else if (typeof formDataOrBody === 'object' && formDataOrBody[CSRF_FIELD]) {
      return String(formDataOrBody[CSRF_FIELD]).trim();
    }
  }
  return null;
}

// Verifikasi langsung dari request (+ FormData/body bila form dashboard).
// sessionToken boleh dikosongkan: diambil dari cookie bk_session.
export async function verifyCsrf(env, request, { sessionToken, formData, body } = {}) {
  const session = sessionToken ?? sessionTokenFromRequest(request);
  const token = extractCsrfToken(request, formData ?? body);
  return verifyCsrfToken(env, session, token);
}

// Field tersembunyi siap tempel di form dashboard: <input ... name="_csrf">.
export async function csrfHiddenField(env, sessionToken) {
  const token = await createCsrfToken(env, sessionToken);
  if (!token) return '';
  return `<input type="hidden" name="${CSRF_FIELD}" value="${token}">`;
}

export const CSRF = { field: CSRF_FIELD, header: CSRF_HEADER, sessionCookie: SESSION_COOKIE };

// ------------------------------------------------------- enkripsi token OAuth
//
// Format simpan: enc:v1:<iv base64url>.<ciphertext+tag base64url>
// AES-256-GCM, IV acak 12 byte per token, AAD tetap (boleh diganti lewat
// opts.context, tapi nilai yang sama wajib dipakai saat membaca).
//
// Fail closed: tanpa TOKEN_ENCRYPTION_KEY valid, encryptToken MENOLAK
// (503 token_encryption_key_missing) — token/secret baru tidak pernah
// ditulis plaintext, termasuk bila kunci terhapus/salah konfigurasi saat
// deploy. Secret format salah = error keras token_encryption_key_invalid.
// Plaintext lama hanya dibaca untuk migrasi (decryptTokenDetailed menandai
// legacyPlaintext) dan dienkripsi ulang oleh migrasi cron; data enc:v1:
// tanpa secret = error, tidak pernah mengembalikan ciphertext seolah token.

export function isEncryptedToken(value) {
  return typeof value === 'string' && value.startsWith(ENC_PREFIX);
}

export function hasTokenEncryptionKey(env) {
  return Boolean(env?.TOKEN_ENCRYPTION_KEY);
}

// Kunci diterima sebagai base64/base64url tepat 32 byte, atau hex tepat
// 64 karakter (hasil `openssl rand -hex 32` yang lazim terpasang).
// Keduanya dipetakan ke byte kunci yang sama secara deterministik.
function tokenEncryptionKeyBytes(raw) {
  const text = String(raw || '').trim().replace(/\s+/g, '');
  if (/^[0-9a-fA-F]{64}$/.test(text)) {
    const out = new Uint8Array(32);
    for (let i = 0; i < 32; i++) out[i] = parseInt(text.slice(i * 2, i * 2 + 2), 16);
    return out;
  }
  return base64DecodeLoose(text);
}

// Validasi format tanpa membuka nilai kunci. Dipakai preflight OAuth dan
// /health/ready agar kunci salah format tidak baru ketahuan setelah user
// menyelesaikan otorisasi di platform.
export function tokenEncryptionKeyValid(env) {
  if (!env?.TOKEN_ENCRYPTION_KEY) return false;
  try { return tokenEncryptionKeyBytes(env.TOKEN_ENCRYPTION_KEY).length === 32; }
  catch { return false; }
}

// Buat nilai secret baru (base64 32 byte) untuk diisi ke wrangler secret.
// Fungsi ini tidak menyimpan apa pun.
export function generateTokenEncryptionKey() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
}

async function tokenEncryptionKey(env) {
  const raw = env?.TOKEN_ENCRYPTION_KEY;
  if (!raw) return null;
  let bytes;
  try {
    bytes = tokenEncryptionKeyBytes(raw);
  } catch {
    throw codedError('TOKEN_ENCRYPTION_KEY bukan base64/hex yang valid.', 'token_encryption_key_invalid');
  }
  if (bytes.length !== 32) {
    throw codedError(
      `TOKEN_ENCRYPTION_KEY harus base64 dari 32 byte atau hex 64 karakter (diterima ${bytes.length} byte).`,
      'token_encryption_key_invalid');
  }
  return crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

// Simpan: { value, encrypted, plaintext }. value yang ditulis ke kolom
// access_token/refresh_token; flag memberi tahu pemanggil apakah benar
// terenkripsi atau masih plaintext karena secret belum dipasang.
export async function encryptToken(env, plaintext, opts = {}) {
  if (plaintext == null || plaintext === '') {
    return { value: plaintext ?? null, encrypted: false, plaintext: true, empty: true };
  }
  if (isEncryptedToken(plaintext)) {
    return { value: plaintext, encrypted: true, plaintext: false, alreadyEncrypted: true };
  }
  const key = await tokenEncryptionKey(env);
  if (!key) {
    throw codedError(
      'TOKEN_ENCRYPTION_KEY belum dipasang; token tidak disimpan demi keamanan.',
      'token_encryption_key_missing');
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(opts.context || ENC_AAD) },
    key, encoder.encode(String(plaintext)));
  return {
    value: `${ENC_PREFIX}${base64UrlEncode(iv)}.${base64UrlEncode(new Uint8Array(cipher))}`,
    encrypted: true,
    plaintext: false,
  };
}

// Varian string-saja untuk pemanggil yang tidak butuh flag.
export async function encryptTokenValue(env, plaintext, opts = {}) {
  return (await encryptToken(env, plaintext, opts)).value;
}

// Baca: { value, encrypted, legacyPlaintext }. legacyPlaintext:true berarti
// baris lama belum terenkripsi — pemanggil boleh menulis ulang hasil
// encryptToken(value) untuk migrasi bertahap.
export async function decryptTokenDetailed(env, stored, opts = {}) {
  if (stored == null || stored === '') {
    return { value: stored ?? null, encrypted: false, legacyPlaintext: false, empty: true };
  }
  if (!isEncryptedToken(stored)) {
    return { value: String(stored), encrypted: false, legacyPlaintext: true };
  }
  const key = await tokenEncryptionKey(env);
  if (!key) {
    throw codedError(
      'Token tersimpan terenkripsi tetapi TOKEN_ENCRYPTION_KEY belum dipasang.',
      'token_encryption_key_missing');
  }
  const [ivPart, cipherPart] = stored.slice(ENC_PREFIX.length).split('.');
  if (!ivPart || !cipherPart) {
    throw codedError('Format token terenkripsi tidak dikenal.', 'token_decrypt_failed');
  }
  try {
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: base64UrlDecode(ivPart),
        additionalData: encoder.encode(opts.context || ENC_AAD),
      },
      key, base64UrlDecode(cipherPart));
    return { value: decoder.decode(plain), encrypted: true, legacyPlaintext: false };
  } catch {
    throw codedError(
      'Token gagal didekripsi (secret salah atau data rusak).', 'token_decrypt_failed');
  }
}

export async function decryptToken(env, stored, opts = {}) {
  return (await decryptTokenDetailed(env, stored, opts)).value;
}

// True bila baris ini sebaiknya ditulis ulang terenkripsi (plaintext lama
// dan secret sudah tersedia).
export function needsTokenReencryption(env, stored) {
  return Boolean(stored) && !isEncryptedToken(stored) && hasTokenEncryptionKey(env);
}
