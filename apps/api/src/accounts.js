import { resourceAllowed } from './tenant-access.js';
import { publishingAccess, expiryMs } from './platform-permissions.js';
// Backend akun sosial terhubung: daftar asli dari destinations+connections,
// status token, batas akun per paket, dan putuskan akun. UI di account-views.
import { ensureWorkspaceSchema, ensureMainWorkspace } from './workspaces.js';
import { accessibleWorkspaces } from './workspace-members.js';
import { ensureTikTokBusinessSchema, tiktokBusinessStatus } from './tiktok-business.js';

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
    ['destinations', 'plan_suspended', 'INTEGER NOT NULL DEFAULT 0'],
    ['destinations', 'plan_activated_at', 'TEXT'],
    ['connections', 'open_id', 'TEXT'], ['connections', 'external_id', 'TEXT'], ['connections', 'user_id', 'TEXT'],
    ['connections', 'workspace_id', 'TEXT'], ['connections', 'updated_at', 'TEXT'],
    ['users', 'plan', 'TEXT'], ['users', 'plan_expires_at', 'TEXT'],
    ['users', 'is_admin', 'INTEGER DEFAULT 0'], ['users', 'trial_ends_at', 'TEXT'],
    ['users', 'status', "TEXT NOT NULL DEFAULT 'active'"],
  ]) {
    try { await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`).run(); } catch (e) {}
  }
  await claimLegacyRows(env).catch(() => {});
}

// Baris legacy = destination/connection pra-launch tanpa pemilik
// (user_id dan workspace_id sama-sama kosong). Hanya user paling awal
// (pemilik asli pra-launch) yang boleh melihat/memutusnya.
export const isLegacyRow = (row) => !!row && !row.user_id && !row.workspace_id;

// Id user paling awal terdaftar, atau null bila tabel users belum ada/kosong.
export async function legacyOwnerId(env) {
  const row = await env.DB.prepare(
    `SELECT id FROM users
      ORDER BY (created_at IS NULL OR created_at = ''), created_at ASC, rowid ASC LIMIT 1`
  ).first().catch(() => null);
  return row?.id || null;
}

// Boleh diakses user ini? Miliknya langsung, di workspace yang bisa dia
// akses, atau legacy dan dia user paling awal. Berlaku untuk destination,
// connection, dan post (sama-sama punya user_id/workspace_id).
export function canAccessDestination(row, userId, workspaceIds = [], legacyOwner = null) {
  if (!row || !userId) return false;
  if (row.workspace_id) return workspaceIds.includes(row.workspace_id);
  if (row.user_id && row.user_id === userId) return true;
  return isLegacyRow(row) && !!legacyOwner && userId === legacyOwner;
}

// Klaim baris legacy ke user paling awal + workspace default-nya, idempoten
// (UPDATE hanya menyentuh baris yang masih legacy). Aman: bila sudah ada
// user kedua, hanya baris legacy yang dibuat sebelum user kedua terdaftar
// yang diklaim; sisanya tetap legacy dan hanya terlihat user paling awal.
async function claimLegacyRows(env) {
  const legacyWhere = "(user_id IS NULL OR user_id = '') AND (workspace_id IS NULL OR workspace_id = '')";
  const has = await env.DB.prepare(
    `SELECT EXISTS(SELECT 1 FROM destinations WHERE ${legacyWhere}) AS d,
            EXISTS(SELECT 1 FROM connections WHERE ${legacyWhere}) AS c`
  ).first().catch(() => null);
  if (!has || (!has.d && !has.c)) return;
  const { results: users } = await env.DB.prepare(
    `SELECT id, created_at FROM users
      ORDER BY (created_at IS NULL OR created_at = ''), created_at ASC, rowid ASC LIMIT 2`
  ).all().catch(() => ({ results: [] }));
  if (!users?.length) return;
  const [earliest, second] = users;
  if (second && !second.created_at) return; // urutan pendaftaran tak bisa dipastikan
  const workspace = await ensureMainWorkspace(env, earliest.id).catch(() => null);
  if (!workspace?.id) return; // coba lagi di ensure berikutnya, jangan klaim separuh
  for (const table of ['destinations', 'connections']) {
    if (second) {
      await env.DB.prepare(
        `UPDATE ${table} SET user_id = ?, workspace_id = ?
          WHERE ${legacyWhere} AND created_at IS NOT NULL AND created_at <> '' AND created_at < ?`
      ).bind(earliest.id, workspace.id, second.created_at).run().catch(() => {});
    } else {
      await env.DB.prepare(
        `UPDATE ${table} SET user_id = ?, workspace_id = ? WHERE ${legacyWhere}`
      ).bind(earliest.id, workspace.id).run().catch(() => {});
    }
  }
}

// Paket user: trial aktif = Pro Trial (50 akun). Tanpa paket berbayar dan
// trial habis = Gratis (2 akun), sesuai halaman langganan.
export async function planForUser(env, userId) {
  await ensureAccountSchema(env).catch(() => {});
  const row = userId
    ? await env.DB.prepare('SELECT plan, trial_ends_at, plan_expires_at, is_admin, status FROM users WHERE id = ?').bind(userId).first().catch(() => null)
    : null;
  if (Number(row?.is_admin) === 1 && row?.status !== 'disabled') {
    return { plan: 'agency', plan_label: 'Agency · Pemilik permanen', account_limit: PLAN_ACCOUNT_LIMITS.agency, trial_active: false, permanent: true, source: 'owner' };
  }
  const trialActive = !!(row?.trial_ends_at && new Date(row.trial_ends_at).getTime() > Date.now());
  const paid = String(row?.plan || '').toLowerCase();
  // plan_expires_at terisi dan sudah lewat = paket berbayar berakhir
  // (null = tanpa expiry, baris lama). Sama dengan effectivePlan.
  const paidExpired = !!(row?.plan_expires_at && new Date(row.plan_expires_at).getTime() <= Date.now());
  if (PLAN_ACCOUNT_LIMITS[paid] && paid !== 'free' && !paidExpired) {
    return { plan: paid, plan_label: PLAN_LABELS[paid], account_limit: PLAN_ACCOUNT_LIMITS[paid], trial_active: trialActive };
  }
  if (trialActive) return { plan: 'pro_trial', plan_label: 'Pro Trial', account_limit: PLAN_ACCOUNT_LIMITS.pro, trial_active: true };
  return { plan: 'free', plan_label: PLAN_LABELS.free, account_limit: PLAN_ACCOUNT_LIMITS.free, trial_active: false };
}


export function planSuspendedIds(destinations, limit) {
  const rows = [...(destinations || [])];
  if (rows.length <= limit) return new Set();
  rows.sort((a, b) =>
    Number(Boolean(a.plan_suspended)) - Number(Boolean(b.plan_suspended)) ||
    String(b.plan_activated_at || '').localeCompare(String(a.plan_activated_at || '')) ||
    String(a.created_at || '').localeCompare(String(b.created_at || '')) ||
    String(a.id).localeCompare(String(b.id)));
  return new Set(rows.slice(limit).map((row) => row.id));
}

export async function isAccountPlanSuspended(env, destination) {
  if (!destination?.id) return false;
  await ensureAccountSchema(env).catch(() => {});
  const ownerId = destination.user_id || await legacyOwnerId(env);
  if (!ownerId) return false;
  const { results } = await env.DB.prepare(
    'SELECT id, user_id, workspace_id, created_at, plan_suspended, plan_activated_at FROM destinations WHERE user_id = ? OR ((user_id IS NULL OR user_id = \'\') AND (workspace_id IS NULL OR workspace_id = \'\'))'
  ).bind(ownerId).all().catch(() => ({ results: [] }));
  const owned = (results || []).filter((row) => row.user_id === ownerId || isLegacyRow(row));
  const plan = await planForUser(env, ownerId);
  return planSuspendedIds(owned, plan.account_limit).has(destination.id);
}

async function ownedAccountForMove(env, userId, accountId) {
  await ensureAccountSchema(env);
  const dest = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(accountId).first().catch(() => null);
  if (!dest) throw err('Akun tidak ditemukan', 'not_found', 404);
  const ownerId = dest.user_id || (isLegacyRow(dest) ? await legacyOwnerId(env) : null);
  if (!ownerId || ownerId !== userId) throw err('Hanya pemilik akun yang dapat memindahkan atau mengaktifkan akun ini', 'owner_key_required', 403);
  return { dest, ownerId };
}

async function targetProfile(env, userId, profileId) {
  const key = String(profileId || '').trim();
  if (!key) throw err('profile_id wajib diisi', 'invalid_profile', 400);
  if (key === 'main') return ensureMainWorkspace(env, userId);
  const row = await env.DB.prepare(
    'SELECT * FROM workspaces WHERE user_id = ? AND (id = ? OR external_id = ?) ORDER BY (id = ?) DESC LIMIT 1'
  ).bind(userId, key, key, key).first().catch(() => null);
  if (!row) throw err('Profile tujuan tidak ditemukan untuk pemilik ini', 'profile_not_found', 404);
  return row;
}

async function countIfTable(env, sql, binds) {
  const row = await env.DB.prepare(sql).bind(...binds).first().catch(() => null);
  return Number(row?.n || 0);
}

export async function accountMovePreview(env, userId, accountId, profileId = null) {
  const { dest } = await ownedAccountForMove(env, userId, accountId);
  const target = profileId ? await targetProfile(env, userId, profileId) : null;
  const [comments, conversations, automations, postsStaying, scheduledPosts] = await Promise.all([
    countIfTable(env, 'SELECT COUNT(*) AS n FROM engagement_comments WHERE destination_id = ?', [dest.id]),
    countIfTable(env, 'SELECT COUNT(*) AS n FROM engagement_conversations WHERE destination_id = ?', [dest.id]),
    countIfTable(env, 'SELECT COUNT(*) AS n FROM automations WHERE destination_id = ?', [dest.id]),
    countIfTable(env, 'SELECT COUNT(*) AS n FROM deliveries WHERE destination_id = ?', [dest.id]),
    countIfTable(env, "SELECT COUNT(*) AS n FROM deliveries WHERE destination_id = ? AND status IN ('scheduled','retry_wait','sending')", [dest.id]),
  ]);
  return {
    account_id: dest.id, platform: dest.platform,
    from_profile_id: dest.workspace_id || null,
    to_profile_id: target?.id || null,
    comments, conversations, automations,
    card_images_moved: 0, card_images_copied: 0,
    posts_staying: postsStaying, scheduled_posts: scheduledPosts,
    ai_agents: 0, ai_automations: 0,
    can_move: scheduledPosts === 0,
    blocked_reason: scheduledPosts ? 'account_has_scheduled_posts' : null,
  };
}

export async function moveAccount(env, userId, accountId, profileId) {
  const { dest, ownerId } = await ownedAccountForMove(env, userId, accountId);
  const target = await targetProfile(env, userId, profileId);
  const preview = await accountMovePreview(env, userId, accountId, target.id);
  if (!preview.can_move) throw err('Akun masih memiliki post terjadwal; tayangkan atau batalkan dulu', 'account_has_scheduled_posts', 409);
  if (dest.workspace_id === target.id) return { ...preview, moved: false, account: await getAccount(env, userId, dest.id) };
  const stamp = new Date().toISOString();
  const writes = [
    env.DB.prepare('UPDATE destinations SET workspace_id = ?, user_id = ?, updated_at = ? WHERE id = ? AND user_id IS ? AND workspace_id IS ?')
      .bind(target.id, ownerId, stamp, dest.id, dest.user_id ?? null, dest.workspace_id ?? null),
  ];
  for (const table of ['engagement_comments','engagement_conversations','engagement_messages','engagement_syncs','automations','tiktok_business_connections']) {
    const exists = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").bind(table).first().catch(() => null);
    if (exists) writes.push(env.DB.prepare(`UPDATE ${table} SET workspace_id = ? WHERE destination_id = ? AND user_id = ?`)
      .bind(target.id, dest.id, ownerId));
  }
  if (dest.connection_id) {
    const rest = await env.DB.prepare('SELECT COUNT(*) AS n FROM destinations WHERE connection_id = ? AND id <> ?')
      .bind(dest.connection_id, dest.id).first().catch(() => null);
    if (!rest?.n) writes.push(env.DB.prepare('UPDATE connections SET workspace_id = ?, user_id = ?, updated_at = ? WHERE id = ?')
      .bind(target.id, ownerId, stamp, dest.connection_id));
  }
  let results;
  try { results = await env.DB.batch(writes); }
  catch { throw err('Akun berubah saat dipindahkan; periksa lalu coba lagi', 'account_changed', 409); }
  if ((results?.[0]?.meta?.changes ?? 0) !== 1) throw err('Akun berubah saat dipindahkan; periksa lalu coba lagi', 'account_changed', 409);
  return { ...preview, moved: true, account: await getAccount(env, userId, dest.id) };
}

export async function activateAccount(env, userId, accountId, replaceAccountId = null) {
  const { dest, ownerId } = await ownedAccountForMove(env, userId, accountId);
  const plan = await planForUser(env, ownerId);
  const { results } = await env.DB.prepare('SELECT * FROM destinations WHERE user_id = ? OR ((user_id IS NULL OR user_id = \'\') AND (workspace_id IS NULL OR workspace_id = \'\'))')
    .bind(ownerId).all().catch(() => ({ results: [] }));
  const owned = (results || []).filter((row) => row.user_id === ownerId || isLegacyRow(row));
  const suspended = planSuspendedIds(owned, plan.account_limit);
  if (!suspended.has(dest.id)) return { activated: false, already_active: true, account: await getAccount(env, userId, dest.id) };
  let replacement = null;
  if (replaceAccountId) {
    replacement = owned.find((row) => row.id === String(replaceAccountId)) || null;
    if (!replacement || replacement.id === dest.id || suspended.has(replacement.id)) {
      throw err('replace_account_id wajib akun aktif milik pemilik yang sama', 'invalid_replacement_account', 422);
    }
  } else {
    replacement = owned.filter((row) => !suspended.has(row.id))
      .sort((a,b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0] || null;
  }
  if (!replacement) throw err('Tidak ada akun aktif yang dapat diganti', 'account_limit_reached', 409);
  const stamp = new Date().toISOString();
  const results2 = await env.DB.batch([
    env.DB.prepare('UPDATE destinations SET plan_suspended = 1, updated_at = ? WHERE id = ? AND user_id IS ?')
      .bind(stamp, replacement.id, replacement.user_id ?? null),
    env.DB.prepare('UPDATE destinations SET plan_suspended = 0, plan_activated_at = ?, user_id = ?, updated_at = ? WHERE id = ? AND user_id IS ?')
      .bind(stamp, ownerId, stamp, dest.id, dest.user_id ?? null),
  ]);
  if (results2.some((row) => (row?.meta?.changes ?? 0) !== 1)) throw err('Akun berubah saat diaktifkan; periksa lalu coba lagi', 'account_changed', 409);
  return { activated: true, replaced_account_id: replacement.id, account: await getAccount(env, userId, dest.id) };
}

function accountStatus(dest, conn) {
  const ms=expiryMs(conn?.expires_at);
  const expiresAt=ms===null?null:new Date(ms).toISOString();
  const expired = !!(expiresAt && new Date(expiresAt).getTime() <= Date.now());
  if (expired && !conn?.refresh_token) {
    return { status: 'needs_reauth', status_label: 'Perlu hubung ulang', token_expires_at: expiresAt, token_expired: true };
  }
  return { status: 'active', status_label: 'Aktif', token_expires_at: expiresAt, token_expired: expired };
}

// Daftar akun posting milik user (langsung atau lewat workspace yang bisa
// diakses). Destination legacy tanpa pemilik hanya tampil untuk user paling
// awal (legacy:true), bukan semua user; destination milik user/workspace
// lain tidak pernah tampil.
export async function listAccounts(env, user, { platform, page, limit, search, status } = {}) {
  await ensureAccountSchema(env);
  const userId = typeof user === 'string' ? user : user?.id;
  const workspaces = userId ? await accessibleWorkspaces(env, { id: userId }).catch(() => []) : [];
  const wsIds = workspaces.map((w) => w.id);
  const legacyOwner = userId ? await legacyOwnerId(env) : null;
  const { results: dests } = await env.DB.prepare(
    'SELECT * FROM destinations ORDER BY platform, created_at').all().catch(() => ({ results: [] }));
  const mine = (dests || []).filter((d) => canAccessDestination(d, userId, wsIds, legacyOwner));
  const { results: conns } = await env.DB.prepare(
    'SELECT id, platform, scope, expires_at, updated_at, refresh_token IS NOT NULL AND length(refresh_token)>0 AS refresh_token, access_token IS NOT NULL AND length(access_token)>0 AS has_token, created_at, user_id, workspace_id FROM connections ORDER BY created_at DESC')
    .all().catch(() => ({ results: [] }));
  // Status token hanya dari koneksi yang boleh diakses user ini (atau yang
  // memang dipakai destination-nya), bukan koneksi user lain.
  const visibleConnIds = new Set(mine.map((d) => d.connection_id).filter(Boolean));
  const scopedConns = (conns || []).filter((c) =>
    visibleConnIds.has(c.id) || canAccessDestination(c, userId, wsIds, legacyOwner));
  const connById = new Map(scopedConns.map((c) => [c.id, c]));
  await ensureTikTokBusinessSchema(env).catch(() => null);
  const businessRows = (await env.DB.prepare(
    'SELECT destination_id,business_id,scope,expires_at,created_at,updated_at FROM tiktok_business_connections').all().catch(() => ({ results: [] }))).results || [];
  const businessByDestination = new Map(businessRows.map((row) => [row.destination_id, row]));
  const latestByPlatform = new Map();
  for (const c of scopedConns) if (!latestByPlatform.has(c.platform)) latestByPlatform.set(c.platform, c);

  // Publishing permission is separate from quota/account counting.
  const denied=new Map();
  if (mine.length) {
    const rows=await env.DB.prepare("SELECT destination_id,max(updated_at) AS rejected FROM deliveries d WHERE status='needs_reauth' AND destination_id IN (SELECT value FROM json_each(?)) AND NOT EXISTS (SELECT 1 FROM deliveries p WHERE p.destination_id=d.destination_id AND p.status='published' AND coalesce(p.published_at,p.updated_at)>d.updated_at) GROUP BY destination_id").bind(JSON.stringify(mine.map(d=>d.id))).all().catch(()=>null);
    for (const row of rows?.results||[]) denied.set(row.destination_id,row.rejected);
  }
  const planForList = await planForUser(env, userId);
  const ownerGroups = new Map();
  for (const d of dests || []) {
    const owner = d.user_id || (isLegacyRow(d) ? legacyOwner : null);
    if (!owner) continue;
    if (!ownerGroups.has(owner)) ownerGroups.set(owner, []);
    ownerGroups.get(owner).push(d);
  }
  const suspendedIds = new Set();
  for (const [owner, rows] of ownerGroups) {
    const ownerPlan = owner === userId ? planForList : await planForUser(env, owner);
    for (const id of planSuspendedIds(rows, ownerPlan.account_limit)) suspendedIds.add(id);
  }
  let accounts = mine.map((d) => {
    let metadata = null;
    try { metadata = d.metadata ? JSON.parse(d.metadata) : null; } catch (e) {}
    const conn = (d.connection_id && connById.get(d.connection_id)) ||
      latestByPlatform.get(CONNECTION_PLATFORM[d.platform] || d.platform) || null;
    const username = d.username || metadata?.username || null;
    return {
      id: d.id,
      destination_id: d.id,
      name: metadata?.name || d.name || username || d.platform,
      username: username ? (String(username).startsWith('@') ? username : '@' + username) : null,
      platform: d.platform,
      connected_since: d.created_at,
      workspace_id: d.workspace_id || null,
      legacy: !d.user_id && !d.workspace_id,
      picture_url: metadata?.picture_url || metadata?.profile_picture_url || metadata?.avatar_url || null,
      ...(suspendedIds.has(d.id)
        ? { status: 'plan_suspended', status_label: 'Nonaktif karena batas paket', token_expires_at: accountStatus(d, conn).token_expires_at, token_expired: accountStatus(d, conn).token_expired }
        : accountStatus(d, conn)),
      tiktok_business: d.platform === 'tiktok' && resourceAllowed(userId,workspaces,d,'accounts:connect')
        ? { ...tiktokBusinessStatus(env, businessByDestination.get(d.id) || null),
            connect_path: tiktokBusinessStatus(env).configured
              ? `/auth/tiktok-business/start?destination_id=${encodeURIComponent(d.id)}` : null }
        : null,
      plan_suspended: suspendedIds.has(d.id),
      publishing_access:Date.parse(denied.get(d.id))>=Math.max(Date.parse(conn?.created_at)||0,Date.parse(conn?.updated_at)||0)?'reconnect':
        publishingAccess(d,d.connection_id?connById.get(d.connection_id):null),
    };
  });
  // Ringkasan paket selalu dari seluruh akun, bukan hasil filter/halaman.
  const plan = planForList;
  const active = accounts.filter((a) => a.status === 'active').length;
  const summary = {
    active_accounts: active,
    suspended_accounts: accounts.filter((a) => a.plan_suspended).length,
    total_accounts: accounts.length,
    account_limit: plan.account_limit,
    plan: plan.plan,
    plan_label: plan.plan_label,
    trial_active: plan.trial_active,
    permanent: !!plan.permanent,
    plan_source: plan.source || null,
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
  if (summary.total_accounts >= summary.account_limit) {
    throw err(
      `Batas ${summary.account_limit} akun paket ${summary.plan_label} tercapai. Putuskan akun lain atau naik paket.`,
      'account_limit_reached', 403);
  }
}

// Serialisasi pembuatan destination baru per user: cek batas + insert
// adalah dua statement, jadi tanpa lock dua sync bersamaan bisa sama-sama
// melihat sisa satu slot lalu keduanya masuk. Lock baris di D1 dengan
// token + kedaluwarsa; pemegang yang crash tidak mengunci selamanya.
export async function withAccountQuotaLock(env, userId, fn) {
  if (!userId) return fn();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS account_quota_locks (
    user_id TEXT PRIMARY KEY, token TEXT NOT NULL, expires_at TEXT NOT NULL)`).run();
  const token = crypto.randomUUID();
  let acquired = false;
  for (let i = 0; i < 100 && !acquired; i++) {
    const nowMs = Date.now();
    const res = await env.DB.prepare(
      `INSERT INTO account_quota_locks (user_id, token, expires_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET token = excluded.token, expires_at = excluded.expires_at
       WHERE account_quota_locks.expires_at <= ?`
    ).bind(userId, token, new Date(nowMs + 30000).toISOString(), new Date(nowMs).toISOString()).run();
    acquired = (res?.meta?.changes ?? 0) === 1;
    if (!acquired) await new Promise((r) => setTimeout(r, 20));
  }
  if (!acquired) throw err('Pembuatan akun sedang diproses, coba lagi sebentar', 'account_quota_busy', 409);
  try { return await fn(); } finally {
    await env.DB.prepare('DELETE FROM account_quota_locks WHERE user_id = ? AND token = ?')
      .bind(userId, token).run().catch(() => {});
  }
}

// Putuskan akun: hapus destination; koneksi OAuth-nya ikut dihapus hanya
// bila tidak ada destination lain yang memakainya.
async function removeUnusedConnection(db,id) {
  if (!id) return false;
  const result=await db.prepare(`DELETE FROM connections WHERE id=?
    AND NOT EXISTS(SELECT 1 FROM destinations WHERE connection_id=connections.id)`).bind(id).run();
  return result.meta?.changes===1;
}
function localDisconnect(removed) {
  return {connection_removed:removed,platform_revoked:false,
    next_step:'Untuk mencabut izin aplikasi, buka pengaturan akses aplikasi di platform asal.'};
}

export async function disconnectAccount(env, user, accountId) {
  await ensureAccountSchema(env);
  if (!accountId) throw err('id akun wajib diisi', 'invalid_id', 400);
  const userId = typeof user === 'string' ? user : user?.id;
  const workspaces = userId ? await accessibleWorkspaces(env, { id: userId }).catch(() => []) : [];
  const wsIds = workspaces.map((w) => w.id);
  const legacyOwner = userId ? await legacyOwnerId(env) : null;
  const dest = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(accountId).first().catch(() => null);
  if (!dest) {
    // Id koneksi lama: putuskan hanya bila koneksinya milik user ini,
    // di workspace yang bisa dia akses, atau legacy milik user paling awal.
    const conn = await env.DB.prepare('SELECT id, user_id, workspace_id FROM connections WHERE id = ?').bind(accountId).first().catch(() => null);
    if (!conn) throw err('Akun tidak ditemukan', 'not_found', 404);
    if (!canAccessDestination(conn, userId, wsIds, legacyOwner)) throw err('Akun ini milik user lain', 'forbidden', 403);
    // Hanya destination yang bisa diakses user ini yang ikut terhapus;
    // koneksi dipertahankan bila masih dipakai destination user lain.
    const { results: linked } = await env.DB.prepare(
      'SELECT id, user_id, workspace_id FROM destinations WHERE connection_id = ?'
    ).bind(accountId).all();
    const mineLinked = (linked || []).filter((d) => canAccessDestination(d, userId, wsIds, legacyOwner));
    for (const d of mineLinked) {
      await env.DB.prepare('DELETE FROM destinations WHERE id = ?').bind(d.id).run();
    }
    return { ok:true, disconnected:accountId, kind:'connection',
      ...localDisconnect(await removeUnusedConnection(env.DB,accountId)) };
  }
  if (!canAccessDestination(dest, userId, wsIds, legacyOwner)) throw err('Akun ini milik user lain', 'forbidden', 403);
  await ensureTikTokBusinessSchema(env).catch(() => null);
  await env.DB.prepare('DELETE FROM tiktok_business_connections WHERE destination_id = ?').bind(dest.id).run().catch(() => {});
  await env.DB.prepare('DELETE FROM destinations WHERE id = ?').bind(dest.id).run();
  return { ok:true, disconnected:dest.id, platform:dest.platform,
    ...localDisconnect(await removeUnusedConnection(env.DB,dest.connection_id)) };
}

// Satu akun terhubung berdasarkan id destination, hanya bila pemanggil
// memang boleh mengaksesnya (aturan yang sama dengan listAccounts).
export async function getAccount(env, userId, accountId) {
  for (let page = 1; page <= 3; page++) {
    const listed = await listAccounts(env, userId, { page, limit: 100 });
    const found = listed.data.find((a) => a.id === accountId);
    if (found) return found;
    if (page >= listed.total_pages) break;
  }
  return null;
}
