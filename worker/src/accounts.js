// Backend akun sosial terhubung: daftar asli dari destinations+connections,
// status token, batas akun per paket, dan putuskan akun. UI di account-views.
import { ensureWorkspaceSchema } from './workspaces.js';
import { accessibleWorkspaces } from './workspace-members.js';

export const PLAN_ACCOUNT_LIMITS = { free: 2, starter: 10, basic: 25, pro: 50, agency: 200 };
const PLAN_LABELS = { free: 'Gratis', starter: 'Starter', basic: 'Basic', pro: 'Pro', agency: 'Agency' };
// Platform destination -> platform koneksi OAuth yang menyimpan tokennya.
const CONNECTION_PLATFORM = { facebook: 'meta', instagram: 'meta' };

const err = (message, code, status) => Object.assign(new Error(message), { code, status });

export async function ensureAccountSchema(env) {
  await ensureWorkspaceSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS destinations (
    id TEXT PRIMARY KEY, platform TEXT, name TEXT, chat_id TEXT, username TEXT,
    created_at TEXT, updated_at TEXT)`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS connections (
    id TEXT PRIMARY KEY, platform TEXT, open_id TEXT, access_token TEXT,
    refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT)`).run();
  for (const [table, col, type] of [
    ['destinations', 'metadata', 'TEXT'], ['destinations', 'user_id', 'TEXT'],
    ['destinations', 'workspace_id', 'TEXT'], ['destinations', 'connection_id', 'TEXT'],
    ['connections', 'external_id', 'TEXT'], ['connections', 'user_id', 'TEXT'],
    ['connections', 'workspace_id', 'TEXT'], ['connections', 'updated_at', 'TEXT'],
    ['users', 'plan', 'TEXT'],
  ]) {
    try { await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`).run(); } catch (e) {}
  }
}

// Paket user: trial aktif = Pro Trial (50 akun). Tanpa paket berbayar dan
// trial habis = Gratis (2 akun), sesuai halaman langganan.
export async function planForUser(env, userId) {
  await ensureAccountSchema(env).catch(() => {});
  const row = userId
    ? await env.DB.prepare('SELECT plan, trial_ends_at FROM users WHERE id = ?').bind(userId).first().catch(() => null)
    : null;
  const trialActive = !!(row?.trial_ends_at && new Date(row.trial_ends_at).getTime() > Date.now());
  const paid = String(row?.plan || '').toLowerCase();
  if (PLAN_ACCOUNT_LIMITS[paid] && paid !== 'free') {
    return { plan: paid, plan_label: PLAN_LABELS[paid], account_limit: PLAN_ACCOUNT_LIMITS[paid], trial_active: trialActive };
  }
  if (trialActive) return { plan: 'pro_trial', plan_label: 'Pro Trial', account_limit: PLAN_ACCOUNT_LIMITS.pro, trial_active: true };
  return { plan: 'free', plan_label: PLAN_LABELS.free, account_limit: PLAN_ACCOUNT_LIMITS.free, trial_active: false };
}

function accountStatus(dest, conn) {
  let expiresAt = conn?.expires_at || null;
  // Sebagian koneksi lama menyimpan epoch milidetik sebagai teks.
  if (expiresAt && /^\d+(\.\d+)?$/.test(String(expiresAt))) {
    const ms = Number(expiresAt);
    expiresAt = new Date(ms > 1e12 ? ms : ms * 1000).toISOString();
  }
  const expired = !!(expiresAt && new Date(expiresAt).getTime() <= Date.now());
  if (expired && !conn?.refresh_token) {
    return { status: 'needs_reauth', status_label: 'Perlu hubung ulang', token_expires_at: expiresAt, token_expired: true };
  }
  return { status: 'active', status_label: 'Aktif', token_expires_at: expiresAt, token_expired: expired };
}

// Daftar akun posting milik user (langsung atau lewat workspace yang bisa
// diakses). Destination lama tanpa pemilik (user_id/workspace_id kosong,
// dari sebelum pengikatan user) tetap ditampilkan dengan legacy:true agar
// akun yang sudah tersambung tidak hilang dari halaman; destination milik
// user/workspace lain tidak pernah tampil.
export async function listAccounts(env, user, { platform, page, limit, search, status } = {}) {
  await ensureAccountSchema(env);
  const userId = typeof user === 'string' ? user : user?.id;
  const workspaces = userId ? await accessibleWorkspaces(env, { id: userId }).catch(() => []) : [];
  const wsIds = workspaces.map((w) => w.id);
  const { results: dests } = await env.DB.prepare(
    'SELECT * FROM destinations ORDER BY platform, created_at').all().catch(() => ({ results: [] }));
  const mine = (dests || []).filter((d) =>
    (userId && d.user_id === userId) ||
    (d.workspace_id && wsIds.includes(d.workspace_id)) ||
    (!d.user_id && !d.workspace_id));
  const { results: conns } = await env.DB.prepare(
    'SELECT id, platform, expires_at, refresh_token, created_at FROM connections ORDER BY created_at DESC')
    .all().catch(() => ({ results: [] }));
  const connById = new Map((conns || []).map((c) => [c.id, c]));
  const latestByPlatform = new Map();
  for (const c of conns || []) if (!latestByPlatform.has(c.platform)) latestByPlatform.set(c.platform, c);

  let accounts = mine.map((d) => {
    let metadata = null;
    try { metadata = d.metadata ? JSON.parse(d.metadata) : null; } catch (e) {}
    const conn = (d.connection_id && connById.get(d.connection_id)) ||
      latestByPlatform.get(CONNECTION_PLATFORM[d.platform] || d.platform) || null;
    const username = d.username || metadata?.username || null;
    return {
      id: d.id,
      destination_id: d.id,
      connection_id: d.connection_id || conn?.id || null,
      name: metadata?.name || d.name || username || d.platform,
      username: username ? (String(username).startsWith('@') ? username : '@' + username) : null,
      platform: d.platform,
      connected_since: d.created_at,
      workspace_id: d.workspace_id || null,
      legacy: !d.user_id && !d.workspace_id,
      picture_url: metadata?.picture_url || metadata?.profile_picture_url || metadata?.avatar_url || null,
      ...accountStatus(d, conn),
    };
  });
  // Ringkasan paket selalu dari seluruh akun, bukan hasil filter/halaman.
  const plan = await planForUser(env, userId);
  const active = accounts.filter((a) => a.status === 'active').length;
  const summary = {
    active_accounts: active,
    total_accounts: accounts.length,
    account_limit: plan.account_limit,
    plan: plan.plan,
    plan_label: plan.plan_label,
    trial_active: plan.trial_active,
    limit_reached: active >= plan.account_limit,
  };

  const platformFilter = String(platform || '').trim().toLowerCase();
  if (platformFilter) {
    accounts = accounts.filter((a) => String(a.platform || '').toLowerCase() === platformFilter);
  }
  const statusFilter = String(status || '').trim().toLowerCase()
    .replace('aktif', 'active').replace('perlu_hubung_ulang', 'needs_reauth');
  if (statusFilter) accounts = accounts.filter((a) => a.status === statusFilter);
  const needle = String(search || '').trim().toLowerCase().replace(/^@/, '');
  if (needle) {
    accounts = accounts.filter((a) =>
      String(a.name || '').toLowerCase().includes(needle) ||
      String(a.username || '').toLowerCase().replace(/^@/, '').includes(needle));
  }

  const pageNum = Math.max(1, Math.floor(Number(page)) || 1);
  const limitNum = Math.min(100, Math.max(1, Math.floor(Number(limit)) || 20));
  const total = accounts.length;
  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const start = (pageNum - 1) * limitNum;
  return {
    data: accounts.slice(start, start + limitNum),
    total,
    page: pageNum,
    limit: limitNum,
    total_pages: totalPages,
    summary,
  };
}

// Tolak akun baru bila batas paket tercapai. Dipakai saat destination baru
// dibuat (sync/OAuth/API); akun yang sudah ada tidak pernah dihapus paksa.
export async function assertAccountLimit(env, userId) {
  if (!userId) return;
  const { summary } = await listAccounts(env, userId);
  if (summary.active_accounts >= summary.account_limit) {
    throw err(
      `Batas ${summary.account_limit} akun aktif paket ${summary.plan_label} tercapai. Putuskan akun lain atau naik paket.`,
      'account_limit_reached', 403);
  }
}

// Putuskan akun: hapus destination; koneksi OAuth-nya ikut dihapus hanya
// bila tidak ada destination lain yang memakainya.
export async function disconnectAccount(env, user, accountId) {
  await ensureAccountSchema(env);
  if (!accountId) throw err('id akun wajib diisi', 'invalid_id', 400);
  const userId = typeof user === 'string' ? user : user?.id;
  const dest = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(accountId).first().catch(() => null);
  if (!dest) {
    // Id koneksi lama: putuskan koneksinya langsung bila milik user/legacy.
    const conn = await env.DB.prepare('SELECT id, user_id FROM connections WHERE id = ?').bind(accountId).first().catch(() => null);
    if (!conn) throw err('Akun tidak ditemukan', 'not_found', 404);
    if (conn.user_id && conn.user_id !== userId) throw err('Akun ini milik user lain', 'forbidden', 403);
    await env.DB.prepare('DELETE FROM destinations WHERE connection_id = ?').bind(accountId).run().catch(() => {});
    await env.DB.prepare('DELETE FROM connections WHERE id = ?').bind(accountId).run();
    return { ok: true, disconnected: accountId, kind: 'connection' };
  }
  const workspaces = userId ? await accessibleWorkspaces(env, { id: userId }).catch(() => []) : [];
  const owned = (userId && dest.user_id === userId) ||
    (dest.workspace_id && workspaces.some((w) => w.id === dest.workspace_id)) ||
    (!dest.user_id && !dest.workspace_id);
  if (!owned) throw err('Akun ini milik user lain', 'forbidden', 403);
  await env.DB.prepare('DELETE FROM destinations WHERE id = ?').bind(dest.id).run();
  let connectionRemoved = false;
  if (dest.connection_id) {
    const rest = await env.DB.prepare('SELECT COUNT(*) AS n FROM destinations WHERE connection_id = ?')
      .bind(dest.connection_id).first().catch(() => null);
    if (!rest?.n) {
      await env.DB.prepare('DELETE FROM connections WHERE id = ?').bind(dest.connection_id).run().catch(() => {});
      connectionRemoved = true;
    }
  }
  return { ok: true, disconnected: dest.id, platform: dest.platform, connection_removed: connectionRemoved };
}
