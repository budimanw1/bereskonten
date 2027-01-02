import { listAccounts } from './accounts.js';
import { tokenEncryptionKeyValid } from '../../../packages/shared/src/security.js';
import { linkedinConfigured } from './linkedin.js';
import { pinterestConfigured } from './pinterest.js';
import { xConfigured } from './x.js';
import { discordConfigured } from './discord.js';
import { callbackCleanup } from '../../../packages/ui/src/callback-cleanup.js';
// Backend Connect with a link: pemilik workspace membuat tautan sambung,
// klien menyambungkan akun platformnya tanpa login BeresKonten, dan akun itu
// tersimpan sebagai destination milik pemilik/workspace pembuat tautan.
import { ensureWorkspaceSchema, ensureMainWorkspace } from './workspaces.js';
import { tokens, accessibility, wordmarkStyles, publicBrand, escapeUI } from '../../../packages/ui/src/ui-system.js';

export const CONNECT_PLATFORMS = {
  meta: { label: 'Facebook / Instagram (Meta)', start: '/auth/meta/start' },
  threads: { label: 'Threads', start: '/auth/threads/start' },
  tiktok: { label: 'TikTok', start: '/auth/tiktok/start' },
  youtube: { label: 'YouTube', start: '/auth/youtube/start' },
  linkedin: { label: 'LinkedIn', start: '/auth/linkedin/start' },
  pinterest: { label: 'Pinterest', start: '/auth/pinterest/start' },
  x: { label: 'X', start: '/auth/x/start' },
  telegram: { label: 'Telegram', start: '/auth/telegram/start' },
  discord: { label: 'Discord', start: '/auth/discord/start' },
};
const ALIASES = { facebook: 'meta', instagram: 'meta', fb: 'meta', ig: 'meta' };

export function normalizeConnectPlatform(value) {
  const p = String(value || '').trim().toLowerCase();
  const canonical = ALIASES[p] || p;
  return Object.hasOwn(CONNECT_PLATFORMS,canonical) ? canonical : null;
}

function nowIso() { return new Date().toISOString(); }
function err(message, code, status) { const e = new Error(message); e.code = code; e.status = status; return e; }

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function randomToken() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function addColumn(env, table, column, definition) {
  const { results } = await env.DB.prepare(`PRAGMA table_info(${table})`).all().catch(() => ({ results: [] }));
  if (results.length && !results.some((row) => row.name === column)) {
    await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run().catch(() => {});
  }
}

export async function ensureConnectLinkSchema(env) {
  await ensureWorkspaceSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS connect_links (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    owner_user_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    label TEXT,
    token_hash TEXT NOT NULL UNIQUE,
    single_use INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'pending',
    use_count INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    revoked_at TEXT,
    created_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_connect_links_owner ON connect_links(owner_user_id, created_at)').run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS connect_link_attempts (
    id TEXT PRIMARY KEY,
    connect_link_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'started',
    expires_at TEXT NOT NULL,
    completed_at TEXT,
    created_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_connect_attempts_link ON connect_link_attempts(connect_link_id, status)').run();
  await addColumn(env, 'connect_links', 'active_attempt_id', 'TEXT');
  await addColumn(env, 'connect_links', 'active_attempt_expires_at', 'TEXT');
  await addColumn(env, 'connect_links', 'redirect_url', 'TEXT');
  await addColumn(env, 'connect_links', 'state', 'TEXT');
  await addColumn(env, 'connect_links', 'headless', 'INTEGER NOT NULL DEFAULT 0');
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS connect_redirect_origins (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, origin TEXT NOT NULL, created_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_connect_redirect_origins_user_origin ON connect_redirect_origins(user_id, origin)').run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS connect_settings (
    user_id TEXT PRIMARY KEY, brand_name TEXT, updated_at TEXT NOT NULL
  )`).run();
  // Relasi koneksi/destination ke pemilik, workspace, dan tautan asalnya.
  const tables = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('connections','destinations')").all().catch(() => ({ results: [] }));
  const names = new Set((tables.results || []).map((r) => r.name));
  if (names.has('connections')) {
    // Kolom inti callback juga ditambal: tabel warisan minimal tidak boleh
    // membuat INSERT koneksi gagal generik setelah otorisasi selesai.
    await addColumn(env, 'connections', 'platform', 'TEXT');
    await addColumn(env, 'connections', 'access_token', 'TEXT');
    await addColumn(env, 'connections', 'refresh_token', 'TEXT');
    await addColumn(env, 'connections', 'expires_at', 'TEXT');
    await addColumn(env, 'connections', 'created_at', 'TEXT');
    await addColumn(env, 'connections', 'user_id', 'TEXT');
    await addColumn(env, 'connections', 'workspace_id', 'TEXT');
    await addColumn(env, 'connections', 'connect_link_id', 'TEXT');
    await addColumn(env, 'connections', 'updated_at', 'TEXT');
    await addColumn(env, 'connections', 'external_id', 'TEXT');
    await addColumn(env, 'connections', 'open_id', 'TEXT');
    await addColumn(env, 'connections', 'scope', 'TEXT');
  }
  if (names.has('destinations')) {
    await addColumn(env, 'destinations', 'user_id', 'TEXT');
    await addColumn(env, 'destinations', 'workspace_id', 'TEXT');
    await addColumn(env, 'destinations', 'connection_id', 'TEXT');
    await addColumn(env, 'destinations', 'metadata', 'TEXT');
  }
}

function publicLink(row, origin) {
  const expired = row.status === 'pending' && Date.parse(row.expires_at) <= Date.now();
  return {
    id: row.id,
    workspace_id: row.workspace_id,
    workspace_name: row.workspace_name || undefined,
    platform: row.platform,
    label: row.label || null,
    single_use: Boolean(row.single_use),
    status: expired ? 'expired' : row.status,
    use_count: Number(row.use_count || 0),
    expires_at: row.expires_at,
    used_at: row.used_at || null,
    revoked_at: row.revoked_at || null,
    redirect_url: row.redirect_url || null,
    state: row.state || null,
    created_at: row.created_at,
    ...(row.headless ? { headless:true } : {}),
    ...(origin && row.token ? { connect_url: `${origin}/connect/${row.token}${row.headless ? "/start" : ""}` } : {}),
  };
}

async function ownedWorkspace(env, ownerUserId, workspaceId) {
  if (!workspaceId || workspaceId === 'main') return ensureMainWorkspace(env, ownerUserId);
  await ensureWorkspaceSchema(env);
  const ws = await env.DB.prepare('SELECT * FROM workspaces WHERE id = ? AND user_id = ?').bind(workspaceId, ownerUserId).first();
  if (!ws) throw err('Workspace tidak ditemukan atau bukan milikmu', 'workspace_not_found', 404);
  return ws;
}

export async function createConnectLink(env, ownerUserId, input = {}, origin = '') {
  if (input.headless) throw err('Gunakan connect-links pada profil Agency.', 'profile_required', 400);
  const platform = normalizeConnectPlatform(input.platform);
  if (!platform) throw err('platform harus salah satu: meta (facebook/instagram), threads, tiktok, youtube, linkedin, pinterest, x, telegram, discord', 'invalid_platform', 400);
  const ws = await ownedWorkspace(env, ownerUserId, input.workspace_id || input.workspaceId);
  await ensureConnectLinkSchema(env);
  const redirectUrl = input.redirect_url
    ? await assertRedirectAllowed(env, ownerUserId, input.redirect_url) : null;
  const prepared = await prepareLink(env,ownerUserId,ws,platform,input,origin,redirectUrl,false);
  await prepared.statement.run();
  return prepared.link;
}

async function prepareLink(env,ownerUserId,ws,platform,input,origin,redirectUrl,headless) {
  let state = null;
  if (input.state !== undefined && input.state !== null && input.state !== '') {
    state = String(input.state);
    if (state.length > 512 || /[\u0000-\u001f\u007f]/.test(state)) {
      throw err('state maksimal 512 karakter tanpa karakter kontrol', 'invalid_state', 400);
    }
  }
  let expiresAt;
  if (input.expires_minutes !== undefined) {
    const minutes = Number(input.expires_minutes);
    if (!Number.isFinite(minutes) || minutes < 5 || minutes > 43200) {
      throw err('expires_minutes harus 5-43200', 'invalid_expires_minutes', 400);
    }
    expiresAt = new Date(Date.now() + minutes * 60000).toISOString();
  } else if (input.expires_at) {
    const t = Date.parse(input.expires_at);
    if (Number.isNaN(t) || t <= Date.now()) throw err('expires_at harus tanggal ISO di masa depan', 'invalid_expires_at', 400);
    if (t > Date.now() + 30 * 86400000) throw err('expires_at maksimal 30 hari dari sekarang', 'invalid_expires_at', 400);
    expiresAt = new Date(t).toISOString();
  } else {
    const hours = input.expires_hours === undefined ? 72 : Number(input.expires_hours);
    if (!Number.isFinite(hours) || hours < 1 || hours > 720) throw err('expires_hours harus 1-720 (bawaan 72)', 'invalid_expires_hours', 400);
    expiresAt = new Date(Date.now() + hours * 3600000).toISOString();
  }
  const singleUse = input.single_use === undefined
    ? (input.reusable === undefined ? true : !input.reusable)
    : Boolean(input.single_use);
  const label = String(input.label || '').trim().slice(0, 80) || null;
  const token = randomToken();
  const row = {
    id: crypto.randomUUID(), workspace_id: ws.id, owner_user_id: ownerUserId, platform, label,
    single_use: singleUse ? 1 : 0, status: 'pending', use_count: 0,
    expires_at: expiresAt, used_at: null, revoked_at: null, created_at: nowIso(), token,
    redirect_url: redirectUrl, state, headless,
    workspace_name: ws.name,
  };
  const statement = env.DB.prepare(`INSERT INTO connect_links
    (id, workspace_id, owner_user_id, platform, label, token_hash, single_use, status, use_count, expires_at, created_at, redirect_url, state, headless)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?, ?, ?)`)
    .bind(row.id, row.workspace_id, ownerUserId, platform, label, await sha256Hex(token), row.single_use, expiresAt, row.created_at, redirectUrl, state, headless ? 1 : 0);
  return { statement, link:publicLink(row,origin) };
}

export async function listConnectLinks(env, ownerUserId) {
  await ensureConnectLinkSchema(env);
  const { results } = await env.DB.prepare(
    `SELECT c.*, w.name AS workspace_name FROM connect_links c
       LEFT JOIN workspaces w ON w.id = c.workspace_id
      WHERE c.owner_user_id = ? ORDER BY c.created_at DESC LIMIT 100`
  ).bind(ownerUserId).all();
  return results.map((row) => publicLink(row));
}

export async function revokeConnectLink(env, ownerUserId, id) {
  await ensureConnectLinkSchema(env);
  const row = await env.DB.prepare('SELECT * FROM connect_links WHERE id = ? AND owner_user_id = ?').bind(id, ownerUserId).first();
  if (!row) throw err('Tautan sambung tidak ditemukan', 'connect_link_not_found', 404);
  if (row.status === 'completing') {
    await env.DB.prepare("UPDATE connect_links SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ? AND status = 'completing'").bind(nowIso(), id).run().catch(() => {});
    const fresh = await env.DB.prepare('SELECT * FROM connect_links WHERE id = ?').bind(id).first().catch(() => null);
    if (fresh) Object.assign(row, fresh);
  } else if (row.status === 'pending') {
    const res = await env.DB.prepare(
      "UPDATE connect_links SET status = 'revoked', revoked_at = ?, active_attempt_id = NULL, active_attempt_expires_at = NULL WHERE id = ? AND status = 'pending'"
    ).bind(nowIso(), id).run();
    if ((res?.meta?.changes ?? 0) === 1) {
      await env.DB.prepare("UPDATE connect_link_attempts SET status = 'revoked' WHERE connect_link_id = ? AND status = 'started'").bind(id).run().catch(() => {});
      row.status = 'revoked'; row.revoked_at = nowIso();
    } else {
      const fresh = await env.DB.prepare('SELECT * FROM connect_links WHERE id = ?').bind(id).first().catch(() => null);
      if (fresh) Object.assign(row, fresh);
    }
  }
  return publicLink(row);
}

// Ambil tautan dari token mentah dan nilai kelayakannya. Mengembalikan
// { link } atau { error: pesan jelas untuk klien }.
export async function resolveConnectToken(env, token) {
  if (!token || !/^[a-f0-9]{32,128}$/i.test(token)) return { error: 'Tautan sambung tidak valid. Minta tautan baru ke pengelola akunmu.' };
  await ensureConnectLinkSchema(env);
  const row = await env.DB.prepare(
    `SELECT c.*, w.name AS workspace_name, s.brand_name AS brand_name FROM connect_links c
       LEFT JOIN workspaces w ON w.id = c.workspace_id
       LEFT JOIN connect_settings s ON s.user_id = c.owner_user_id WHERE c.token_hash = ?`
  ).bind(await sha256Hex(token)).first();
  if (!row) return { error: 'Tautan sambung tidak ditemukan. Minta tautan baru ke pengelola akunmu.' };
  if (row.status === 'revoked') return { error: 'Tautan sambung ini sudah dicabut oleh pengelola akun. Minta tautan baru.' };
  if (row.status === 'used') return { error: 'Tautan sambung ini sudah dipakai. Minta tautan baru ke pengelola akunmu.' };
  if (row.status === 'completing') {
    const leaseEnd = row.active_attempt_expires_at ? Date.parse(row.active_attempt_expires_at) : NaN;
    if (!Number.isFinite(leaseEnd) || leaseEnd > Date.now()) return { error: 'Tautan ini sedang menyelesaikan penyambungan akun. Tunggu sebentar.' };
    const rec = await env.DB.prepare("UPDATE connect_links SET status='pending',active_attempt_id=NULL,active_attempt_expires_at=NULL WHERE id=? AND status='completing' AND active_attempt_expires_at<=?").bind(row.id, nowIso()).run().catch(()=>null);
    if ((rec?.meta?.changes ?? 0) !== 1) return { error: 'Tautan ini sedang menyelesaikan penyambungan akun. Tunggu sebentar.' };
    await env.DB.prepare("UPDATE connect_link_attempts SET status='failed',completed_at=? WHERE connect_link_id=? AND status='completing'").bind(nowIso(), row.id).run().catch(()=>{});
    row.status = 'pending'; row.active_attempt_id = null; row.active_attempt_expires_at = null;
  }
  if (Date.parse(row.expires_at) <= Date.now()) {
    await env.DB.prepare("UPDATE connect_links SET status = 'expired' WHERE id = ? AND status = 'pending'").bind(row.id).run().catch(() => {});
    return { error: 'Tautan sambung ini sudah kedaluwarsa. Minta tautan baru ke pengelola akunmu.' };
  }
  return { link: row };
}

// Mulai satu percobaan OAuth dari tautan. Tautan sekali pakai hanya boleh
// punya satu percobaan aktif: klaimnya satu UPDATE bersyarat pada baris
// tautan, jadi dua klien bersamaan tidak sama-sama lolos cek-then-insert.
export async function startConnectAttempt(env, token) {
  const { link, error } = await resolveConnectToken(env, token);
  if (error) return { error };
  if (link.headless) {
    try {
      await requireAgency(env,link.owner_user_id,link.workspace_id);
      await assertRedirectAllowed(env,link.owner_user_id,link.redirect_url);
      if (!configured(env,link.platform)) throw err('Platform belum tersedia.','platform_unavailable',422);
    } catch {
      return { error:'Sambungan tidak tersedia. Minta pengelola memeriksa paket, kapasitas akun, platform, dan origin tujuan.' };
    }
  }
  const attempt = {
    id: crypto.randomUUID(), connect_link_id: link.id, platform: link.platform,
    expires_at: new Date(Date.now() + 30 * 60000).toISOString(), created_at: nowIso(),
  };
  if (link.single_use) {
    const claim = await env.DB.prepare(
      `UPDATE connect_links SET active_attempt_id = ?, active_attempt_expires_at = ?
        WHERE id = ? AND status = 'pending' AND expires_at > ?
          AND (active_attempt_id IS NULL OR active_attempt_expires_at IS NULL
               OR active_attempt_expires_at <= ?)`
    ).bind(attempt.id, attempt.expires_at, link.id, nowIso(), nowIso()).run();
    if ((claim?.meta?.changes ?? 0) !== 1) {
      return { error: 'Tautan ini sedang dipakai menyambungkan akun. Selesaikan proses itu dulu, atau tunggu beberapa menit lalu coba lagi.' };
    }
  }
  try {
    await env.DB.prepare(`INSERT INTO connect_link_attempts (id, connect_link_id, platform, status, expires_at, created_at)
      VALUES (?, ?, ?, 'started', ?, ?)`)
      .bind(attempt.id, attempt.connect_link_id, attempt.platform, attempt.expires_at, attempt.created_at).run();
  } catch (e) {
    if (link.single_use) {
      await env.DB.prepare(
        'UPDATE connect_links SET active_attempt_id = NULL, active_attempt_expires_at = NULL WHERE id = ? AND active_attempt_id = ?'
      ).bind(link.id, attempt.id).run().catch(() => {});
    }
    throw e;
  }
  return { link, attempt };
}

// Konteks connect-link untuk callback OAuth, dari state bkcl_<attemptId>
// Cookie saja tidak boleh mengalihkan koneksi dasbor ke workspace lain.
export async function connectContext(env, request, url, platform) {
  const state = url.searchParams.get('state') || '';
  if (!state.startsWith('bkcl_')) return null;
  const cookie = (request.headers.get('cookie') || '').match(/(?:^|;\s*)bk_connect=([0-9a-f-]{36})(?:;|$)/)?.[1];
  const attemptId = state.slice(5);
  if (!cookie || cookie !== attemptId) return { invalid: true };
  await ensureConnectLinkSchema(env);
  const row = await env.DB.prepare(
    `SELECT a.id AS attempt_id, a.status AS attempt_status, a.expires_at AS attempt_expires_at,
            c.id, c.workspace_id, c.owner_user_id, c.platform, c.single_use, c.status, c.expires_at, c.active_attempt_id, c.redirect_url, c.state, c.headless
       FROM connect_link_attempts a JOIN connect_links c ON c.id = a.connect_link_id
      WHERE a.id = ?`
  ).bind(attemptId).first().catch(() => null);
  if (!row || row.platform !== platform) return { invalid: true };
  if (row.single_use && row.active_attempt_id !== attemptId) return { invalid: true };
  if (row.attempt_status !== 'started' || Date.parse(row.attempt_expires_at) <= Date.now()) return { invalid: true };
  if (row.status !== 'pending' || Date.parse(row.expires_at) <= Date.now()) return { invalid: true };
  return {
    attemptId: row.attempt_id, linkId: row.id, ownerUserId: row.owner_user_id,
    workspaceId: row.workspace_id, platform: row.platform, singleUse: Boolean(row.single_use),
    redirectUrl: row.redirect_url || null, state: row.state ?? null, headless:Boolean(row.headless),
  };
}

export async function claimConnectAttempt(env, ctx) {
  if (!ctx || ctx.invalid) return false;
  if (ctx.headless) {
    try {
      await requireAgency(env,ctx.ownerUserId,ctx.workspaceId);
      await assertRedirectAllowed(env,ctx.ownerUserId,ctx.redirectUrl);
    } catch { return false; }
  }
  await ensureConnectLinkSchema(env);
  const stamp = nowIso();
  const [link, attempt] = await env.DB.batch([
    env.DB.prepare(`UPDATE connect_links SET status = 'completing', active_attempt_id = ?, active_attempt_expires_at = (SELECT expires_at FROM connect_link_attempts WHERE id = ?)
      WHERE id = ? AND status = 'pending' AND expires_at > ? AND platform = ?
        AND (single_use = 0 OR active_attempt_id = ?)
        AND EXISTS (SELECT 1 FROM connect_link_attempts
          WHERE id = ? AND connect_link_id = connect_links.id
            AND status = 'started' AND expires_at > ?)`)
      .bind(ctx.attemptId, ctx.attemptId, ctx.linkId, stamp, ctx.platform, ctx.attemptId, ctx.attemptId, stamp),
    env.DB.prepare(`UPDATE connect_link_attempts SET status = 'completing'
      WHERE id = ? AND status = 'started' AND expires_at > ?
        AND EXISTS (SELECT 1 FROM connect_links
          WHERE id = connect_link_attempts.connect_link_id AND status = 'completing')`)
      .bind(ctx.attemptId, stamp),
  ]);
  return link?.meta?.changes === 1 && attempt?.meta?.changes === 1;
}
export async function completeConnectAttempt(env, ctx) {
  if (!ctx || ctx.invalid) return false;
  const stamp = nowIso();
  const [attempt, link] = await env.DB.batch([
    env.DB.prepare(`UPDATE connect_link_attempts SET status = 'completed', completed_at = ?
      WHERE id = ? AND status = 'completing'
        AND EXISTS (SELECT 1 FROM connect_links
          WHERE id = connect_link_attempts.connect_link_id AND status = 'completing')`).bind(stamp, ctx.attemptId),
    ctx.singleUse
      ? env.DB.prepare(`UPDATE connect_links SET status = 'used', use_count = use_count + 1, used_at = ?,
           active_attempt_id = NULL, active_attempt_expires_at = NULL
          WHERE id = ? AND status = 'completing' AND active_attempt_id = ?`).bind(stamp, ctx.linkId, ctx.attemptId)
      : env.DB.prepare(`UPDATE connect_links SET status = CASE WHEN revoked_at IS NOT NULL THEN 'revoked' ELSE 'pending' END, use_count = use_count + 1, used_at = ?, active_attempt_id = NULL, active_attempt_expires_at = NULL
          WHERE id = ? AND status = 'completing' AND active_attempt_id = ?`).bind(stamp, ctx.linkId, ctx.attemptId),
  ]).catch(() => [null, null]);
  return attempt?.meta?.changes === 1 && link?.meta?.changes === 1;
}

export async function failConnectAttempt(env, ctx) {
  if (!ctx || ctx.invalid) return;
  await env.DB.batch([
    env.DB.prepare("UPDATE connect_link_attempts SET status = 'failed', completed_at = ? WHERE id = ? AND status IN ('started','completing')").bind(nowIso(), ctx.attemptId),
    env.DB.prepare(`UPDATE connect_links SET status = CASE WHEN revoked_at IS NOT NULL THEN 'revoked' ELSE 'pending' END,
        active_attempt_id = NULL, active_attempt_expires_at = NULL
      WHERE id = ? AND status IN ('pending','completing')
        AND active_attempt_id = ?`).bind(ctx.linkId, ctx.attemptId),
  ]).catch(() => {});
}

export const CONNECT_COOKIE_CLEAR = 'bk_connect=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax';

// Halaman sambung untuk klien: gaya sama dengan halaman callback yang ada.
export function connectPage({ link, token, error, done, destinations = [] } = {}) {
  const platformLabel = link ? CONNECT_PLATFORMS[link.platform].label : 'akun';
  let body;
  if (error) {
    body = `<h1>Tautan tidak bisa dipakai</h1><p role="alert">${escapeUI(error)}</p>`;
  } else if (done) {
    const names = destinations.map((d) => `<li>${escapeUI(d.name || d.username || d.platform)}</li>`).join('');
    body = `<h1>${escapeUI(platformLabel)} berhasil tersambung</h1>
      <p>Terima kasih. Akunmu sudah tersambung ke workspace pengelola dan akan dikelola dari BeresKonten. Halaman ini boleh ditutup.</p>
      ${names ? `<ul>${names}</ul>` : ''}`;
  } else {
    body = `<h1>Sambungkan ${escapeUI(platformLabel)}</h1>
      <p>Kamu diundang${link.brand_name ? ` oleh <strong>${escapeUI(link.brand_name)}</strong>` : ''} menyambungkan akun ${escapeUI(platformLabel)} ke workspace <strong>${escapeUI(link.workspace_name || 'pengelola')}</strong> di BeresKonten. Kamu tidak perlu membuat akun BeresKonten.</p>
      ${link.platform === 'telegram'
        ? '<p>Setelah menekan tombol di bawah, kamu mengisi token bot milikmu sendiri dari BotFather dan @username channel/group. Token disimpan terenkripsi dan bot harus admin channel dengan hak post messages atau anggota group yang boleh mengirim pesan.</p>'
        : `<p>Setelah menekan tombol di bawah, kamu masuk lewat halaman resmi ${escapeUI(platformLabel)} dan memilih akun yang ingin disambungkan. BeresKonten tidak pernah meminta kata sandimu.</p>`}
      ${link.platform === 'x' ? '<p>Posting X berbayar pay-per-use dari kredit app pemilik BeresKonten (estimasi USD 0,015/post tanpa URL, USD 0,20/post berisi URL).</p>' : ''}
      ${link.platform === 'discord' ? '<p>Bot Discord akan diundang ke server yang kamu pilih; kamu butuh izin Manage Server di server itu.</p>' : ''}
      <p><a class="button" href="/connect/${encodeURIComponent(token)}/start">Sambungkan ${escapeUI(platformLabel)}</a></p>
      <p class="muted">Tautan ini ${link.single_use ? 'hanya bisa dipakai sekali dan ' : ''}berlaku sampai ${escapeUI(new Date(link.expires_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }))} WIB. Akses bisa dicabut kapan saja dari pengaturan ${escapeUI(platformLabel)}.</p>`;
  }
  return `<!DOCTYPE html>
<html lang="id"><head>${callbackCleanup}<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer">
<title>Sambungkan akun | BeresKonten</title>
<style>${tokens}${accessibility}${wordmarkStyles}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;font-family:var(--bk-font);background:var(--bk-page);color:var(--bk-navy);line-height:1.6}
.page{width:min(100%,560px);margin:0 auto;padding:40px 20px 28px}
.brand{display:flex;justify-content:center;margin-bottom:28px}
.panel{padding:36px;border:1px solid var(--bk-line);border-radius:24px;background:var(--bk-paper);box-shadow:var(--bk-shadow)}
h1{margin:0 0 14px;font-size:clamp(22px,5vw,28px);letter-spacing:-.6px;line-height:1.3}
p{margin:0 0 14px;color:var(--bk-muted)}strong{color:var(--bk-navy)}
.button{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:12px 22px;border-radius:12px;background:var(--bk-action);color:#fff;font-weight:650;text-decoration:none}
.button:hover{background:var(--bk-hover)}
.muted{font-size:13px}ul{margin:0 0 14px;padding-left:20px;color:var(--bk-muted)}
.footer{margin-top:24px;color:var(--bk-muted);font-size:13px;text-align:center}
</style></head>
<body><div class="page"><header class="brand">${publicBrand}</header>
<main class="panel">${body}</main>
<footer class="footer">BeresKonten · Konten tayang, urusan beres.</footer>
</div></body></html>`;
}

// --- Redirect origin, connect settings, dan redirect selesai ---
// Redirect hanya ke origin yang didaftarkan pemilik API key. Ini mencegah
// connect-link dipakai sebagai open redirect ke situs sembarang.

export function normalizeRedirectOrigin(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch {
    throw err('origin harus URL origin valid, mis. https://app.contoh.id', 'invalid_redirect_origin', 400);
  }
  const isLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalhost)) {
    throw err('origin harus https (http hanya untuk localhost)', 'invalid_redirect_origin', 400);
  }
  if (url.username || url.password || url.search || url.hash
      || (url.pathname && url.pathname !== '/')) {
    throw err('origin hanya scheme, host, dan port tanpa path/query', 'invalid_redirect_origin', 400);
  }
  if (!isLocalhost && (/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname) || url.hostname.endsWith('.local'))) {
    throw err('origin tidak boleh alamat IP atau host lokal', 'invalid_redirect_origin', 400);
  }
  return url.origin;
}

export async function listRedirectOrigins(env, ownerUserId) {
  await ensureConnectLinkSchema(env);
  const { results } = await env.DB.prepare(
    'SELECT id, origin, created_at FROM connect_redirect_origins WHERE user_id = ? ORDER BY created_at ASC LIMIT 20'
  ).bind(ownerUserId).all();
  return results;
}

export async function createRedirectOrigin(env, ownerUserId, input = {}) {
  await ensureConnectLinkSchema(env);
  const origin = normalizeRedirectOrigin(input.origin || input.url);
  const existing = await env.DB.prepare(
    'SELECT id, origin, created_at FROM connect_redirect_origins WHERE user_id = ? AND origin = ?'
  ).bind(ownerUserId, origin).first().catch(() => null);
  if (existing) return { origin: existing, created: false };
  const row = { id: crypto.randomUUID(), origin, created_at: nowIso() };
  const inserted = await env.DB.prepare(
    `INSERT INTO connect_redirect_origins (id, user_id, origin, created_at)
     SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM connect_redirect_origins WHERE user_id = ?) < 20`
  ).bind(row.id, ownerUserId, origin, row.created_at, ownerUserId).run();
  if ((inserted?.meta?.changes ?? 0) !== 1) {
    const raced = await env.DB.prepare(
      'SELECT id, origin, created_at FROM connect_redirect_origins WHERE user_id = ? AND origin = ?'
    ).bind(ownerUserId, origin).first().catch(() => null);
    if (raced) return { origin: raced, created: false };
    throw err('Maksimal 20 redirect origin', 'redirect_origin_limit_reached', 403);
  }
  return { origin: row, created: true };
}

export async function deleteRedirectOrigin(env, ownerUserId, id) {
  await ensureConnectLinkSchema(env);
  const res = await env.DB.prepare(
    'DELETE FROM connect_redirect_origins WHERE id = ? AND user_id = ?'
  ).bind(id, ownerUserId).run();
  if ((res?.meta?.changes ?? 0) !== 1) {
    throw err('Redirect origin tidak ditemukan', 'redirect_origin_not_found', 404);
  }
  return { id, deleted: true };
}

export async function assertRedirectAllowed(env, ownerUserId, redirectUrl) {
  let url;
  try { url = new URL(String(redirectUrl || '').trim()); } catch {
    throw err('redirect_url tidak valid', 'invalid_redirect_url', 400);
  }
  const isLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalhost)) {
    throw err('redirect_url harus https (http hanya untuk localhost)', 'invalid_redirect_url', 400);
  }
  if (url.username || url.password) {
    throw err('redirect_url tidak boleh memuat kredensial', 'invalid_redirect_url', 400);
  }
  await ensureConnectLinkSchema(env);
  const allowed = await env.DB.prepare(
    'SELECT id FROM connect_redirect_origins WHERE user_id = ? AND origin = ?'
  ).bind(ownerUserId, url.origin).first().catch(() => null);
  if (!allowed) {
    throw err('Origin redirect_url belum didaftarkan. Daftarkan dulu lewat POST /v1/connect/redirect-origins.',
      'redirect_origin_not_allowed', 422);
  }
  return url.href;
}

// URL kembali ke aplikasi klien setelah akun tersambung. Origin diperiksa
// ulang saat selesai: origin yang sudah dicabut tidak lagi menerima redirect.
export async function connectRedirectUrl(env, ctx, { platform, destinations = [], outcome = "connected" } = {}) {
  if (!ctx?.redirectUrl || !ctx.ownerUserId) return null;
  let url;
  try { url = new URL(ctx.redirectUrl); } catch { return null; }
  await ensureConnectLinkSchema(env);
  const allowed = await env.DB.prepare(
    'SELECT id FROM connect_redirect_origins WHERE user_id = ? AND origin = ?'
  ).bind(ctx.ownerUserId, url.origin).first().catch(() => null);
  if (!allowed) return null;
  if (ctx.state) url.searchParams.set('state', ctx.state);
  url.searchParams.set('status', outcome);
  if (ctx.headless && outcome !== 'connected') url.searchParams.set('error',outcome==='declined'?'access_denied':'connect_failed');
  url.searchParams.set('platform', platform || ctx.platform || '');
  if (ctx.workspaceId) url.searchParams.set('profile_id', ctx.workspaceId);
  const ids = destinations.map((d) => d?.id).filter(Boolean);
  if (ids.length) url.searchParams.set('account_ids', ids.join(','));
  return url.href;
}

export async function getConnectSettings(env, ownerUserId) {
  await ensureConnectLinkSchema(env);
  const row = await env.DB.prepare(
    'SELECT brand_name, updated_at FROM connect_settings WHERE user_id = ?'
  ).bind(ownerUserId).first().catch(() => null);
  return { brand_name: row?.brand_name || null, updated_at: row?.updated_at || null };
}

export async function updateConnectSettings(env, ownerUserId, input = {}) {
  await ensureConnectLinkSchema(env);
  let brandName = null;
  if (input.brand_name !== undefined && input.brand_name !== null && input.brand_name !== '') {
    brandName = String(input.brand_name).trim().replace(/\s+/g, ' ');
    if (brandName.length < 1 || brandName.length > 80 || /[\u0000-\u001f\u007f]/.test(brandName)) {
      throw err('brand_name wajib 1-80 karakter tanpa karakter kontrol', 'invalid_brand_name', 400);
    }
  }
  const stamp = nowIso();
  await env.DB.prepare(
    `INSERT INTO connect_settings (user_id, brand_name, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET brand_name = excluded.brand_name, updated_at = excluded.updated_at`
  ).bind(ownerUserId, brandName, stamp).run();
  return { brand_name: brandName, updated_at: stamp };
}

function configured(env,platform) {
  switch (platform) {
    case 'meta': return !!env.META_APP_SECRET;
    case 'threads': return !!env.THREADS_APP_SECRET;
    case 'youtube': return !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
    case 'tiktok': return !!((env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY) &&
      (env.TIKTOK_SANDBOX_CLIENT_SECRET || env.TIKTOK_CLIENT_SECRET));
    case 'linkedin': return linkedinConfigured(env);
    case 'pinterest': return pinterestConfigured(env);
    case 'x': return xConfigured(env);
    case 'discord': return discordConfigured(env);
    // Telegram bukan OAuth: connect-link biasa membuka form bot token milik
    // klien, jadi headless Agency tidak diklaim setara OAuth untuk Telegram.
    case 'telegram': return false;
    default: return false;
  }
}

async function requireAgency(env,owner,workspace) {
  const user = await env.DB.prepare(`SELECT u.status FROM users u JOIN workspaces w ON w.user_id=u.id
    WHERE u.id=? AND w.id=?`).bind(owner,workspace).first();
  const summary = user && user.status!=='disabled' ? (await listAccounts(env,owner)).summary : null;
  if (summary?.plan!=='agency') {
    throw err('Headless connect memerlukan paket Agency aktif.','agency_required',403);
  }
  if (!tokenEncryptionKeyValid(env)) throw err('Penyimpanan token belum siap.','token_storage_unavailable',503);
  if (summary.total_accounts>=summary.account_limit) throw err('Batas akun tercapai.','account_limit_reached',403);
}

export async function agencyLinks(env,owner,profile,input,origin) {
  if (input.headless!==true) throw err('headless harus boolean.','invalid_headless',400);
  await requireAgency(env,owner,profile.id);
  if (typeof input.redirect_url!=='string' || !input.redirect_url.trim()) {
    throw err('Daftarkan origin dan isi redirect_url.','redirect_url_required',400);
  }
  if (input.state!=null && (typeof input.state!=='string' || !input.state.length ||
      new URLSearchParams({ state:input.state }).get('state')!==input.state)) {
    throw err('state harus teks yang utuh.','invalid_state',400);
  }
  if (input.redirect_url.length>2048 || /[\\\x00-\x1f]/.test(input.redirect_url)) {
    throw err('Periksa URL tujuan.','invalid_redirect_url',400);
  }
  const redirect = await assertRedirectAllowed(env,owner,input.redirect_url);
  const target = new URL(redirect);
  if (target.protocol!=='https:' || target.hash || ['status','error','account_ids','platform','profile_id','state'].some(k=>target.searchParams.has(k))) {
    throw err('Gunakan HTTPS tanpa fragmen atau parameter hasil sambungan.','invalid_redirect_url',400);
  }
  const requested = input.platforms === undefined ? Object.keys(CONNECT_PLATFORMS) : input.platforms;
  if (!Array.isArray(requested) || !requested.length || requested.length>9 ||
      requested.some(p=>typeof p!=='string' || !/^[a-z_]{1,32}$/i.test(p))) {
    throw err('Pilih 1–9 platform.','invalid_platforms',400);
  }
  const prepared = new Map(), start_urls = Object.create(null), errors = [];
  for (const raw of new Set(requested)) {
    const name = raw.toLowerCase();
    const platform = normalizeConnectPlatform(name==='linkedin_page'?'linkedin':name);
    if (!platform || !configured(env,platform)) {
      errors.push({ platform:name,code:platform==='telegram'?'platform_requires_form':platform?'platform_not_configured':'platform_not_supported' });
      continue;
    }
    if (!prepared.has(platform)) {
      prepared.set(platform,await prepareLink(env,owner,profile,platform,{
        state:input.state,label:profile.name,expires_minutes:30,single_use:true,
      },origin,redirect,true));
    }
    start_urls[name] = prepared.get(platform).link.connect_url;
  }
  if (!prepared.size) throw Object.assign(err('Tidak ada platform yang siap.','platform_not_supported',422),{ details:{ errors } });
  const { brand_name } = await getConnectSettings(env,owner);
  const batch = [...prepared.values()];
  await env.DB.batch(batch.map(item=>item.statement));
  const links = batch.map(item=>item.link);
  return { profile_id:profile.id,external_id:profile.external_id,headless:true,brand_name,
    start_urls,errors,links,expires_at:links[0].expires_at,connect_url:links.length===1?links[0].connect_url:null };
}

// Called only after the provider's state cookie passed validation. Never infer a
// failed connection from an interrupted or ambiguous token exchange.
export async function failedAgencyRedirect(env,request,url,provider) {
  const attempt = url.searchParams.get('state')?.match(/^bkcl_([a-f0-9-]{36})$/)?.[1];
  const cookie = request.headers.get('cookie')?.match(/(?:^|;\s*)bk_connect=([a-f0-9-]{36})(?:;|$)/)?.[1];
  if (!attempt || attempt!==cookie) return null;
  const ctx = await env.DB.prepare(`SELECT c.owner_user_id AS ownerUserId,c.workspace_id AS workspaceId,
    c.redirect_url AS redirectUrl,c.state,c.headless FROM connect_link_attempts a
    JOIN connect_links c ON c.id=a.connect_link_id WHERE a.id=? AND a.platform=? AND a.status='failed'
      AND c.headless=1 AND c.status='pending' AND c.expires_at>? AND c.active_attempt_id IS NULL`)
    .bind(attempt,provider,nowIso()).first();
  if (!ctx) return null;
  return connectRedirectUrl(env,ctx,{ platform:provider,
    outcome:url.searchParams.get('error')==='access_denied'?'declined':'failed' });
}
