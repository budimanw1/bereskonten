import { validatePublicHttpsUrl } from './http-security.js';
// Backend media BeresKonten: aset media per user/workspace di D1 (metadata)
// + R2 binding MEDIA (byte file). Tanpa UI; pemanggil (route/API) yang
// mengurus auth dan meneruskan user_id/workspace yang bisa diakses user.
//
// Kejujuran binding: bila env.MEDIA (R2) belum terpasang, upload dan serve
// file upload menjawab 503 media_storage_unavailable — tidak ada fallback
// diam-diam ke tempat lain dan tidak ada baris metadata yatim. Registrasi
// from-url hanya menyimpan metadata (tanpa fetch ke URL asal), jadi tetap
// jalan tanpa R2; byte-nya tidak disalin dan ketersediaannya bergantung
// server asal.

const err = (message, code, status, details) =>
  Object.assign(new Error(message), { code, status, ...(details ? { details } : {}) });
const nowIso = () => new Date().toISOString();
const MiB = 1024 * 1024;
const GiB = 1024 * MiB;

// MIME yang diterima. SVG sengaja ditolak (bisa membawa script/XSS saat
// disajikan inline); format lain di luar daftar ini juga ditolak.
export const MEDIA_MIME_TYPES = {
  'image/jpeg': { ext: 'jpg', kind: 'image' },
  'image/png': { ext: 'png', kind: 'image' },
  'image/webp': { ext: 'webp', kind: 'image' },
  'image/gif': { ext: 'gif', kind: 'image' },
  'image/avif': { ext: 'avif', kind: 'image' },
  'video/mp4': { ext: 'mp4', kind: 'video' },
  'video/quicktime': { ext: 'mov', kind: 'video' },
  'video/webm': { ext: 'webm', kind: 'video' },
  'audio/mpeg': { ext: 'mp3', kind: 'audio' },
  'audio/mp4': { ext: 'm4a', kind: 'audio' },
  'audio/ogg': { ext: 'ogg', kind: 'audio' },
  'audio/wav': { ext: 'wav', kind: 'audio' },
};
const MIME_ALIASES = { 'image/jpg': 'image/jpeg', 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav' };
const EXT_TO_MIME = Object.fromEntries(
  Object.entries(MEDIA_MIME_TYPES).map(([mime, v]) => [v.ext, mime]),
);
EXT_TO_MIME.jpeg = 'image/jpeg';

// Batas ukuran per file menurut jenis; bisa ditimpa per panggilan lewat
// opsi limits, mis. uploadMedia(env, { ..., limits: { image: 5 * 1024 ** 2 } }).
export const DEFAULT_MEDIA_LIMITS = { image: 20 * MiB, video: 500 * MiB, audio: 100 * MiB };

// Kuota simpan per paket (byte file upload saja; aset external tidak
// memakan R2). Angka starter/basic/pro/agency mengikuti halaman langganan
// (5/10/25/100 GB); free parameter awal. Semua bisa ditimpa lewat opsi
// quotas (peta per plan) atau quotaBytes (angka langsung) per panggilan.
export const DEFAULT_PLAN_MEDIA_QUOTAS = {
  free: 250 * MiB,
  starter: 5 * GiB,
  basic: 10 * GiB,
  pro: 25 * GiB,
  pro_trial: 25 * GiB,
  agency: 100 * GiB,
};

export function quotaForPlan(plan, quotas) {
  const map = { ...DEFAULT_PLAN_MEDIA_QUOTAS, ...(quotas || {}) };
  const key = String(plan || 'free').toLowerCase();
  // Plan tak dikenal jatuh ke kuota free, bukan tanpa batas.
  return map[key] ?? map.free;
}

const MEDIA_COLUMNS = [
  ['user_id', 'TEXT'], ['workspace_id', 'TEXT'], ['source', "TEXT NOT NULL DEFAULT 'upload'"],
  ['storage_key', 'TEXT'], ['source_url', 'TEXT'], ['filename', 'TEXT'],
  ['content_type', 'TEXT'], ['size_bytes', 'INTEGER'], ['width', 'INTEGER'],
  ['height', 'INTEGER'], ['alt_text', 'TEXT'], ['checksum', 'TEXT'],
  ['etag', 'TEXT'], ['status', "TEXT NOT NULL DEFAULT 'ready'"],
  ['created_at', 'TEXT'], ['updated_at', 'TEXT'],
];

export const MEDIA_SCHEMA_SQL = `CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  workspace_id TEXT,
  source TEXT NOT NULL DEFAULT 'upload',
  storage_key TEXT,
  source_url TEXT,
  filename TEXT,
  content_type TEXT NOT NULL,
  size_bytes INTEGER,
  width INTEGER,
  height INTEGER,
  alt_text TEXT,
  checksum TEXT,
  etag TEXT,
  status TEXT NOT NULL DEFAULT 'ready',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_assets_user ON media_assets(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_media_assets_workspace ON media_assets(workspace_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_media_assets_storage_key
  ON media_assets(storage_key) WHERE storage_key IS NOT NULL;`;

function requireDb(env) {
  if (!env?.DB || typeof env.DB.prepare !== 'function') {
    throw err('Database media (D1 binding DB) belum terpasang', 'media_db_unavailable', 503);
  }
  return env.DB;
}

export function mediaStorageConfigured(env) {
  return !!env?.MEDIA && typeof env.MEDIA.put === 'function' && typeof env.MEDIA.get === 'function';
}

export function mediaStorageStatus(env) {
  const configured = mediaStorageConfigured(env);
  return {
    configured,
    binding: 'MEDIA',
    ...(configured ? {} : {
      error: 'Penyimpanan media (R2 binding MEDIA) belum terpasang; upload file belum bisa dipakai.',
    }),
  };
}

function requireMediaBinding(env) {
  if (!mediaStorageConfigured(env)) {
    throw err(
      'Penyimpanan media (R2 binding MEDIA) belum terpasang; upload file belum bisa dipakai. '
      + 'Pasang binding R2 bernama MEDIA di wrangler.toml lalu deploy ulang.',
      'media_storage_unavailable', 503,
    );
  }
  return env.MEDIA;
}

export async function ensureMediaSchema(env) {
  const db = requireDb(env);
  for (const statement of MEDIA_SCHEMA_SQL.split(';').map((s) => s.trim()).filter(Boolean)) {
    await db.prepare(statement).run();
  }
  // Tabel lama yang mungkin sudah ada tanpa kolom baru: tambahkan, abaikan
  // error "duplicate column" seperti pola ensureAccountSchema.
  for (const [column, definition] of MEDIA_COLUMNS) {
    try { await db.prepare(`ALTER TABLE media_assets ADD COLUMN ${column} ${definition}`).run(); } catch {}
  }
}

function requireUserId(userId) {
  const id = String(userId || '').trim();
  if (!id) throw err('user_id wajib ada (pemanggil harus sudah terautentikasi)', 'unauthorized', 401);
  return id;
}

export function normalizeContentType(value) {
  const mime = String(value || '').split(';')[0].trim().toLowerCase();
  return MIME_ALIASES[mime] || mime;
}

// Validasi MIME + ukuran. Mengembalikan { contentType, ext, kind, sizeBytes }
// atau melempar error berkode (415 MIME, 413 ukuran, 400 kosong).
export function validateMediaUpload({ contentType, sizeBytes, limits } = {}) {
  const mime = normalizeContentType(contentType);
  const spec = MEDIA_MIME_TYPES[mime];
  if (!spec) {
    throw err(
      `Tipe file ${mime || '(kosong)'} tidak didukung. Yang diterima: ${Object.keys(MEDIA_MIME_TYPES).join(', ')}`,
      'unsupported_media_type', 415,
    );
  }
  const size = Number(sizeBytes);
  if (!Number.isFinite(size) || size <= 0) throw err('File media kosong', 'empty_media', 400);
  const max = { ...DEFAULT_MEDIA_LIMITS, ...(limits || {}) }[spec.kind];
  if (size > max) {
    throw err(
      `File ${spec.kind} maksimal ${Math.round(max / MiB)} MB; file ini ${(size / MiB).toFixed(1)} MB`,
      'media_too_large', 413, { kind: spec.kind, max_bytes: max, size_bytes: size },
    );
  }
  return { contentType: mime, ext: spec.ext, kind: spec.kind, sizeBytes: size, maxBytes: max };
}

// Cek magic bytes supaya file tidak bisa menyamar lewat content-type palsu.
// Hanya menolak bila tanda tangan dikenal dan jelas tidak cocok.
const MAGIC_CHECKS = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/gif': (b) => ascii(b, 0, 4) === 'GIF8',
  'image/webp': (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
  'image/avif': (b) => ascii(b, 4, 8) === 'ftyp' && ['avif', 'avis', 'mif1', 'mif2'].includes(ascii(b, 8, 12)),
  'video/mp4': (b) => ascii(b, 4, 8) === 'ftyp',
  'video/quicktime': (b) => ascii(b, 4, 8) === 'ftyp',
  'video/webm': (b) => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3,
  'audio/mpeg': (b) => ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0),
  'audio/mp4': (b) => ascii(b, 4, 8) === 'ftyp',
  'audio/ogg': (b) => ascii(b, 0, 4) === 'OggS',
  'audio/wav': (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WAVE',
};
function ascii(bytes, from, to) {
  return String.fromCharCode(...bytes.subarray(from, to));
}
export function assertMediaMagicBytes(bytes, contentType) {
  const check = MAGIC_CHECKS[normalizeContentType(contentType)];
  if (check && !check(bytes)) {
    throw err('Isi file tidak cocok dengan tipe yang dinyatakan', 'media_content_mismatch', 415);
  }
}

export function sanitizeMediaFilename(filename, ext) {
  const base = String(filename || '').split(/[\\/]/).pop() || '';
  let name = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '').trim().replace(/^\.+/, '');
  name = name.replace(/\.[A-Za-z0-9]{1,10}$/, ''); // ekstensi selalu dari MIME, bukan nama kiriman
  name = name.trim().slice(0, 100).trim() || 'media';
  return `${name}.${ext}`;
}

async function toBytes(body) {
  if (body instanceof Uint8Array) return body;
  if (body instanceof ArrayBuffer) return new Uint8Array(body);
  if (ArrayBuffer.isView(body)) return new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
  if (body && typeof body.arrayBuffer === 'function') return new Uint8Array(await body.arrayBuffer());
  throw err('body file wajib Uint8Array, ArrayBuffer, atau Blob/File', 'invalid_media_body', 400);
}

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, '0')).join('');
}

// Bentuk publik aset: storage_key internal tidak ikut keluar.
export function serializeMediaAsset(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id,
    workspace_id: row.workspace_id || null,
    source: row.source,
    filename: row.filename,
    content_type: row.content_type,
    size_bytes: row.size_bytes == null ? null : Number(row.size_bytes),
    width: row.width == null ? null : Number(row.width),
    height: row.height == null ? null : Number(row.height),
    alt_text: row.alt_text || null,
    source_url: row.source_url || null,
    status: row.status || 'ready',
    public_path: `/media/${row.id}`,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// Boleh diakses user ini? Miliknya langsung, atau di workspace yang bisa
// dia akses (pola sama dengan canAccessDestination di accounts.js).
export function canAccessMedia(row, userId, workspaceIds = []) {
  if (!row || !userId) return false;
  if (row.workspace_id) return workspaceIds.includes(row.workspace_id);
  return !!row.user_id && row.user_id === userId;
}

export async function mediaUsage(env, { userId, plan, quotas, quotaBytes } = {}) {
  const db = requireDb(env);
  const owner = requireUserId(userId);
  await ensureMediaSchema(env);
  const row = await db.prepare(
    `SELECT COALESCE(SUM(size_bytes), 0) AS used_bytes, COUNT(*) AS asset_count
       FROM media_assets WHERE user_id = ? AND source = 'upload'`,
  ).bind(owner).first();
  const used = Number(row?.used_bytes || 0);
  const quota = quotaBytes != null ? Number(quotaBytes) : quotaForPlan(plan, quotas);
  return {
    user_id: owner,
    used_bytes: used,
    asset_count: Number(row?.asset_count || 0),
    quota_bytes: quota,
    remaining_bytes: Math.max(0, quota - used),
  };
}


async function insertAsset(env, row) {
  const columns = Object.keys(row);
  await requireDb(env).prepare(
    `INSERT INTO media_assets (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
  ).bind(...columns.map((c) => row[c])).run();
  return serializeMediaAsset(row);
}

const cleanDimension = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 100000 ? n : null;
};
const cleanAltText = (value) => String(value || '').trim().slice(0, 500) || null;


// Workspace tujuan wajib termasuk workspace yang bisa diakses pemanggil
// (workspaceIds diteruskan route setelah cek membership). Tanpa daftar
// itu, workspace_id asing ditolak, bukan dipercaya begitu saja.
function assertWorkspaceAccess(input, workspaceId) {
  if (!workspaceId) return;
  const ids = input.workspaceIds ?? input.workspace_ids;
  if (!Array.isArray(ids) || !ids.map(String).includes(String(workspaceId))) {
    throw err('Kamu bukan anggota workspace ini', 'not_workspace_member', 403);
  }
}
// Upload nyata: validasi -> binding (503 jujur) -> reservasi kuota atomik
// (baris status 'uploading' disisipkan hanya bila total pemakaian + file
// ini masih di dalam kuota, dalam satu statement) -> R2 put -> status
// 'ready'. Upload bersamaan tidak bisa sama-sama lolos cek kuota lama.
// Gagal di tengah: baris reservasi + objek R2 dihapus. Reservasi basi
// (>1 jam, proses mati) dibersihkan sebelum reservasi baru.
export async function uploadMedia(env, input = {}) {
  const userId = requireUserId(input.userId ?? input.user_id);
  const workspaceId = String(input.workspaceId ?? input.workspace_id ?? '').trim() || null;
  assertWorkspaceAccess(input, workspaceId);
  const body = input.body ?? input.bytes ?? input.file;
  const bytes = await toBytes(body);
  const { contentType, ext } = validateMediaUpload({
    contentType: input.contentType ?? input.content_type ?? body?.type,
    sizeBytes: bytes.byteLength,
    limits: input.limits,
  });
  assertMediaMagicBytes(bytes, contentType);
  const bucket = requireMediaBinding(env);
  await ensureMediaSchema(env);
  const db = requireDb(env);
  const staleBefore = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { results: stale } = await db.prepare(
    `SELECT id, storage_key FROM media_assets
      WHERE user_id = ? AND source = 'upload' AND status = 'uploading' AND created_at < ?`
  ).bind(userId, staleBefore).all().catch(() => ({ results: [] }));
  for (const row of stale || []) {
    if (row.storage_key) await bucket.delete(row.storage_key).catch(() => {});
    await db.prepare(`DELETE FROM media_assets WHERE id = ? AND status = 'uploading'`).bind(row.id).run().catch(() => {});
  }
  const quota = input.quotaBytes != null ? Number(input.quotaBytes) : quotaForPlan(input.plan, input.quotas);
  const id = crypto.randomUUID();
  const filename = sanitizeMediaFilename(input.filename ?? body?.name, ext);
  const storageKey = `media/${encodeURIComponent(userId)}/${id}.${ext}`;
  const checksum = await sha256Hex(bytes);
  const now = nowIso();
  const row = {
    id, user_id: userId, workspace_id: workspaceId, source: 'upload',
    storage_key: storageKey, source_url: null, filename, content_type: contentType,
    size_bytes: bytes.byteLength, width: cleanDimension(input.width),
    height: cleanDimension(input.height), alt_text: cleanAltText(input.altText ?? input.alt_text),
    checksum, etag: null, status: 'uploading',
    created_at: now, updated_at: now,
  };
  const columns = Object.keys(row);
  const reserved = await db.prepare(
    `INSERT INTO media_assets (${columns.join(', ')})
     SELECT ${columns.map(() => '?').join(', ')}
      WHERE (SELECT COALESCE(SUM(size_bytes), 0) FROM media_assets
              WHERE user_id = ? AND source = 'upload') + ? <= ?`
  ).bind(...columns.map((c) => row[c]), userId, bytes.byteLength, quota).run();
  if ((reserved?.meta?.changes ?? 0) !== 1) {
    const usage = await mediaUsage(env, { userId, plan: input.plan, quotas: input.quotas, quotaBytes: input.quotaBytes });
    throw err(
      `Kuota media paket tercapai: terpakai ${(usage.used_bytes / MiB).toFixed(1)} MB dari `
      + `${(usage.quota_bytes / MiB).toFixed(0)} MB. Hapus media lama atau naik paket.`,
      'media_quota_exceeded', 413,
      { used_bytes: usage.used_bytes, quota_bytes: usage.quota_bytes, remaining_bytes: usage.remaining_bytes },
    );
  }
  try {
    const put = await bucket.put(storageKey, bytes, {
      httpMetadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' },
      customMetadata: { asset_id: id, user_id: userId, ...(workspaceId ? { workspace_id: workspaceId } : {}) },
    });
    row.etag = put?.httpEtag || `"sha256-${checksum}"`;
    row.status = 'ready';
    row.updated_at = nowIso();
    await db.prepare(`UPDATE media_assets SET status = 'ready', etag = ?, updated_at = ? WHERE id = ? AND status = 'uploading'`)
      .bind(row.etag, row.updated_at, id).run();
    return serializeMediaAsset(row);
  } catch (e) {
    await bucket.delete(storageKey).catch(() => {});
    await db.prepare('DELETE FROM media_assets WHERE id = ?').bind(id).run().catch(() => {});
    throw e;
  }
}

// URL eksternal yang aman disimpan: https publik, tanpa kredensial, bukan
// host lokal/privat. Modul ini tidak pernah fetch URL tersebut (anti-SSRF);
// validasi host privat tetap dilakukan supaya URL tersimpan tidak berbahaya
// bila kelak ada proses lain yang mengambilnya.
export function validateExternalMediaUrl(value) {
  try {
    return validatePublicHttpsUrl(value, 'url');
  } catch {
    throw err('url wajib https publik tanpa kredensial dan bukan host lokal/privat', 'invalid_media_url', 400);
  }
}

// Registrasi metadata dari URL: TANPA fetch, byte tidak disalin, tidak
// butuh R2, tidak memakan kuota simpan. size_bytes hanya metadata bila
// pemanggil menyatakannya (tetap divalidasi terhadap batas per file).
export async function registerMediaFromUrl(env, input = {}) {
  const userId = requireUserId(input.userId ?? input.user_id);
  const workspaceId = String(input.workspaceId ?? input.workspace_id ?? '').trim() || null;
  assertWorkspaceAccess(input, workspaceId);
  const url = validateExternalMediaUrl(input.url ?? input.sourceUrl ?? input.source_url);
  const pathExt = (url.pathname.split('.').pop() || '').toLowerCase();
  const declared = normalizeContentType(input.contentType ?? input.content_type);
  const contentType = declared || EXT_TO_MIME[pathExt] || '';
  if (!contentType) {
    throw err(
      'content_type wajib dinyatakan bila ekstensi URL tidak dikenal '
      + `(${Object.keys(MEDIA_MIME_TYPES).join(', ')})`,
      'unsupported_media_type', 415,
    );
  }
  const size = input.sizeBytes ?? input.size_bytes;
  const { ext } = size != null
    ? validateMediaUpload({ contentType, sizeBytes: size, limits: input.limits })
    : validateMediaUpload({ contentType, sizeBytes: 1, limits: input.limits });
  await ensureMediaSchema(env);
  const now = nowIso();
  const row = {
    id: crypto.randomUUID(), user_id: userId, workspace_id: workspaceId, source: 'external',
    storage_key: null, source_url: url.toString(),
    filename: sanitizeMediaFilename(input.filename || decodeURIComponent(url.pathname.split('/').pop() || ''), ext),
    content_type: contentType, size_bytes: size == null ? null : Number(size),
    width: cleanDimension(input.width), height: cleanDimension(input.height),
    alt_text: cleanAltText(input.altText ?? input.alt_text),
    checksum: null, etag: null, status: 'ready', created_at: now, updated_at: now,
  };
  return insertAsset(env, row);
}

function ownershipClause(userId, workspaceIds) {
  const ids = [...new Set((workspaceIds || []).map((v) => String(v)).filter(Boolean))];
  if (!ids.length) return { sql: "(workspace_id IS NULL AND user_id = ?)", args: [userId] };
  return {
    sql: `((workspace_id IS NULL AND user_id = ?) OR workspace_id IN (${ids.map(() => '?').join(', ')}))`,
    args: [userId, ...ids],
  };
}

export async function listMedia(env, input = {}) {
  const userId = requireUserId(input.userId ?? input.user_id);
  await ensureMediaSchema(env);
  const limit = Math.min(100, Math.max(1, Number(input.limit) || 50));
  const offset = Math.max(0, Number(input.offset) || 0);
  const own = ownershipClause(userId, input.workspaceIds ?? input.workspace_ids);
  const workspaceId = String(input.workspaceId ?? input.workspace_id ?? '').trim();
  const where = workspaceId ? `${own.sql} AND workspace_id = ?` : own.sql;
  const args = workspaceId ? [...own.args, workspaceId] : own.args;
  const { results } = await requireDb(env).prepare(
    `SELECT * FROM media_assets WHERE ${where}
      ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
  ).bind(...args, limit + 1, offset).all();
  const rows = results || [];
  return {
    items: rows.slice(0, limit).map(serializeMediaAsset),
    limit, offset, has_more: rows.length > limit,
  };
}

async function fetchRow(env, id) {
  await ensureMediaSchema(env);
  return requireDb(env).prepare('SELECT * FROM media_assets WHERE id = ?')
    .bind(String(id || '')).first();
}

// null bila tidak ada ATAU bukan milik user/workspace-nya (tidak membocorkan
// keberadaan aset orang lain).
export async function getMedia(env, input = {}) {
  const userId = requireUserId(input.userId ?? input.user_id);
  const row = await fetchRow(env, input.id);
  if (!canAccessMedia(row, userId, input.workspaceIds ?? input.workspace_ids)) return null;
  return serializeMediaAsset(row);
}

// Hapus aset + objek R2-nya. null bila tidak ada/bukan miliknya. Aset
// upload tanpa binding MEDIA -> 503 dan baris dipertahankan (menghapus
// baris saja akan meninggalkan objek yatim yang tak terlacak).
export async function deleteMedia(env, input = {}) {
  const userId = requireUserId(input.userId ?? input.user_id);
  const row = await fetchRow(env, input.id);
  if (!canAccessMedia(row, userId, input.workspaceIds ?? input.workspace_ids)) return null;
  if (row.source === 'upload' && row.storage_key) {
    const bucket = requireMediaBinding(env);
    try {
      await bucket.delete(row.storage_key);
    } catch {
      throw err('Gagal menghapus file dari penyimpanan media; aset belum dihapus', 'media_storage_error', 502);
    }
  }
  await requireDb(env).prepare('DELETE FROM media_assets WHERE id = ?').bind(row.id).run();
  return { deleted: true, id: row.id };
}

function jsonError(status, code, message) {
  return new Response(JSON.stringify({ error: message, code }), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!match || size == null) return null;
  let start; let end;
  if (match[1] === '' && match[2] !== '') { // suffix: N byte terakhir
    const suffix = Number(match[2]);
    if (!suffix) return null;
    start = Math.max(0, size - suffix); end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (!Number.isFinite(start) || start > end) return { unsatisfiable: true };
  if (start >= size) return { unsatisfiable: true };
  return { offset: start, length: end - start + 1, start, end };
}

// Sajikan aset untuk route publik /media/:id. Id adalah UUID tak tertebak,
// jadi bawaan helper ini publik; pemanggil yang butuh privat meneruskan
// { requireOwnership: true, userId, workspaceIds }.
// Aset external -> 302 ke URL asal. Aset upload -> byte dari R2 dengan
// content-type, ETag/304, Range (video), dan cache immutable karena isi
// per id tidak pernah berubah. Binding belum ada -> 503 jujur.
export async function serveMedia(env, idOrAsset, options = {}) {
  const id = typeof idOrAsset === 'string' ? idOrAsset : idOrAsset?.id;
  let row = (idOrAsset && typeof idOrAsset === 'object' && 'storage_key' in idOrAsset) ? idOrAsset : null;
  if (!row) {
    if (!env?.DB) return jsonError(503, 'media_db_unavailable', 'Database media (D1 binding DB) belum terpasang');
    row = await fetchRow(env, id).catch(() => null);
  }
  if (!row || (row.status && row.status !== 'ready')) return jsonError(404, 'media_not_found', 'Media tidak ditemukan');
  if (options.requireOwnership
    && !canAccessMedia(row, options.userId, options.workspaceIds ?? options.workspace_ids)) {
    return jsonError(404, 'media_not_found', 'Media tidak ditemukan');
  }

  const request = options.request;
  if (row.source === 'external') {
    return new Response(null, {
      status: 302,
      headers: { location: row.source_url, 'cache-control': 'public, max-age=300' },
    });
  }
  if (!mediaStorageConfigured(env)) {
    return jsonError(503, 'media_storage_unavailable',
      'Penyimpanan media (R2 binding MEDIA) belum terpasang; file belum bisa disajikan');
  }

  const etag = row.etag || null;
  if (etag && request?.headers?.get?.('if-none-match') === etag) {
    return new Response(null, { status: 304, headers: { etag, 'cache-control': 'public, max-age=31536000, immutable' } });
  }

  const size = row.size_bytes == null ? null : Number(row.size_bytes);
  const range = parseRange(request?.headers?.get?.('range'), size);
  if (range?.unsatisfiable) {
    return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  }
  const isHead = String(request?.method || 'GET').toUpperCase() === 'HEAD';
  const object = isHead && typeof env.MEDIA.head === 'function'
    ? await env.MEDIA.head(row.storage_key)
    : await env.MEDIA.get(row.storage_key, range ? { range: { offset: range.offset, length: range.length } } : undefined);
  if (!object) return jsonError(404, 'media_not_found', 'File media tidak ditemukan di penyimpanan');

  const headers = {
    'content-type': row.content_type || object.httpMetadata?.contentType || 'application/octet-stream',
    'cache-control': options.cacheControl || 'public, max-age=31536000, immutable',
    'content-disposition': `inline; filename="${String(row.filename || 'media').replace(/["\\]/g, '')}"`,
    'x-content-type-options': 'nosniff',
    'accept-ranges': 'bytes',
  };
  const finalEtag = etag || object.httpEtag;
  if (finalEtag) headers.etag = finalEtag;
  if (range) {
    headers['content-range'] = `bytes ${range.start}-${range.end}/${size}`;
    headers['content-length'] = String(range.length);
  } else if (size != null) {
    headers['content-length'] = String(size);
  }
  return new Response(isHead ? null : object.body, { status: range ? 206 : 200, headers });
}
