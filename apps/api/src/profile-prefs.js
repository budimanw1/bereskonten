import { ensureAccountSecuritySchema } from './account-security.js';
// Backend Profil dan preferensi BeresKonten.
// Mode Creator & Business vs Developer tersimpan per user; posting times
// tersimpan per workspace dan dipakai quick-pick jadwal + antrean (queue);
// timezone per user dan per workspace; ganti kata sandi akun email;
// hubungkan Google ke akun yang sudah login ada di google-auth.js
// (intent=connect) dan tidak mengganti sesi utama.
import { ensureAuthTables } from './google-auth.js';
import { ensureWorkspaceSchema, ensureMainWorkspace } from './workspaces.js';
import { accessibleWorkspaces } from './workspace-members.js';

export const PROFILE_MODES = ['creator', 'developer'];
// Tipe pemakaian publik dari onboarding. Ini BUKAN peran akses: nilai apa pun
// di sini tidak memberi super admin, peran workspace, atau paket berbayar.
// Akses tetap dari users.is_admin, workspace_members.role, dan plan efektif.
export const ACCOUNT_TYPES = ['creator-bisnis', 'freelancer', 'agency'];
export const DEFAULT_POSTING_TIMES = [
  { label: 'Morning', time: '06:30' },
  { label: 'Midday', time: '12:00' },
  { label: 'Afternoon', time: '16:00' },
  { label: 'Evening', time: '19:30' },
];
const PBKDF2_ITERATIONS = 100000;
const nowIso = () => new Date().toISOString();
const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function fail(status, code, message) {
  const err = new Error(message); err.status = status; err.code = code; return err;
}

async function addColumn(env, table, column, definition) {
  const { results } = await env.DB.prepare(`PRAGMA table_info(${table})`).all().catch(() => ({ results: [] }));
  if (!results.some((row) => row.name === column)) {
    await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run().catch(() => {});
  }
}

export async function ensureProfileSchema(env) {
  await ensureAuthTables(env);
  await ensureWorkspaceSchema(env);
  for (const [name, type] of [
    ['mode', "TEXT NOT NULL DEFAULT 'creator'"],
    ['timezone', "TEXT NOT NULL DEFAULT 'Asia/Jakarta'"],
    ['preferences_json', 'TEXT'],
    ['google_sub', 'TEXT'],
    ['google_email', 'TEXT'],
    ['google_connected_at', 'TEXT'], ['is_admin', 'INTEGER DEFAULT 0'],
    ['plan', 'TEXT'], ['plan_expires_at', 'TEXT'], ['status', "TEXT NOT NULL DEFAULT 'active'"],
  ]) await addColumn(env, 'users', name, type);
  await addColumn(env, 'workspaces', 'posting_times_seeded', 'INTEGER NOT NULL DEFAULT 0');
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS workspace_posting_times (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    time TEXT NOT NULL,
    sort INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    UNIQUE(workspace_id, time)
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_posting_times_ws ON workspace_posting_times(workspace_id, time)').run();
  await env.DB.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL').run().catch(() => {});
}

export function validTimezone(tz) {
  const value = String(tz || '').trim();
  if (!value) return false;
  try { return Intl.supportedValuesOf('timeZone').includes(value); } catch {
    try { new Intl.DateTimeFormat('id-ID', { timeZone: value }); return true; } catch { return false; }
  }
}

export function normalizeMode(mode) {
  const value = String(mode || '').trim().toLowerCase();
  if (['creator', 'creator-bisnis', 'creator & business', 'creator-business', 'bisnis'].includes(value)) return 'creator';
  if (value === 'developer') return 'developer';
  return null;
}

export function normalizeAccountType(accountType) {
  const value = String(accountType || '').trim().toLowerCase();
  if (['creator-bisnis', 'creator & business', 'creator-business', 'creator', 'bisnis', 'business'].includes(value)) return 'creator-bisnis';
  if (value === 'freelancer') return 'freelancer';
  if (value === 'agency') return 'agency';
  return null;
}

function parsePrefs(raw) {
  try { const v = raw ? JSON.parse(raw) : {}; return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

export async function getProfile(env, userId) {
  await ensureProfileSchema(env);
  const row = await env.DB.prepare(
    `SELECT id, email, name, picture, provider, account_type, mode, timezone, preferences_json,
            password_hash, email_verified_at, google_email, google_connected_at, trial_ends_at, created_at, is_admin, plan, plan_expires_at, status
       FROM users WHERE id = ?`
  ).bind(userId).first();
  if (!row) throw fail(404, 'user_not_found', 'User tidak ditemukan');
  return {
    id: row.id, email: row.email, name: row.name || '', picture: row.picture || '',
    provider: row.provider || 'email', account_type: normalizeAccountType(row.account_type),
    mode: normalizeMode(row.mode) || 'creator',
    timezone: row.timezone || 'Asia/Jakarta',
    preferences: parsePrefs(row.preferences_json),
    has_password: Boolean(row.password_hash),
    email_verified: Boolean(row.email_verified_at),
    google_connected: Boolean(row.google_connected_at || row.provider === 'google'),
    google_email: row.google_email || (row.provider === 'google' ? row.email : null),
    google_connected_at: row.google_connected_at || null,
    ...(Number(row.is_admin) === 1 && row.status !== 'disabled'
      ? { plan: 'agency', plan_label: 'Agency · Pemilik permanen', plan_expires_at: null, trial_ends_at: null, trial_active: false, permanent: true, plan_source: 'owner' }
      : { plan: row.plan || null, plan_expires_at: row.plan_expires_at || null, trial_ends_at: row.trial_ends_at || null, permanent: false }),
    created_at: row.created_at || null,
  };
}

// input: { name?, mode?, timezone?, preferences? (objek digabung), ...field
// preferensi datar dari form lama: lang, theme, accent, media_delete, notif_* }
export async function updateProfile(env, userId, input = {}) {
  await ensureProfileSchema(env);
  const current = await getProfile(env, userId);
  const sets = []; const binds = [];
  if (input.name !== undefined) {
    const name = String(input.name || '').trim().slice(0, 80);
    if (!name) throw fail(400, 'invalid_name', 'Nama wajib diisi');
    sets.push('name = ?'); binds.push(name);
  }
  if (input.mode !== undefined) {
    const mode = normalizeMode(input.mode);
    if (!mode) throw fail(400, 'invalid_mode', 'Mode wajib creator atau developer');
    sets.push('mode = ?'); binds.push(mode);
  }
  if (input.account_type !== undefined) {
    const accountType = normalizeAccountType(input.account_type);
    if (!accountType) throw fail(400, 'invalid_account_type', 'Tipe akun wajib creator-bisnis, freelancer, atau agency');
    sets.push('account_type = ?'); binds.push(accountType);
  }
  if (input.timezone !== undefined) {
    const timezone = String(input.timezone || '').trim();
    if (!validTimezone(timezone)) throw fail(400, 'invalid_timezone', 'Zona waktu tidak dikenal');
    sets.push('timezone = ?'); binds.push(timezone);
  }
  const flat = {};
  for (const key of ['lang', 'theme', 'accent', 'media_delete']) {
    if (input[key] !== undefined) flat[key] = String(input[key]).slice(0, 40);
  }
  for (const [key, value] of Object.entries(input)) {
    if (key.startsWith('notif_')) flat[key] = value === true || value === 'on' || value === '1' || value === 1;
  }
  const incoming = input.preferences && typeof input.preferences === 'object' ? input.preferences : {};
  if (Object.keys(flat).length || Object.keys(incoming).length) {
    const merged = { ...current.preferences, ...incoming, ...flat };
    sets.push('preferences_json = ?'); binds.push(JSON.stringify(merged).slice(0, 8000));
  }
  if (sets.length) {
    sets.push('updated_at = ?'); binds.push(nowIso(), userId);
    await env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...binds).run();
  }
  return getProfile(env, userId);
}

// --- Posting times per workspace ---
export async function resolveWorkspace(env, userId, workspaceId, { write = false } = {}) {
  await ensureProfileSchema(env);
  const rows = await accessibleWorkspaces(env, { id: userId });
  let picked = null;
  if (!workspaceId || workspaceId === 'main') picked = rows.find((w) => w.is_default) || rows[0];
  else picked = rows.find((w) => w.id === workspaceId);
  if (!picked) throw fail(403, 'workspace_not_accessible', 'Workspace tidak ditemukan atau bukan milikmu');
  if (write && !['owner', 'admin'].includes(picked.role)) {
    throw fail(403, 'workspace_read_only', 'Hanya pemilik/admin workspace yang bisa mengubah jam posting');
  }
  const ws = await env.DB.prepare('SELECT * FROM workspaces WHERE id = ?').bind(picked.id).first();
  return { ...ws, role: picked.role };
}

async function seedPostingTimes(env, workspace) {
  if (workspace.posting_times_seeded) return;
  const existing = await env.DB.prepare('SELECT COUNT(*) AS n FROM workspace_posting_times WHERE workspace_id = ?')
    .bind(workspace.id).first();
  if (!existing?.n) {
    for (const [i, t] of DEFAULT_POSTING_TIMES.entries()) {
      await env.DB.prepare('INSERT OR IGNORE INTO workspace_posting_times (id, workspace_id, label, time, sort, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), workspace.id, t.label, t.time, i, nowIso()).run();
    }
  }
  await env.DB.prepare('UPDATE workspaces SET posting_times_seeded = 1 WHERE id = ?').bind(workspace.id).run();
}

export async function listPostingTimes(env, userId, workspaceId) {
  const workspace = await resolveWorkspace(env, userId, workspaceId);
  await seedPostingTimes(env, workspace);
  const { results } = await env.DB.prepare(
    'SELECT id, label, time FROM workspace_posting_times WHERE workspace_id = ? ORDER BY time ASC'
  ).bind(workspace.id).all();
  return {
    workspace_id: workspace.id, workspace_name: workspace.name,
    timezone: workspace.timezone || 'Asia/Jakarta',
    data: results.map((r) => ({ id: r.id, label: r.label, time: r.time })),
  };
}

export function normalizePostingTimes(input) {
  const raw = Array.isArray(input) ? input : [];
  if (raw.length > 12) throw fail(400, 'too_many_posting_times', 'Maksimal 12 jam posting per workspace');
  const seen = new Set(); const out = [];
  for (const item of raw) {
    const time = String(typeof item === 'string' ? item : item?.time || '').trim();
    const label = String(typeof item === 'string' ? '' : item?.label || '').trim().slice(0, 40);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw fail(400, 'invalid_posting_time', `Jam posting "${time}" wajib format HH:MM 24 jam`);
    if (seen.has(time)) continue;
    seen.add(time); out.push({ label, time });
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
}

// Simpan sekaligus (tombol Save): daftar yang dikirim menggantikan yang lama,
// termasuk kosong = tidak ada jam posting.
export async function replacePostingTimes(env, userId, workspaceId, input) {
  const workspace = await resolveWorkspace(env, userId, workspaceId, { write: true });
  const times = normalizePostingTimes(input);
  const statements = [
    env.DB.prepare('DELETE FROM workspace_posting_times WHERE workspace_id = ?').bind(workspace.id),
    env.DB.prepare('UPDATE workspaces SET posting_times_seeded = 1 WHERE id = ?').bind(workspace.id),
    ...times.map((t, i) => env.DB.prepare(
      'INSERT INTO workspace_posting_times (id, workspace_id, label, time, sort, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(crypto.randomUUID(), workspace.id, t.label, t.time, i, nowIso())),
  ];
  await env.DB.batch(statements);
  return listPostingTimes(env, userId, workspace.id);
}

export async function addPostingTime(env, userId, workspaceId, { label = '', time } = {}) {
  const workspace = await resolveWorkspace(env, userId, workspaceId, { write: true });
  await seedPostingTimes(env, workspace);
  const [item] = normalizePostingTimes([{ label, time }]);
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM workspace_posting_times WHERE workspace_id = ?')
    .bind(workspace.id).first();
  if ((count?.n || 0) >= 12) throw fail(400, 'too_many_posting_times', 'Maksimal 12 jam posting per workspace');
  await env.DB.prepare('INSERT OR IGNORE INTO workspace_posting_times (id, workspace_id, label, time, sort, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), workspace.id, item.label, item.time, count?.n || 0, nowIso()).run();
  return listPostingTimes(env, userId, workspace.id);
}

export async function deletePostingTime(env, userId, workspaceId, timeIdOrTime) {
  const workspace = await resolveWorkspace(env, userId, workspaceId, { write: true });
  await seedPostingTimes(env, workspace);
  await env.DB.prepare('DELETE FROM workspace_posting_times WHERE workspace_id = ? AND (id = ? OR time = ?)')
    .bind(workspace.id, String(timeIdOrTime || ''), String(timeIdOrTime || '')).run();
  await env.DB.prepare('UPDATE workspaces SET posting_times_seeded = 1 WHERE id = ?').bind(workspace.id).run();
  return listPostingTimes(env, userId, workspace.id);
}

export async function updateWorkspaceTimezone(env, userId, workspaceId, timezone) {
  const workspace = await resolveWorkspace(env, userId, workspaceId, { write: true });
  const tz = String(timezone || '').trim();
  if (!validTimezone(tz)) throw fail(400, 'invalid_timezone', 'Zona waktu tidak dikenal');
  await env.DB.prepare('UPDATE workspaces SET timezone = ? WHERE id = ?').bind(tz, workspace.id).run();
  return listPostingTimes(env, userId, workspace.id);
}

// --- Antrean: slot jam posting berikutnya di timezone workspace ---
function zonedParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (t) => Number(parts.find((p) => p.type === t)?.value || 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') };
}

// Jam dinding lokal (tanggal + HH:MM di timezone) -> Date UTC.
export function zonedTimeToUtc({ year, month, day }, time, timeZone) {
  const [hh, mm] = time.split(':').map(Number);
  let guess = Date.UTC(year, month - 1, day, hh, mm, 0);
  for (let i = 0; i < 3; i++) {
    const p = zonedParts(new Date(guess), timeZone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const diff = Date.UTC(year, month - 1, day, hh, mm, 0) - asUtc;
    if (!diff) break;
    guess += diff;
  }
  return new Date(guess);
}

// Slot berikutnya yang belum terisi post terjadwal workspace ini.
export async function nextQueueSlot(env, userId, workspaceId, { from = new Date() } = {}) {
  const listed = await listPostingTimes(env, userId, workspaceId);
  if (!listed.data.length) {
    throw fail(400, 'no_posting_times', 'Workspace ini belum punya jam posting. Tambah dulu di Profil dan preferensi.');
  }
  const taken = new Set();
  const { results } = await env.DB.prepare(
    "SELECT scheduled_at FROM posts WHERE workspace_id = ? AND status = 'scheduled' AND scheduled_at IS NOT NULL"
  ).bind(listed.workspace_id).all().catch(() => ({ results: [] }));
  for (const r of results) taken.add(new Date(r.scheduled_at).toISOString());
  const floor = new Date(from.getTime() + 60_000); // minimal 1 menit dari sekarang
  for (let addDays = 0; addDays < 60; addDays++) {
    const base = zonedParts(new Date(floor.getTime() + addDays * 86400000), listed.timezone);
    for (const t of listed.data) {
      const slot = zonedTimeToUtc(base, t.time, listed.timezone);
      if (slot > floor && !taken.has(slot.toISOString())) {
        return {
          workspace_id: listed.workspace_id, timezone: listed.timezone,
          label: t.label, time: t.time, scheduled_at: slot.toISOString(),
          posting_times: listed.data,
        };
      }
    }
  }
  throw fail(409, 'queue_full', 'Antrean jam posting penuh 60 hari ke depan');
}

// --- Ganti kata sandi akun email ---
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${b64(salt)}$${b64(new Uint8Array(bits))}`;
}
async function verifyPassword(password, stored) {
  try {
    const [scheme, iter, saltB64, hashB64] = String(stored || '').split('$');
    if (scheme !== 'pbkdf2-sha256' || !iter || !saltB64 || !hashB64) return false;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saltB64), iterations: Number(iter) }, key, 256);
    const got = new Uint8Array(bits); const want = unb64(hashB64);
    if (got.length !== want.length) return false;
    let diff = 0; for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
    return diff === 0;
  } catch { return false; }
}

// Mengganti kata sandi mengeluarkan sesi di perangkat lain (sesi ini tetap).
export async function changePassword(env, userId, { current_password, new_password, confirm_password } = {}, keepSessionId = null) {
  await ensureProfileSchema(env);
  const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(userId).first();
  if (!row) throw fail(404, 'user_not_found', 'User tidak ditemukan');
  if (!row.password_hash) throw fail(400, 'no_password', 'Akun ini masuk lewat Google dan belum punya kata sandi');
  const next = String(new_password || '');
  if (next.length < 8) throw fail(400, 'weak_password', 'Kata sandi baru minimal 8 karakter');
  if (confirm_password !== undefined && String(confirm_password) !== next) {
    throw fail(400, 'password_mismatch', 'Konfirmasi kata sandi tidak sama');
  }
  if (!(await verifyPassword(String(current_password || ''), row.password_hash))) {
    throw fail(401, 'wrong_current_password', 'Kata sandi saat ini salah');
  }
  await ensureAccountSecuritySchema(env);
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, user_id TEXT)').run().catch(() => {});
  const nextHash = await hashPassword(next);
  const revoke = env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?
    AND (? IS NULL OR id != ?) AND EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ?)`)
    .bind(userId, keepSessionId, keepSessionId, userId, row.password_hash);
  const [del, , changed] = await env.DB.batch([
    revoke,
    env.DB.prepare(`DELETE FROM api_keys WHERE user_id = ?
      AND EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ?)`)
      .bind(userId, userId, row.password_hash),
    env.DB.prepare(`UPDATE users SET password_hash = ?, updated_at = ?, reset_token_hash = NULL,
      reset_token_expires_at = NULL, reset_token_issued_at = NULL WHERE id = ? AND password_hash = ?`)
      .bind(nextHash, nowIso(), userId, row.password_hash)
  ]);
  if (changed.meta?.changes !== 1) throw fail(409, 'password_conflict', 'Kata sandi berubah. Masuk kembali.');
  return { ok: true, other_sessions_revoked: del.meta?.changes || 0, api_keys_revoked: true };
}

export { ensureMainWorkspace };
