// Super admin BeresKonten: keamanan tahap 1, database tahap 2, ringkasan,
// endpoint baca tahap 3 (daftar serta detail pengguna), dan aksi tahap 4
// (perpanjang trial, ubah paket, nonaktifkan/aktifkan akun) beserta
// penegakan akun nonaktif dan audit log yang tidak bisa diubah lewat API.
// Hanya super admin dari database: users.is_admin = 1, ditetapkan lewat
// migrasi/database, tidak lewat API, env, atau data kiriman klien.
// Pemeriksaan selalu di backend; role workspace (owner/admin/member) dan
// account_type publik (kreator/freelancer/agency) tidak memberi akses ini.
// Setiap pembacaan dan aksi dicatat ke admin_audit_logs dengan pelaku,
// target, nilai sebelum/sesudah, alasan (wajib untuk aksi), dan waktu.
import { operationsSnapshot } from './operations.js';
import { currentUser } from './google-auth.js';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const iso = (ms) => new Date(ms).toISOString();
const num = (v) => Number(v || 0);

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export const ADMIN_STAGE2_MIGRATION_ID = '2026-12-31-super-admin-stage2-database';

// Index users untuk pencarian/pengurutan daftar pengguna super admin
// (tahap 3) dan index audit per target/pelaku. Nama index stabil agar
// skrip rollback bisa melepasnya satu per satu.
export const ADMIN_STAGE2_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users(lower(email))',
  'CREATE INDEX IF NOT EXISTS idx_users_name_lower ON users(lower(name))',
  'CREATE INDEX IF NOT EXISTS idx_users_plan ON users(plan)',
  'CREATE INDEX IF NOT EXISTS idx_users_status ON users(status)',
  'CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_users_trial_ends_at ON users(trial_ends_at)',
  'CREATE INDEX IF NOT EXISTS idx_admin_audit_target ON admin_audit_logs(target_type, target_id, created_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_admin_audit_actor ON admin_audit_logs(actor_user_id, created_at DESC)',
];

async function addMissingColumns(env, table, columns) {
  const cols = await env.DB.prepare(`PRAGMA table_info(${table})`).all()
    .catch(() => ({ results: [] }));
  const have = new Set((cols.results || []).map((c) => c.name));
  if (!have.size) return false; // tabel belum ada; jangan catat migrasi
  for (const [col, type] of columns) {
    if (!have.has(col)) {
      try { await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`).run(); } catch {}
    }
  }
  return true;
}

export async function ensureAdminSchema(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id TEXT PRIMARY KEY,
    actor_user_id TEXT,
    actor_email TEXT,
    action TEXT NOT NULL,
    auth_method TEXT,
    detail TEXT,
    target_type TEXT,
    target_id TEXT,
    before_value TEXT,
    after_value TEXT,
    reason TEXT,
    created_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare(
    'CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at DESC)'
  ).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS admin_migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`).run();
  // Kolom super admin/paket ditambah aman bila DB lama belum punya.
  const usersReady = await addMissingColumns(env, 'users', [
    ['email', 'TEXT'], ['name', 'TEXT'],
    ['is_admin', 'INTEGER DEFAULT 0'], ['plan', 'TEXT'],
    ['plan_expires_at', 'TEXT'], ['trial_ends_at', 'TEXT'],
    ['provider', 'TEXT'], ['created_at', 'TEXT'],
    // Tahap 2: status akun. 'active' bawaan; 'disabled' diisi aksi
    // super admin tahap 4, penegakannya (sesi/API key/cron) juga tahap 4.
    ['status', "TEXT NOT NULL DEFAULT 'active'"], ['disabled_at', 'TEXT'],
    ['email_verified_at', 'TEXT'], ['google_sub', 'TEXT'],
  ]);
  // Tahap 2: audit log diperluas target + nilai sebelum/sesudah + alasan.
  // Baris lama tetap utuh, kolom baru kosong untuk aksi lama.
  await addMissingColumns(env, 'admin_audit_logs', [
    ['target_type', 'TEXT'], ['target_id', 'TEXT'],
    ['before_value', 'TEXT'], ['after_value', 'TEXT'], ['reason', 'TEXT'],
  ]);
  if (usersReady && !(await env.DB.prepare('SELECT id FROM admin_migrations WHERE id=?')
      .bind(ADMIN_STAGE2_MIGRATION_ID).first())) {
    // Data lama tanpa status dianggap aktif; tidak ada akun yang
    // tiba-tiba nonaktif karena migrasi.
    await env.DB.prepare(
      "UPDATE users SET status = 'active' WHERE status IS NULL OR status = ''"
    ).run();
    let indexed=true;
    for (const sql of ADMIN_STAGE2_INDEXES) {
      try { await env.DB.prepare(sql).run(); } catch { indexed=false; }
    }
    if (indexed) await env.DB.prepare('INSERT OR IGNORE INTO admin_migrations (id, applied_at) VALUES (?, ?)')
      .bind(ADMIN_STAGE2_MIGRATION_ID, new Date().toISOString()).run().catch(() => {});
  }
  // Migrasi bootstrap satu kali: akun pemilik lama yang sebelumnya lolos
  // lewat email hardcoded kini ditetapkan di database. Setelah migrasi ini
  // tercatat, penetapan super admin hanya lewat database/migrasi berikutnya.
  if (!usersReady) return;
  const bootstrapId = '2026-12-31-super-admin-bootstrap';
  // A failed read must not be treated as permission to repeat a bootstrap.
  const applied=await env.DB.prepare('SELECT id FROM admin_migrations WHERE id=?').bind(bootstrapId).first();
  if (!applied) {
    await env.DB.batch([
      // Only a Google-verified owner account may bootstrap; an unverified
      // email registration must never be promoted (pre-hijacking guard),
      // and the migration is recorded only once that account exists.
      env.DB.prepare(`UPDATE users SET is_admin=1, plan='agency', plan_expires_at=NULL, trial_ends_at=NULL WHERE lower(email)=?
        AND email_verified_at IS NOT NULL AND google_sub IS NOT NULL
        AND NOT EXISTS(SELECT 1 FROM admin_migrations WHERE id=?)`)
        .bind('devnoca@gmail.com',bootstrapId),
      env.DB.prepare(`INSERT OR IGNORE INTO admin_migrations(id,applied_at)
        SELECT ?,? WHERE EXISTS(SELECT 1 FROM users WHERE lower(email)=?
          AND email_verified_at IS NOT NULL AND google_sub IS NOT NULL)`)
        .bind(bootstrapId,new Date().toISOString(),'devnoca@gmail.com')
    ]);
  }
  // Pemilik/super admin aktif selalu Agency permanen: bukan trial, tanpa
  // expiry, tanpa pembayaran. Idempoten dan hanya menyentuh is_admin=1,
  // user lain tidak berubah. Dijalankan tiap ensure agar baris lama yang
  // masih trial/plan lain ternormalisasi saat admin pertama kali diakses.
  await env.DB.prepare(`UPDATE users SET plan='agency', plan_expires_at=NULL, trial_ends_at=NULL
    WHERE is_admin=1 AND COALESCE(NULLIF(status,''),'active')='active'
      AND (lower(COALESCE(plan,''))<>'agency' OR plan_expires_at IS NOT NULL OR trial_ends_at IS NOT NULL)`).run().catch(()=>{});
}

export async function isSuperAdmin(env, user) {
  if (!user?.id) return false;
  try { await ensureAdminSchema(env); } catch { return false; }
  const row = await env.DB.prepare("SELECT is_admin FROM users WHERE id = ? AND status='active'")
    .bind(user.id).first().catch(() => null);
  return Number(row?.is_admin) === 1;
}

const ADMIN_MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

// Middleware satu pintu untuk semua /v1/admin/*.
// user/authMethod harus berasal dari sesi atau API key yang sudah
// diverifikasi server; role tidak pernah dibaca dari body/query/header klien.
// Aksi ubah data berbasis sesi wajib CSRF; API key tidak memakai cookie
// sehingga tidak terkena CSRF.
export async function requireSuperAdmin(env, request, {
  user = null, authMethod = 'session', csrfGuard = null,
} = {}) {
  if (!user?.id) {
    return { ok: false, response: json(
      { error: { code: 'unauthorized', message: 'Masuk dulu sebagai super admin' } }, 401) };
  }
  if (!(await isSuperAdmin(env, user))) {
    return { ok: false, response: json(
      { error: { code: 'super_admin_required', message: 'Khusus super admin BeresKonten' } }, 403) };
  }
  const method = String(request?.method || 'GET').toUpperCase();
  if (authMethod === 'session' && ADMIN_MUTATING_METHODS.has(method)) {
    const csrfOk = csrfGuard ? await csrfGuard().catch(() => false) : false;
    if (!csrfOk) {
      return { ok: false, response: json(
        { error: { code: 'csrf_failed', message: 'Permintaan ditolak: token CSRF tidak cocok. Muat ulang halaman lalu coba lagi.' } }, 403) };
    }
  }
  return { ok: true, user, authMethod };
}

// Nilai sebelum/sesudah tidak boleh membawa secret ke audit log.
const AUDIT_SECRET_KEY = /password|passwd|secret|token|api[_-]?key|authorization|cookie|hash/i;
function sanitizeAuditValue(value, depth = 0) {
  if (value == null || depth > 4) return value ?? null;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => sanitizeAuditValue(v, depth + 1));
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value)
      .filter(([k]) => !AUDIT_SECRET_KEY.test(k))
      .map(([k, v]) => [k, sanitizeAuditValue(v, depth + 1)]));
  }
  return typeof value === 'string' ? value.slice(0, 500) : value;
}
const auditJson = (value) => (value == null
  ? null : JSON.stringify(sanitizeAuditValue(value)).slice(0, 2000));

export function buildAdminAuditRow({
  actor, action, authMethod = null, detail = null,
  targetType = null, targetId = null, before = null, after = null,
  reason = null, now = Date.now(),
}) {
  return {
    id: crypto.randomUUID(),
    actor_user_id: actor?.id || null,
    actor_email: actor?.email ? String(actor.email).toLowerCase() : null,
    action: String(action).slice(0, 100),
    auth_method: authMethod ? String(authMethod).slice(0, 30) : null,
    detail: auditJson(detail),
    target_type: targetType ? String(targetType).slice(0, 50) : null,
    target_id: targetId ? String(targetId).slice(0, 100) : null,
    before_value: auditJson(before),
    after_value: auditJson(after),
    reason: reason ? String(reason).slice(0, 500) : null,
    created_at: iso(now),
  };
}

export function adminAuditInsertStatement(env, row) {
  return env.DB.prepare(
    `INSERT INTO admin_audit_logs (id, actor_user_id, actor_email, action, auth_method,
       detail, target_type, target_id, before_value, after_value, reason, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(row.id, row.actor_user_id, row.actor_email, row.action,
    row.auth_method, row.detail, row.target_type, row.target_id,
    row.before_value, row.after_value, row.reason, row.created_at);
}

export async function recordAdminAudit(env, options) {
  await ensureAdminSchema(env);
  const row = buildAdminAuditRow(options);
  await adminAuditInsertStatement(env, row).run();
  return row;
}

// Akun nonaktif (tahap 4): dipakai gerbang sesi, API key, dan cron.
// Status hanya dibaca dari database; kolom yang belum termigrasi berarti
// belum ada akun yang dinonaktifkan lewat aksi super admin.
export async function isUserDisabled(env, userId) {
  if (!userId) return false;
  await ensureAdminSchema(env).catch(() => {});
  const row = await env.DB.prepare('SELECT status FROM users WHERE id = ?')
    .bind(userId).first().catch(() => null);
  return row?.status === 'disabled';
}

// Pemilik post untuk penahanan jadwal: user pembuat post, atau pemilik
// workspace untuk post lama tanpa user_id.
export async function postOwnerDisabled(env, post) {
  if (!post) return false;
  let ownerId = post.user_id || null;
  if (!ownerId && post.workspace_id) {
    const ws = await env.DB.prepare('SELECT user_id FROM workspaces WHERE id = ?')
      .bind(post.workspace_id).first().catch(() => null);
    ownerId = ws?.user_id || null;
  }
  return isUserDisabled(env, ownerId);
}

async function one(env, sql, binds = []) {
  try { return await env.DB.prepare(sql).bind(...binds).first() || {}; } catch { return {}; }
}
async function all(env, sql, binds = []) {
  try { return (await env.DB.prepare(sql).bind(...binds).all()).results || []; } catch { return []; }
}
const groupMap = (rows, key = 'k', val = 'n') =>
  Object.fromEntries(rows.map((r) => [String(r[key] ?? 'unknown'), num(r[val])]));

export async function getAdminSummary(env, { now = Date.now() } = {}) {
  await ensureAdminSchema(env).catch(() => {});
  const nowIso = iso(now);
  const d7 = iso(now - 7 * 86400_000);
  const d30 = iso(now - 30 * 86400_000);

  const trialEndingBy = iso(now + 7 * 86400_000);
  const users = await one(env, `SELECT COUNT(*) total,
    SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) new_7d,
    SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) new_30d,
    SUM(CASE WHEN COALESCE(is_admin,0)<>1 AND trial_ends_at > ? THEN 1 ELSE 0 END) trial_active,
    SUM(CASE WHEN is_admin=1 AND COALESCE(NULLIF(status,''),'active')='active' THEN 1 ELSE 0 END) owner_permanent,
    SUM(CASE WHEN COALESCE(is_admin,0)<>1 AND trial_ends_at > ? AND trial_ends_at <= ? THEN 1 ELSE 0 END) trial_ending_7d,
    SUM(CASE WHEN COALESCE(is_admin,0)<>1 AND lower(COALESCE(plan, '')) IN ('starter', 'basic', 'pro', 'agency')
      AND (plan_expires_at IS NULL OR plan_expires_at > ?) THEN 1 ELSE 0 END) paid_active
    FROM users`, [d7, d30, nowIso, nowIso, trialEndingBy, nowIso]);
  const byPlan = await all(env, `SELECT CASE
      WHEN is_admin=1 AND COALESCE(NULLIF(status,''),'active')='active' THEN 'agency'
      WHEN lower(COALESCE(plan, '')) IN ('starter', 'basic', 'pro', 'agency')
        AND (plan_expires_at IS NULL OR plan_expires_at > ?) THEN lower(plan)
      WHEN trial_ends_at > ? THEN 'pro_trial' ELSE 'free' END k, COUNT(*) n
    FROM users GROUP BY k ORDER BY n DESC`, [nowIso, nowIso]);
  const byProvider = await all(env,
    "SELECT COALESCE(NULLIF(provider, ''), 'unknown') k, COUNT(*) n FROM users GROUP BY k ORDER BY n DESC");

  const workspaces = await one(env, 'SELECT COUNT(*) total FROM workspaces');
  const members = await one(env, 'SELECT COUNT(*) total FROM workspace_members');
  const accounts = await one(env, 'SELECT COUNT(*) total FROM destinations');
  const byPlatform = await all(env,
    "SELECT COALESCE(NULLIF(platform, ''), 'unknown') k, COUNT(*) n FROM destinations GROUP BY k ORDER BY n DESC");
  const posts = await one(env, 'SELECT COUNT(*) total FROM posts');
  const postsByStatus = await all(env,
    "SELECT COALESCE(NULLIF(status, ''), 'unknown') k, COUNT(*) n FROM posts GROUP BY k ORDER BY n DESC");
  const deliveries = await one(env, 'SELECT COUNT(*) total FROM deliveries');
  const deliveriesByStatus = await all(env,
    "SELECT COALESCE(NULLIF(status, ''), 'unknown') k, COUNT(*) n FROM deliveries GROUP BY k ORDER BY n DESC");

  // Revenue = nominal QRIS yang benar-benar dibayar (amount_idr, termasuk
  // kode unik), hanya invoice berstatus paid.
  const revenue = await one(env, `SELECT
    SUM(CASE WHEN status = 'paid' THEN amount_idr ELSE 0 END) paid_total_idr,
    SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) paid_count,
    SUM(CASE WHEN status = 'paid' AND paid_at >= ? THEN amount_idr ELSE 0 END) paid_30d_idr,
    SUM(CASE WHEN status = 'paid' AND paid_at >= ? THEN 1 ELSE 0 END) paid_30d_count,
    SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) pending_count,
    SUM(CASE WHEN status = 'pending' THEN amount_idr ELSE 0 END) pending_total_idr
    FROM qris_invoices`, [d30, d30]);
  const revenueByPlan = await all(env, `SELECT plan, COUNT(*) count,
    SUM(amount_idr) total_idr FROM qris_invoices WHERE status = 'paid'
    GROUP BY plan ORDER BY total_idr DESC`);

  const vouchers = await one(env, `SELECT COUNT(*) total,
    SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) active FROM billing_vouchers`);
  const redeemed = await one(env,
    "SELECT COUNT(*) total FROM billing_voucher_redemptions WHERE status = 'redeemed'");

  const errors = await one(env, `SELECT
    SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) last_24h,
    SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) last_7d
    FROM error_logs`, [iso(now - 86400_000), d7]);
  const errorsByCode = await all(env, `SELECT COALESCE(NULLIF(code, ''), 'unknown') k,
    COUNT(*) n FROM error_logs WHERE created_at >= ? GROUP BY k ORDER BY n DESC LIMIT 5`, [d7]);

  const totalUsers = num(users.total);
  const trialActive = num(users.trial_active);
  const paidActive = num(users.paid_active);
  return {
    generated_at: nowIso,
    currency: 'IDR',
    users: {
      total: totalUsers,
      new_7d: num(users.new_7d),
      new_30d: num(users.new_30d),
      trial_active: trialActive,
      trial_ending_7d: num(users.trial_ending_7d),
      paid_active: paidActive,
      owner_permanent: num(users.owner_permanent),
      free: Math.max(0, totalUsers - trialActive - paidActive - num(users.owner_permanent)),
      by_plan: groupMap(byPlan),
      by_provider: groupMap(byProvider),
    },
    workspaces: { total: num(workspaces.total), members: num(members.total) },
    accounts: { total: num(accounts.total), by_platform: groupMap(byPlatform) },
    posts: { total: num(posts.total), by_status: groupMap(postsByStatus) },
    deliveries: { total: num(deliveries.total), by_status: groupMap(deliveriesByStatus) },
    revenue: {
      paid_total_idr: num(revenue.paid_total_idr),
      paid_count: num(revenue.paid_count),
      paid_30d_idr: num(revenue.paid_30d_idr),
      paid_30d_count: num(revenue.paid_30d_count),
      pending_count: num(revenue.pending_count),
      pending_total_idr: num(revenue.pending_total_idr),
      by_plan: revenueByPlan.map((r) => ({
        plan: r.plan, count: num(r.count), total_idr: num(r.total_idr),
      })),
    },
    vouchers: {
      total: num(vouchers.total), active: num(vouchers.active),
      redeemed: num(redeemed.total),
    },
    errors: {
      last_24h: num(errors.last_24h), last_7d: num(errors.last_7d),
      by_code_7d: groupMap(errorsByCode),
    },
  };
}

// ------------------------------------------------------------ tahap 3 baca
export const ADMIN_PLANS = ['free', 'pro_trial', 'starter', 'basic', 'pro', 'agency'];
export const ADMIN_USER_STATUSES = ['active', 'disabled'];
export const ADMIN_USER_SORTS = [
  'created_at', 'name', 'email', 'plan', 'status', 'trial_ends_at',
  'plan_expires_at', 'workspaces', 'accounts', 'posts',
];
const ADMIN_PLAN_LABELS = {
  free: 'Gratis', pro_trial: 'Pro Trial', starter: 'Starter',
  basic: 'Basic', pro: 'Pro', agency: 'Agency',
};

function adminValidationError(message, code = 'invalid_admin_query') {
  return Object.assign(new Error(message), { status: 400, code });
}

function queryObject(query = {}) {
  if (!query) return {};
  if (typeof query.get === 'function') {
    const out = {};
    for (const key of ['page', 'limit', 'per_page', 'search', 'q', 'plan', 'status', 'sort', 'order', 'direction', 'posts_limit', 'action', 'target_type', 'target_id', 'actor_user_id']) {
      const value = query.get(key);
      if (value != null) out[key] = value;
    }
    return out;
  }
  return Object.fromEntries(Object.entries(query).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
}

function parseBoundedInt(value, { name, fallback, min, max }) {
  if (value == null || value === '') return fallback;
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) throw adminValidationError(`${name} wajib bilangan bulat ${min}-${max}`);
  const parsed = Number(text);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw adminValidationError(`${name} wajib bilangan bulat ${min}-${max}`);
  }
  return parsed;
}

export function parseAdminUsersQuery(query = {}) {
  const q = queryObject(query);
  const page = parseBoundedInt(q.page, { name: 'page', fallback: 1, min: 1, max: 100000 });
  const limit = parseBoundedInt(q.limit ?? q.per_page, {
    name: 'limit', fallback: 20, min: 1, max: 100,
  });
  const search = String(q.search ?? q.q ?? '').trim().replace(/\s+/g, ' ');
  if (search.length > 100 || /[\u0000-\u001f\u007f]/.test(search)) {
    throw adminValidationError('search maksimal 100 karakter tanpa karakter kontrol');
  }
  let plan = String(q.plan ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (plan === 'trial') plan = 'pro_trial';
  if (plan === 'gratis') plan = 'free';
  if (plan && !ADMIN_PLANS.includes(plan)) {
    throw adminValidationError(`plan harus salah satu: ${ADMIN_PLANS.join(', ')}`);
  }
  let status = String(q.status ?? '').trim().toLowerCase();
  if (status === 'aktif') status = 'active';
  if (status === 'nonaktif' || status === 'inactive') status = 'disabled';
  if (status && !ADMIN_USER_STATUSES.includes(status)) {
    throw adminValidationError(`status harus salah satu: ${ADMIN_USER_STATUSES.join(', ')}`);
  }
  let sort = String(q.sort ?? 'created_at').trim().toLowerCase();
  sort = {
    registered_at: 'created_at', trial_end: 'trial_ends_at',
    account_count: 'accounts', post_count: 'posts', workspace_count: 'workspaces',
  }[sort] || sort;
  if (!ADMIN_USER_SORTS.includes(sort)) {
    throw adminValidationError(`sort harus salah satu: ${ADMIN_USER_SORTS.join(', ')}`);
  }
  let order = String(q.order ?? q.direction ?? (sort === 'created_at' ? 'desc' : 'asc'))
    .trim().toLowerCase();
  if (order === 'ascending') order = 'asc';
  if (order === 'descending') order = 'desc';
  if (!['asc', 'desc'].includes(order)) throw adminValidationError('order harus asc atau desc');
  return { page, limit, search, plan: plan || null, status: status || null, sort, order };
}

async function tableColumns(env, table) {
  const rows = await all(env, `PRAGMA table_info(${table})`);
  return new Set(rows.map((r) => r.name));
}

async function adminReadColumns(env) {
  const [users, workspaces, members, destinations, posts, deliveries, connections] =
    await Promise.all([
      tableColumns(env, 'users'), tableColumns(env, 'workspaces'),
      tableColumns(env, 'workspace_members'), tableColumns(env, 'destinations'),
      tableColumns(env, 'posts'), tableColumns(env, 'deliveries'),
      tableColumns(env, 'connections'),
    ]);
  return { users, workspaces, members, destinations, posts, deliveries, connections };
}

const colExpr = (cols, alias, column, fallback = 'NULL') =>
  (cols.has(column) ? `${alias}.${column}` : fallback);
const effectivePlanExpr = (alias = 'u') => `CASE
  WHEN ${alias}.is_admin=1 AND COALESCE(NULLIF(${alias}.status,''),'active')='active' THEN 'agency'
  WHEN lower(COALESCE(${alias}.plan, '')) IN ('starter', 'basic', 'pro', 'agency')
    AND (${alias}.plan_expires_at IS NULL OR ${alias}.plan_expires_at > ?)
    THEN lower(${alias}.plan)
  WHEN ${alias}.trial_ends_at > ? THEN 'pro_trial' ELSE 'free' END`;
const effectiveStatusExpr = (alias = 'u') =>
  `COALESCE(NULLIF(${alias}.status, ''), 'active')`;
const escapeLike = (value) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

function serializeAdminUser(row, now) {
  const ownerPermanent = Number(row.is_admin) === 1 && row.effective_status !== 'disabled' && row.status !== 'disabled';
  const trialEndsAt = ownerPermanent ? null : (row.trial_ends_at || null);
  const trialActive = !!trialEndsAt && Date.parse(trialEndsAt) > now;
  const plan = ownerPermanent ? 'agency' : (ADMIN_PLANS.includes(row.effective_plan) ? row.effective_plan : 'free');
  return {
    id: row.id,
    name: row.name || null,
    email: row.email || null,
    picture_url: row.picture || null,
    provider: row.provider || null,
    account_type: row.account_type || null,
    mode: row.mode || null,
    timezone: row.timezone || null,
    status: ADMIN_USER_STATUSES.includes(row.effective_status) ? row.effective_status : 'active',
    disabled_at: row.disabled_at || null,
    is_admin: Number(row.is_admin) === 1,
    plan,
    plan_label: ownerPermanent ? 'Agency · Pemilik permanen' : ADMIN_PLAN_LABELS[plan],
    permanent: ownerPermanent,
    plan_source: ownerPermanent ? 'owner' : null,
    stored_plan: row.plan || null,
    plan_expires_at: ownerPermanent ? null : (row.plan_expires_at || null),
    trial_ends_at: trialEndsAt,
    trial_active: trialActive,
    trial_ending_7d: trialActive && Date.parse(trialEndsAt) <= now + 7 * 86400_000,
    email_verified_at: row.email_verified_at || null,
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
    counts: {
      workspaces: num(row.workspace_count),
      accounts: num(row.account_count),
      posts: num(row.post_count),
    },
  };
}

function userSelectSql(cols, nowIso) {
  return {
    sql: `u.id, u.name, u.email, ${colExpr(cols.users, 'u', 'picture')} AS picture,
      u.provider, ${colExpr(cols.users, 'u', 'account_type')} AS account_type,
      ${colExpr(cols.users, 'u', 'mode')} AS mode,
      ${colExpr(cols.users, 'u', 'timezone')} AS timezone,
      u.status, u.disabled_at, u.is_admin, u.plan, u.plan_expires_at,
      u.trial_ends_at, ${colExpr(cols.users, 'u', 'email_verified_at')} AS email_verified_at,
      u.created_at, ${colExpr(cols.users, 'u', 'updated_at')} AS updated_at,
      ${effectivePlanExpr('u')} AS effective_plan,
      ${effectiveStatusExpr('u')} AS effective_status`,
    binds: [nowIso, nowIso],
  };
}

function accessibleWorkspaceRelation(cols, itemAlias = 'workspace_id') {
  const parts = [];
  if (cols.workspaces.has('user_id')) {
    parts.push(`SELECT user_id AS owner_id, id AS ${itemAlias} FROM workspaces WHERE user_id IS NOT NULL`);
  }
  if (cols.members.has('user_id') && cols.members.has('workspace_id')) {
    parts.push(`SELECT user_id AS owner_id, workspace_id AS ${itemAlias} FROM workspace_members WHERE user_id IS NOT NULL`);
  }
  return parts;
}

function countJoinSql(cols, kind) {
  const accessible = accessibleWorkspaceRelation(cols);
  let parts = [];
  if (kind === 'workspaces') {
    parts = accessibleWorkspaceRelation(cols, 'item_id');
  } else if (kind === 'accounts' && cols.destinations.has('id')) {
    if (cols.destinations.has('user_id')) {
      parts.push('SELECT user_id AS owner_id, id AS item_id FROM destinations WHERE user_id IS NOT NULL');
    }
    if (cols.destinations.has('workspace_id') && accessible.length) {
      parts.push(`SELECT rel.owner_id, d.id AS item_id FROM destinations d
        JOIN (${accessible.join(' UNION ')}) rel ON rel.workspace_id = d.workspace_id`);
    }
  } else if (kind === 'posts' && cols.posts.has('id')) {
    if (cols.posts.has('user_id')) {
      parts.push('SELECT user_id AS owner_id, id AS item_id FROM posts WHERE user_id IS NOT NULL AND user_id <> \'\'');
    }
    if (cols.posts.has('workspace_id') && accessible.length) {
      const legacy = cols.posts.has('user_id')
        ? "WHERE p.user_id IS NULL OR p.user_id = ''" : '';
      parts.push(`SELECT rel.owner_id, p.id AS item_id FROM posts p
        JOIN (${accessible.join(' UNION ')}) rel ON rel.workspace_id = p.workspace_id ${legacy}`);
    }
  }
  if (!parts.length) return { select: '0', join: '' };
  const alias = { workspaces: 'wc', accounts: 'ac', posts: 'pc' }[kind];
  return {
    select: `COALESCE(${alias}.n, 0)`,
    join: `LEFT JOIN (
      SELECT owner_id, COUNT(DISTINCT item_id) AS n
      FROM (${parts.join(' UNION ')}) GROUP BY owner_id
    ) ${alias} ON ${alias}.owner_id = u.id`,
  };
}

// Daftar pengguna: pagination/filter/sorting di server. Hanya dua query
// data (total + satu query agregat), tidak ada query per pengguna (anti N+1).
export async function listAdminUsers(env, query = {}, { now = Date.now() } = {}) {
  const parsed = parseAdminUsersQuery(query);
  await ensureAdminSchema(env).catch(() => {});
  const cols = await adminReadColumns(env);
  const empty = {
    data: [], total: 0, page: parsed.page, limit: parsed.limit, total_pages: 1,
    filters: parsed,
  };
  if (!cols.users.size) return empty;

  const nowIso = iso(now);
  const where = [];
  const whereBinds = [];
  if (parsed.search) {
    const needle = `%${escapeLike(parsed.search.toLowerCase())}%`;
    where.push("(lower(COALESCE(u.name, '')) LIKE ? ESCAPE '\\' OR lower(COALESCE(u.email, '')) LIKE ? ESCAPE '\\')");
    whereBinds.push(needle, needle);
  }
  if (parsed.plan) {
    where.push(`${effectivePlanExpr('u')} = ?`);
    whereBinds.push(nowIso, nowIso, parsed.plan);
  }
  if (parsed.status) {
    where.push(`${effectiveStatusExpr('u')} = ?`);
    whereBinds.push(parsed.status);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await one(env,
    `SELECT COUNT(*) AS total FROM users u ${whereSql}`, whereBinds);

  const workspaceCount = countJoinSql(cols, 'workspaces');
  const accountCount = countJoinSql(cols, 'accounts');
  const postCount = countJoinSql(cols, 'posts');
  const sortSql = {
    created_at: 'u.created_at',
    name: "lower(COALESCE(u.name, ''))",
    email: "lower(COALESCE(u.email, ''))",
    plan: 'effective_plan',
    status: 'effective_status',
    trial_ends_at: 'u.trial_ends_at',
    plan_expires_at: 'u.plan_expires_at',
    workspaces: 'workspace_count',
    accounts: 'account_count',
    posts: 'post_count',
  }[parsed.sort];
  const userSelect = userSelectSql(cols, nowIso);
  const rows = await all(env, `SELECT ${userSelect.sql},
      ${workspaceCount.select} AS workspace_count,
      ${accountCount.select} AS account_count,
      ${postCount.select} AS post_count
    FROM users u
    ${workspaceCount.join} ${accountCount.join} ${postCount.join}
    ${whereSql}
    ORDER BY (${sortSql} IS NULL OR ${sortSql} = '') ASC,
      ${sortSql} ${parsed.order.toUpperCase()}, u.id ASC
    LIMIT ? OFFSET ?`,
  [...userSelect.binds, ...whereBinds, parsed.limit, (parsed.page - 1) * parsed.limit]);

  const total = num(totalRow.total);
  return {
    data: rows.map((row) => serializeAdminUser(row, now)),
    total,
    page: parsed.page,
    limit: parsed.limit,
    total_pages: Math.max(1, Math.ceil(total / parsed.limit)),
    filters: parsed,
  };
}

export function sanitizeAdminText(value, maxLength = 500) {
  if (value == null) return null;
  return String(value)
    .replace(/(authorization\s*:\s*bearer\s+)[^\s,;]+/gi, '$1[redacted]')
    .replace(/((?:access_token|refresh_token|api[_-]?key|client_secret|password|token)\s*[=:]\s*)[^\s&,;]+/gi, '$1[redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[redacted]')
    .slice(0, maxLength);
}

function safeAccountMetadata(value) {
  let metadata = null;
  try { metadata = value ? JSON.parse(value) : null; } catch { return {}; }
  if (!metadata || typeof metadata !== 'object') return {};
  const picked = {};
  for (const key of [
    'name', 'username', 'picture_url', 'profile_picture_url', 'avatar_url',
    'followers_count', 'fan_count', 'media_count', 'subscriber_count',
    'video_count', 'view_count', 'category', 'link', 'website',
  ]) {
    if (metadata[key] != null && typeof metadata[key] !== 'object') picked[key] = metadata[key];
  }
  return picked;
}

function accountConnectionStatus(row, now) {
  let expiresAt = row.connection_expires_at || null;
  if (expiresAt && /^\d+(\.\d+)?$/.test(String(expiresAt))) {
    const ms = Number(expiresAt);
    expiresAt = new Date(ms > 1e12 ? ms : ms * 1000).toISOString();
  }
  const expired = !!expiresAt && Date.parse(expiresAt) <= now;
  return {
    status: expired && !num(row.has_refresh_token) ? 'needs_reauth' : 'active',
    token_expires_at: expiresAt,
    token_expired: expired,
  };
}

async function adminUserWorkspaces(env, cols, userId) {
  if (!cols.workspaces.has('user_id')) return { rows: [], total: 0 };
  const mineJoin = cols.members.has('user_id') && cols.members.has('workspace_id')
    ? 'LEFT JOIN workspace_members mine ON mine.workspace_id = w.id AND mine.user_id = ?' : '';
  const mineRole = mineJoin && cols.members.has('role') ? 'mine.role' : 'NULL';
  const memberJoin = cols.members.has('workspace_id')
    ? `LEFT JOIN (SELECT workspace_id, COUNT(*) AS n FROM workspace_members GROUP BY workspace_id) mc
       ON mc.workspace_id = w.id` : '';
  const accountJoin = cols.destinations.has('workspace_id')
    ? `LEFT JOIN (SELECT workspace_id, COUNT(*) AS n FROM destinations GROUP BY workspace_id) ac
       ON ac.workspace_id = w.id` : '';
  const postJoin = cols.posts.has('workspace_id')
    ? `LEFT JOIN (SELECT workspace_id, COUNT(*) AS n FROM posts GROUP BY workspace_id) pc
       ON pc.workspace_id = w.id` : '';
  const binds = mineJoin ? [userId, userId] : [userId];
  const rows = await all(env, `SELECT w.id, w.user_id AS owner_user_id,
      ${colExpr(cols.workspaces, 'w', 'name')} AS name,
      ${colExpr(cols.workspaces, 'w', 'colour')} AS colour,
      ${colExpr(cols.workspaces, 'w', 'timezone')} AS timezone,
      ${colExpr(cols.workspaces, 'w', 'is_default', '0')} AS is_default,
      ${colExpr(cols.workspaces, 'w', 'created_at')} AS created_at,
      CASE WHEN w.user_id = ? THEN 'owner' ELSE ${mineRole} END AS role,
      ${memberJoin ? 'COALESCE(mc.n, 0)' : '0'} AS member_count,
      ${accountJoin ? 'COALESCE(ac.n, 0)' : '0'} AS account_count,
      ${postJoin ? 'COALESCE(pc.n, 0)' : '0'} AS post_count,
      COUNT(*) OVER() AS total_count
    FROM workspaces w ${mineJoin} ${memberJoin} ${accountJoin} ${postJoin}
    WHERE w.user_id = ? ${mineJoin ? 'OR mine.user_id IS NOT NULL' : ''}
    ORDER BY ${cols.workspaces.has('is_default') ? 'COALESCE(w.is_default, 0) DESC,' : ''}
      ${cols.workspaces.has('created_at') ? 'w.created_at ASC,' : ''} w.id ASC
    LIMIT 100`, [...binds.slice(0, 1), userId, ...binds.slice(1)]);
  return {
    total: rows.length ? num(rows[0].total_count) : 0,
    rows: rows.map((row) => ({
      id: row.id,
      name: row.name || null,
      colour: row.colour || null,
      timezone: row.timezone || null,
      is_default: Number(row.is_default) === 1,
      owner_user_id: row.owner_user_id || null,
      role: row.role || 'member',
      member_count: num(row.member_count),
      account_count: num(row.account_count),
      post_count: num(row.post_count),
      created_at: row.created_at || null,
    })),
  };
}

function accessibleWorkspaceSubquery(cols) {
  const parts = [];
  if (cols.workspaces.has('user_id')) parts.push('SELECT id FROM workspaces WHERE user_id = ?');
  if (cols.members.has('user_id') && cols.members.has('workspace_id')) {
    parts.push('SELECT workspace_id FROM workspace_members WHERE user_id = ?');
  }
  return parts;
}

async function adminUserAccounts(env, cols, userId, now) {
  if (!cols.destinations.size) return { rows: [], total: 0 };
  const where = [];
  const binds = [];
  if (cols.destinations.has('user_id')) { where.push('d.user_id = ?'); binds.push(userId); }
  const accessible = accessibleWorkspaceSubquery(cols);
  if (cols.destinations.has('workspace_id') && accessible.length) {
    where.push(`d.workspace_id IN (${accessible.join(' UNION ')})`);
    binds.push(...accessible.map(() => userId));
  }
  if (!where.length) return { rows: [], total: 0 };
  const workspaceJoin = cols.destinations.has('workspace_id') && cols.workspaces.size
    ? 'LEFT JOIN workspaces w ON w.id = d.workspace_id' : '';
  const connectionJoin = cols.destinations.has('connection_id') && cols.connections.has('id')
    ? 'LEFT JOIN connections c ON c.id = d.connection_id' : '';
  const rows = await all(env, `SELECT d.id,
      ${colExpr(cols.destinations, 'd', 'platform')} AS platform,
      ${colExpr(cols.destinations, 'd', 'name')} AS name,
      ${colExpr(cols.destinations, 'd', 'chat_id')} AS external_id,
      ${colExpr(cols.destinations, 'd', 'username')} AS username,
      ${colExpr(cols.destinations, 'd', 'user_id')} AS owner_user_id,
      ${colExpr(cols.destinations, 'd', 'workspace_id')} AS workspace_id,
      ${workspaceJoin && cols.workspaces.has('name') ? 'w.name' : 'NULL'} AS workspace_name,
      ${colExpr(cols.destinations, 'd', 'connection_id')} AS connection_id,
      ${colExpr(cols.destinations, 'd', 'metadata')} AS metadata,
      ${colExpr(cols.destinations, 'd', 'created_at')} AS created_at,
      ${colExpr(cols.destinations, 'd', 'updated_at')} AS updated_at,
      ${connectionJoin && cols.connections.has('expires_at') ? 'c.expires_at' : 'NULL'} AS connection_expires_at,
      ${connectionJoin && cols.connections.has('refresh_token')
        ? "CASE WHEN c.refresh_token IS NOT NULL AND c.refresh_token <> '' THEN 1 ELSE 0 END" : '0'} AS has_refresh_token,
      COUNT(*) OVER() AS total_count
    FROM destinations d ${workspaceJoin} ${connectionJoin}
    WHERE ${where.join(' OR ')}
    ORDER BY ${cols.destinations.has('platform') ? 'd.platform ASC,' : ''}
      ${cols.destinations.has('name') ? 'd.name ASC,' : ''} d.id ASC
    LIMIT 100`, binds);
  return {
    total: rows.length ? num(rows[0].total_count) : 0,
    rows: rows.map((row) => {
      const metadata = safeAccountMetadata(row.metadata);
      const username = row.username || metadata.username || null;
      return {
        id: row.id,
        platform: row.platform || null,
        name: metadata.name || row.name || username || row.platform || null,
        username: username
          ? (String(username).startsWith('@') ? String(username) : `@${username}`) : null,
        external_id: row.external_id || null,
        owner_user_id: row.owner_user_id || null,
        workspace_id: row.workspace_id || null,
        workspace_name: row.workspace_name || null,
        connection_id: row.connection_id || null,
        picture_url: metadata.picture_url || metadata.profile_picture_url || metadata.avatar_url || null,
        metadata,
        connected_since: row.created_at || null,
        updated_at: row.updated_at || null,
        ...accountConnectionStatus(row, now),
      };
    }),
  };
}

async function adminUserPosts(env, cols, userId, postsLimit) {
  if (!cols.posts.size) return { rows: [], total: 0 };
  const where = [];
  const binds = [];
  if (cols.posts.has('user_id')) { where.push('p.user_id = ?'); binds.push(userId); }
  const accessible = accessibleWorkspaceSubquery(cols);
  if (cols.posts.has('workspace_id') && accessible.length) {
    const legacy = cols.posts.has('user_id') ? "(p.user_id IS NULL OR p.user_id = '') AND " : '';
    where.push(`(${legacy}p.workspace_id IN (${accessible.join(' UNION ')}))`);
    binds.push(...accessible.map(() => userId));
  }
  if (!where.length) return { rows: [], total: 0 };
  const orderExpr = cols.posts.has('created_at') ? 'p.created_at' : 'p.id';
  const rows = await all(env, `SELECT p.id,
      ${colExpr(cols.posts, 'p', 'text')} AS text,
      ${colExpr(cols.posts, 'p', 'title')} AS title,
      ${colExpr(cols.posts, 'p', 'media_url')} AS media_url,
      ${colExpr(cols.posts, 'p', 'link_url')} AS link_url,
      ${colExpr(cols.posts, 'p', 'status')} AS status,
      ${colExpr(cols.posts, 'p', 'scheduled_at')} AS scheduled_at,
      ${colExpr(cols.posts, 'p', 'user_id')} AS user_id,
      ${colExpr(cols.posts, 'p', 'workspace_id')} AS workspace_id,
      ${colExpr(cols.posts, 'p', 'created_at')} AS created_at,
      ${colExpr(cols.posts, 'p', 'updated_at')} AS updated_at,
      COUNT(*) OVER() AS total_count
    FROM posts p WHERE ${where.join(' OR ')}
    ORDER BY (${orderExpr} IS NULL) ASC, ${orderExpr} DESC, p.id DESC
    LIMIT ?`, [...binds, postsLimit]);
  const posts = rows.map((row) => ({
    id: row.id,
    title: row.title || null,
    text: row.text ? String(row.text).slice(0, 500) : null,
    media_url: row.media_url || null,
    link_url: row.link_url || null,
    status: row.status || null,
    scheduled_at: row.scheduled_at || null,
    user_id: row.user_id || null,
    workspace_id: row.workspace_id || null,
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
    deliveries: [],
    delivery_count: 0,
    failed_delivery_count: 0,
    failure_reason: null,
  }));
  if (!posts.length || !cols.deliveries.has('post_id')) {
    return { rows: posts, total: rows.length ? num(rows[0].total_count) : 0 };
  }
  const placeholders = posts.map(() => '?').join(', ');
  const deliveryOrder = cols.deliveries.has('updated_at')
    ? 'COALESCE(updated_at, created_at)' : (cols.deliveries.has('created_at') ? 'created_at' : 'id');
  const deliveries = await all(env, `SELECT * FROM (
      SELECT id, post_id,
        ${cols.deliveries.has('destination_id') ? 'destination_id' : 'NULL'} AS destination_id,
        ${cols.deliveries.has('status') ? 'status' : 'NULL'} AS status,
        ${cols.deliveries.has('scheduled_at') ? 'scheduled_at' : 'NULL'} AS scheduled_at,
        ${cols.deliveries.has('published_at') ? 'published_at' : 'NULL'} AS published_at,
        ${cols.deliveries.has('error') ? 'error' : 'NULL'} AS error,
        ${cols.deliveries.has('created_at') ? 'created_at' : 'NULL'} AS created_at,
        ${cols.deliveries.has('updated_at') ? 'updated_at' : 'NULL'} AS updated_at,
        COUNT(*) OVER (PARTITION BY post_id) AS delivery_count,
        SUM(CASE WHEN ${cols.deliveries.has('status') ? "status = 'failed'" : '0'} THEN 1 ELSE 0 END)
          OVER (PARTITION BY post_id) AS failed_delivery_count,
        ROW_NUMBER() OVER (PARTITION BY post_id ORDER BY ${deliveryOrder} DESC, id DESC) AS rn
      FROM deliveries WHERE post_id IN (${placeholders})
    ) WHERE rn <= 20 ORDER BY post_id, rn`, posts.map((p) => p.id));
  const byPost = new Map(posts.map((p) => [p.id, p]));
  for (const delivery of deliveries) {
    const post = byPost.get(delivery.post_id);
    if (!post) continue;
    post.delivery_count = num(delivery.delivery_count);
    post.failed_delivery_count = num(delivery.failed_delivery_count);
    const error = sanitizeAdminText(delivery.error);
    post.deliveries.push({
      id: delivery.id,
      destination_id: delivery.destination_id || null,
      status: delivery.status || null,
      scheduled_at: delivery.scheduled_at || null,
      published_at: delivery.published_at || null,
      error,
      created_at: delivery.created_at || null,
      updated_at: delivery.updated_at || null,
    });
    if (!post.failure_reason && delivery.status === 'failed' && error) {
      post.failure_reason = error;
    }
  }
  return { rows: posts, total: num(rows[0].total_count) };
}

export function parseAdminUserDetailQuery(query = {}) {
  const q = queryObject(query);
  return {
    posts_limit: parseBoundedInt(q.posts_limit, {
      name: 'posts_limit', fallback: 10, min: 1, max: 50,
    }),
  };
}

// Detail pengguna: workspace, akun sosial tanpa token, post terakhir dan
// alasan gagal delivery. Query tetap per bagian, bukan per baris.
export async function getAdminUserDetail(env, userId, query = {}, { now = Date.now() } = {}) {
  const id = String(userId ?? '').trim();
  if (!id || id.length > 128 || /[\u0000-\u001f\u007f/]/.test(id)) {
    throw adminValidationError('id pengguna tidak valid', 'invalid_user_id');
  }
  const { posts_limit: postsLimit } = parseAdminUserDetailQuery(query);
  await ensureAdminSchema(env).catch(() => {});
  const cols = await adminReadColumns(env);
  if (!cols.users.size) return null;
  const nowIso = iso(now);
  const userSelect = userSelectSql(cols, nowIso);
  const workspaceCount = countJoinSql(cols, 'workspaces');
  const accountCount = countJoinSql(cols, 'accounts');
  const postCount = countJoinSql(cols, 'posts');
  const row = await one(env, `SELECT ${userSelect.sql},
      ${workspaceCount.select} AS workspace_count,
      ${accountCount.select} AS account_count,
      ${postCount.select} AS post_count
    FROM users u ${workspaceCount.join} ${accountCount.join} ${postCount.join}
    WHERE u.id = ?`, [...userSelect.binds, id]);
  if (!row.id) return null;
  const [workspaces, accounts, posts] = await Promise.all([
    adminUserWorkspaces(env, cols, id),
    adminUserAccounts(env, cols, id, now),
    adminUserPosts(env, cols, id, postsLimit),
  ]);
  const user = serializeAdminUser(row, now);
  user.counts = {
    workspaces: workspaces.total,
    accounts: accounts.total,
    posts: posts.total,
  };
  return {
    user,
    workspaces: workspaces.rows,
    accounts: accounts.rows,
    recent_posts: posts.rows,
    limits: { workspaces: 100, accounts: 100, recent_posts: postsLimit },
  };
}

async function adminReadGate(env, user, authMethod, path) {
  return requireSuperAdmin(env, new Request(`https://bereskonten.invalid${path}`), {
    user, authMethod,
  });
}

function adminErrorResponse(error) {
  return json({
    error: {
      code: error.code || 'invalid_admin_query',
      message: error.message || 'Query admin tidak valid',
    },
  }, error.status || 400);
}

export async function handleAdminUsers(env, {
  user, authMethod = 'session', query = {}, now = Date.now(),
} = {}) {
  const gate = await adminReadGate(env, user, authMethod, '/v1/admin/users');
  if (!gate.ok) return gate.response;
  let result;
  try { result = await listAdminUsers(env, query, { now }); }
  catch (error) { return adminErrorResponse(error); }
  await recordAdminAudit(env, {
    actor: user,
    action: 'admin.users.list',
    authMethod,
    now,
    detail: {
      page: result.page, limit: result.limit, total: result.total,
      returned: result.data.length, has_search: !!result.filters.search,
      plan: result.filters.plan, status: result.filters.status,
      sort: result.filters.sort, order: result.filters.order,
    },
  });
  return json(result);
}

export async function handleAdminUserDetail(env, {
  user, authMethod = 'session', userId, query = {}, now = Date.now(),
} = {}) {
  const gate = await adminReadGate(env, user, authMethod, '/v1/admin/users/detail');
  if (!gate.ok) return gate.response;
  let detail;
  try { detail = await getAdminUserDetail(env, userId, query, { now }); }
  catch (error) { return adminErrorResponse(error); }
  await recordAdminAudit(env, {
    actor: user,
    action: 'admin.user.view',
    authMethod,
    now,
    targetType: 'user',
    targetId: String(userId).slice(0, 128),
    detail: {
      found: !!detail,
      posts_limit: parseAdminUserDetailQuery(query).posts_limit,
      workspaces: detail?.user.counts.workspaces ?? 0,
      accounts: detail?.user.counts.accounts ?? 0,
      posts: detail?.user.counts.posts ?? 0,
    },
  });
  if (!detail) {
    return json({ error: { code: 'user_not_found', message: 'Pengguna tidak ditemukan' } }, 404);
  }
  return json({ data: detail });
}

// Dispatch semua endpoint super admin: baca tahap 3 dan aksi tahap 4.
// Gerbang middleware entry sudah jalan; handler tetap mengecek role dari
// database sebagai pertahanan berlapis, termasuk CSRF untuk aksi sesi.
export async function handleAdminRequest(env, {
  user, authMethod = 'session', method = 'GET', path, query = {},
  body = {}, csrfGuard = null, now = Date.now(),
} = {}) {
  const verb = String(method).toUpperCase();
  const methodNotAllowed = (message = 'Method tidak didukung untuk endpoint admin ini') => json({
    error: { code: 'method_not_allowed', message },
  }, 405);

  if (path === '/v1/admin/audit-logs' || /^\/v1\/admin\/audit-logs\//.test(path || '')) {
    if (verb === 'GET' && path === '/v1/admin/audit-logs') {
      return handleAdminAuditLogs(env, { user, authMethod, query, now });
    }
    // Audit log immutable lewat API: ubah/hapus selalu ditolak.
    return json({
      error: { code: 'audit_immutable', message: 'Audit log tidak bisa diubah atau dihapus lewat API' },
    }, 405);
  }

  const actionMatch = /^\/v1\/admin\/users\/([^/]+)\/(extend-trial|plan|disable|enable|status)$/
    .exec(path || '');
  if (actionMatch) {
    let targetId;
    try { targetId = decodeURIComponent(actionMatch[1]); }
    catch { return adminErrorResponse(adminValidationError('id pengguna tidak valid', 'invalid_user_id')); }
    const kind = actionMatch[2];
    if (kind === 'plan') {
      if (!['PATCH', 'POST', 'PUT'].includes(verb)) return methodNotAllowed('Ubah paket memakai PATCH');
      return handleAdminUserAction(env, {
        user, authMethod, method: verb, csrfGuard, targetId,
        action: 'change_plan', body, now,
      });
    }
    if (kind === 'status') {
      if (!['PATCH', 'POST', 'PUT'].includes(verb)) return methodNotAllowed('Ubah status memakai PATCH');
      const status = String(body?.status ?? '').trim().toLowerCase();
      const action = { disabled: 'disable', nonaktif: 'disable', inactive: 'disable',
        active: 'enable', aktif: 'enable' }[status];
      if (!action) {
        return adminErrorResponse(adminValidationError('status harus active atau disabled', 'invalid_status'));
      }
      return handleAdminUserAction(env, {
        user, authMethod, method: verb, csrfGuard, targetId, action, body, now,
      });
    }
    if (verb !== 'POST') return methodNotAllowed('Aksi ini memakai POST');
    const action = { 'extend-trial': 'extend_trial', disable: 'disable', enable: 'enable' }[kind];
    return handleAdminUserAction(env, {
      user, authMethod, method: verb, csrfGuard, targetId, action, body, now,
    });
  }

  if (verb !== 'GET') {
    if (path === '/v1/admin/summary' || path === '/v1/admin/users'
        || /^\/v1\/admin\/users\/[^/]+$/.test(path || '')) {
      return methodNotAllowed('Endpoint baca super admin hanya menerima GET');
    }
    return json({ error: { code: 'not_found', message: 'Endpoint admin tidak ditemukan' } }, 404);
  }
  if (path === '/v1/admin/summary') return handleAdminSummary(env, { user, authMethod, now, operations:query?.view==='operations' });
  if (path === '/v1/admin/users') return handleAdminUsers(env, { user, authMethod, query, now });
  const detailMatch = /^\/v1\/admin\/users\/([^/]+)$/.exec(path || '');
  if (detailMatch) {
    let userId;
    try { userId = decodeURIComponent(detailMatch[1]); }
    catch { return adminErrorResponse(adminValidationError('id pengguna tidak valid', 'invalid_user_id')); }
    return handleAdminUserDetail(env, { user, authMethod, userId, query, now });
  }
  return json({ error: { code: 'not_found', message: 'Endpoint admin tidak ditemukan' } }, 404);
}

// Nama lama tahap 3 dipertahankan; sekarang meneruskan ke dispatch penuh.
export const handleAdminRead = handleAdminRequest;

// ------------------------------------------------------------ tahap 4 aksi
// Aksi super admin atas satu pengguna. Alasan wajib untuk semua aksi;
// perubahan data dan baris audit ditulis dalam satu batch D1 (atomik),
// jadi tidak ada aksi tanpa catatan audit. Audit tidak punya endpoint
// ubah/hapus: hanya bisa dibaca super admin (immutable lewat API).
export const ADMIN_USER_ACTIONS = ['extend_trial', 'change_plan', 'disable', 'enable'];
const ADMIN_STORED_PLANS = ['free', 'starter', 'basic', 'pro', 'agency'];

function parseAdminReason(body) {
  const reason = String(body?.reason ?? '').trim().replace(/\s+/g, ' ');
  if (reason.length < 3 || reason.length > 500 || /[\u0000-\u001f\u007f]/.test(reason)) {
    throw adminValidationError('reason wajib diisi 3-500 karakter', 'reason_required');
  }
  return reason;
}

function parseAdminDays(value, { name = 'days', fallback = null, max = 365 } = {}) {
  if (value == null || value === '') {
    if (fallback != null) return fallback;
    throw adminValidationError(`${name} wajib bilangan bulat 1-${max}`, `invalid_${name}`);
  }
  const parsed = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    throw adminValidationError(`${name} wajib bilangan bulat 1-${max}`, `invalid_${name}`);
  }
  return parsed;
}

function effectivePlanOf(row, now) {
  if (Number(row.is_admin) === 1 && row.status !== 'disabled') return 'agency';
  const paid = String(row.plan || '').toLowerCase();
  const paidExpired = !!(row.plan_expires_at && Date.parse(row.plan_expires_at) <= now);
  if (ADMIN_STORED_PLANS.includes(paid) && paid !== 'free' && !paidExpired) return paid;
  if (row.trial_ends_at && Date.parse(row.trial_ends_at) > now) return 'pro_trial';
  return 'free';
}

function adminUserSnapshot(row, now) {
  const ownerPermanent = Number(row.is_admin) === 1 && row.status !== 'disabled';
  return {
    plan: ownerPermanent ? 'agency' : (row.plan || null),
    effective_plan: effectivePlanOf(row, now),
    permanent: ownerPermanent,
    plan_expires_at: ownerPermanent ? null : (row.plan_expires_at || null),
    trial_ends_at: ownerPermanent ? null : (row.trial_ends_at || null),
    status: ADMIN_USER_STATUSES.includes(row.status) ? row.status : 'active',
    disabled_at: row.disabled_at || null,
  };
}

async function countHeldDeliveries(env, cols, userId) {
  if (!cols.deliveries.has('post_id') || !cols.deliveries.has('status')
      || !cols.posts.has('id')) return 0;
  const ownerParts = [];
  const binds = [];
  if (cols.posts.has('user_id')) { ownerParts.push('p.user_id = ?'); binds.push(userId); }
  if (cols.posts.has('workspace_id') && cols.workspaces.has('user_id')) {
    ownerParts.push(`((p.user_id IS NULL OR p.user_id = '')
      AND p.workspace_id IN (SELECT id FROM workspaces WHERE user_id = ?))`);
    binds.push(userId);
  }
  if (!ownerParts.length) return 0;
  const row = await one(env, `SELECT COUNT(*) AS n FROM deliveries d
    JOIN posts p ON p.id = d.post_id
    WHERE d.status IN ('scheduled', 'retry_wait') AND (${ownerParts.join(' OR ')})`, binds);
  return num(row.n);
}

export async function performAdminUserAction(env, {
  actor, authMethod = 'session', targetId, action, body = {}, now = Date.now(),
} = {}) {
  if (!ADMIN_USER_ACTIONS.includes(action)) {
    throw adminValidationError(`action harus salah satu: ${ADMIN_USER_ACTIONS.join(', ')}`, 'invalid_admin_action');
  }
  const id = String(targetId ?? '').trim();
  if (!id || id.length > 128 || /[\u0000-\u001f\u007f/]/.test(id)) {
    throw adminValidationError('id pengguna tidak valid', 'invalid_user_id');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw adminValidationError('body wajib objek JSON', 'invalid_admin_body');
  }
  const reason = parseAdminReason(body);
  await ensureAdminSchema(env);
  const cols = await adminReadColumns(env);
  const target = await one(env, `SELECT id, name, email, plan, plan_expires_at,
      trial_ends_at, status, disabled_at, is_admin FROM users WHERE id = ?`, [id]);
  if (!target.id) return null;

  const before = adminUserSnapshot(target, now);
  const after = { ...before };
  const updates = {};
  const detail = {};
  let sessionsRevoked = 0;
  let heldDeliveries = 0;
  let alreadyInState = false;

  if (Number(target.is_admin) === 1 && (action === 'extend_trial' || action === 'change_plan')) {
    throw Object.assign(
      new Error('Akun pemilik/super admin adalah Agency permanen tanpa trial dan tidak bisa diubah paketnya'),
      { status: 409, code: 'owner_permanent_plan' });
  }
  if (action === 'extend_trial') {
    const days = parseAdminDays(body.days ?? body.trial_days);
    const currentEnd = target.trial_ends_at ? Date.parse(target.trial_ends_at) : NaN;
    const base = Number.isFinite(currentEnd) && currentEnd > now ? currentEnd : now;
    after.trial_ends_at = iso(base + days * 86400_000);
    updates.trial_ends_at = after.trial_ends_at;
    detail.days = days;
  } else if (action === 'change_plan') {
    let plan = String(body.plan ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (plan === 'trial') plan = 'pro_trial';
    if (plan === 'gratis') plan = 'free';
    if (!ADMIN_PLANS.includes(plan)) {
      throw adminValidationError(`plan harus salah satu: ${ADMIN_PLANS.join(', ')}`, 'invalid_plan');
    }
    const expiresRaw = body.plan_expires_at ?? body.expires_at ?? null;
    let expiresAt = null;
    if (expiresRaw != null && expiresRaw !== '') {
      const parsed = Date.parse(String(expiresRaw));
      if (!Number.isFinite(parsed) || parsed <= now) {
        throw adminValidationError('plan_expires_at wajib tanggal ISO di masa depan', 'invalid_plan_expires_at');
      }
      expiresAt = iso(parsed);
    } else if (body.duration_days != null && body.duration_days !== '') {
      expiresAt = iso(now + parseAdminDays(body.duration_days, { name: 'duration_days', max: 3650 }) * 86400_000);
    }
    if (plan === 'pro_trial') {
      // Pro Trial bukan paket tersimpan: paket berbayar dilepas dan
      // trial diperpanjang (bawaan 14 hari) agar paket efektifnya trial.
      after.plan = 'free';
      after.plan_expires_at = null;
      after.trial_ends_at = expiresAt || iso(now + 14 * 86400_000);
    } else if (plan === 'free') {
      // Turun ke Gratis mengakhiri trial juga, kalau tidak paket efektif
      // tetap Pro Trial selama trial masih berjalan.
      after.plan = 'free';
      after.plan_expires_at = null;
      if (target.trial_ends_at && Date.parse(target.trial_ends_at) > now) {
        after.trial_ends_at = iso(now);
      }
    } else {
      after.plan = plan;
      after.plan_expires_at = expiresAt;
    }
    updates.plan = after.plan;
    updates.plan_expires_at = after.plan_expires_at;
    if (after.trial_ends_at !== before.trial_ends_at) updates.trial_ends_at = after.trial_ends_at;
    detail.plan = plan;
  } else if (action === 'disable') {
    if (actor?.id && actor.id === id) {
      throw Object.assign(
        new Error('Super admin tidak bisa menonaktifkan akunnya sendiri'),
        { status: 403, code: 'cannot_disable_self' });
    }
    alreadyInState = before.status === 'disabled';
    after.status = 'disabled';
    after.disabled_at = alreadyInState ? before.disabled_at : iso(now);
    updates.status = 'disabled';
    updates.disabled_at = after.disabled_at;
    const sessionCols = await tableColumns(env, 'sessions');
    if (sessionCols.has('user_id')) {
      const row = await one(env, 'SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?', [id]);
      sessionsRevoked = num(row.n);
    }
    heldDeliveries = await countHeldDeliveries(env, cols, id);
    detail.sessions_revoked = sessionsRevoked;
    detail.scheduled_deliveries_held = heldDeliveries;
    detail.already_disabled = alreadyInState;
  } else if (action === 'enable') {
    alreadyInState = before.status === 'active';
    after.status = 'active';
    after.disabled_at = null;
    updates.status = 'active';
    updates.disabled_at = null;
    heldDeliveries = await countHeldDeliveries(env, cols, id);
    detail.scheduled_deliveries_released = heldDeliveries;
    detail.already_active = alreadyInState;
  }
  after.effective_plan = effectivePlanOf(
    { plan: after.plan, plan_expires_at: after.plan_expires_at, trial_ends_at: after.trial_ends_at, is_admin: target.is_admin, status: after.status }, now);

  const auditRow = buildAdminAuditRow({
    actor,
    action: `admin.user.${action}`,
    authMethod,
    now,
    targetType: 'user',
    targetId: id,
    before,
    after,
    reason,
    detail,
  });

  const setKeys = Object.keys(updates);
  if (cols.users.has('updated_at')) { updates.updated_at = iso(now); setKeys.push('updated_at'); }
  const statements = [
    env.DB.prepare(
      `UPDATE users SET ${setKeys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`
    ).bind(...setKeys.map((k) => updates[k]), id),
  ];
  if (action === 'disable') {
    const sessionCols = await tableColumns(env, 'sessions');
    if (sessionCols.has('user_id')) {
      statements.push(env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id));
    }
  }
  statements.push(adminAuditInsertStatement(env, auditRow));
  if (typeof env.DB.batch === 'function') await env.DB.batch(statements);
  else for (const statement of statements) await statement.run();

  return {
    action,
    audit_id: auditRow.id,
    reason,
    already_in_state: alreadyInState,
    effects: action === 'disable'
      ? { sessions_revoked: sessionsRevoked, scheduled_deliveries_held: heldDeliveries }
      : action === 'enable'
        ? { scheduled_deliveries_released: heldDeliveries }
        : {},
    user: {
      id: target.id,
      name: target.name || null,
      email: target.email || null,
      is_admin: Number(target.is_admin) === 1,
      ...after,
      plan_label: ADMIN_PLAN_LABELS[after.effective_plan],
      permanent: Number(target.is_admin) === 1 && after.status !== 'disabled',
      trial_active: Number(target.is_admin) !== 1 && !!(after.trial_ends_at && Date.parse(after.trial_ends_at) > now),
    },
  };
}

export async function handleAdminUserAction(env, {
  user, authMethod = 'session', method = 'POST', csrfGuard = null,
  targetId, action, body = {}, now = Date.now(),
} = {}) {
  const gate = await requireSuperAdmin(env,
    new Request(`https://bereskonten.invalid/v1/admin/users/action`, { method }),
    { user, authMethod, csrfGuard });
  if (!gate.ok) return gate.response;
  let result;
  try {
    result = await performAdminUserAction(env, {
      actor: user, authMethod, targetId, action, body, now,
    });
  } catch (error) { return adminErrorResponse(error); }
  if (!result) {
    return json({ error: { code: 'user_not_found', message: 'Pengguna tidak ditemukan' } }, 404);
  }
  return json({ data: result });
}

// Daftar audit log: hanya baca. Tidak ada endpoint ubah/hapus audit di
// mana pun, jadi log tidak bisa diubah lewat API (immutable).
export async function listAdminAuditLogs(env, query = {}) {
  const q = queryObject(query);
  const page = parseBoundedInt(q.page, { name: 'page', fallback: 1, min: 1, max: 100000 });
  const limit = parseBoundedInt(q.limit ?? q.per_page, { name: 'limit', fallback: 20, min: 1, max: 100 });
  const filters = {};
  for (const key of ['action', 'target_type', 'target_id', 'actor_user_id']) {
    const value = String(q[key] ?? '').trim();
    if (value.length > 128 || /[\u0000-\u001f\u007f]/.test(value)) {
      throw adminValidationError(`${key} maksimal 128 karakter tanpa karakter kontrol`);
    }
    if (value) filters[key] = value;
  }
  await ensureAdminSchema(env);
  const where = Object.keys(filters).map((k) => `${k} = ?`);
  const binds = Object.values(filters);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await one(env,
    `SELECT COUNT(*) AS total FROM admin_audit_logs ${whereSql}`, binds);
  const rows = await all(env, `SELECT id, actor_user_id, actor_email, action,
      auth_method, detail, target_type, target_id, before_value, after_value,
      reason, created_at FROM admin_audit_logs ${whereSql}
    ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`,
  [...binds, limit, (page - 1) * limit]);
  const parseJson = (value) => {
    if (!value) return null;
    try { return JSON.parse(value); } catch { return null; }
  };
  const total = num(totalRow.total);
  return {
    data: rows.map((row) => ({
      id: row.id,
      actor_user_id: row.actor_user_id || null,
      actor_email: row.actor_email || null,
      action: row.action,
      auth_method: row.auth_method || null,
      target_type: row.target_type || null,
      target_id: row.target_id || null,
      before: parseJson(row.before_value),
      after: parseJson(row.after_value),
      detail: parseJson(row.detail),
      reason: row.reason || null,
      created_at: row.created_at,
    })),
    total,
    page,
    limit,
    total_pages: Math.max(1, Math.ceil(total / limit)),
    filters,
  };
}

export async function handleAdminAuditLogs(env, {
  user, authMethod = 'session', query = {}, now = Date.now(),
} = {}) {
  const gate = await adminReadGate(env, user, authMethod, '/v1/admin/audit-logs');
  if (!gate.ok) return gate.response;
  let result;
  try { result = await listAdminAuditLogs(env, query); }
  catch (error) { return adminErrorResponse(error); }
  await recordAdminAudit(env, {
    actor: user, action: 'admin.audit.list', authMethod, now,
    detail: { page: result.page, limit: result.limit, total: result.total },
  });
  return json(result);
}

// GET /v1/admin/summary — gerbang requireSuperAdmin di entry sudah jalan;
// di sini role dicek lagi dari database sebagai pertahanan berlapis.
export async function handleAdminSummary(env, { user, authMethod = 'session', now = Date.now(), operations=false } = {}) {
  const gate = await requireSuperAdmin(env,
    new Request('https://bereskonten.invalid/v1/admin/summary'),
    { user, authMethod });
  if (!gate.ok) return gate.response;
  if (operations && authMethod!=='session') return json({error:{code:'session_required',message:'Masuk sebagai super admin.'}},403);
  const data = operations ? await operationsSnapshot(env,now) : await getAdminSummary(env, { now });
  await recordAdminAudit(env, {
    actor: user, action: operations ? 'admin.operations.view' : 'admin.summary.view', authMethod, now,
  });
  return json({ data });
}

async function count(env, sql) { try { const r = await env.DB.prepare(sql).first(); return Number(r?.n || 0); } catch { return 0; } }
export async function handleAdmin(env, request, path) {
  if (path !== '/admin') return null;
  const user = await currentUser(env, request).catch(() => null);
  if (!user) return new Response(null, { status: 302, headers: { location: '/login' } });
  if (!(await isSuperAdmin(env, user)))
    return new Response('Khusus admin.', { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const [users, workspaces, accounts, posts, scheduled, published] = await Promise.all([
    count(env, 'SELECT COUNT(*) n FROM users'), count(env, 'SELECT COUNT(*) n FROM workspaces'),
    count(env, 'SELECT COUNT(*) n FROM destinations'), count(env, 'SELECT COUNT(*) n FROM posts'),
    count(env, "SELECT COUNT(*) n FROM posts WHERE status='scheduled'"), count(env, "SELECT COUNT(*) n FROM posts WHERE status IN ('published','sent')"),
  ]);
  let list = [];
  try { list = (await env.DB.prepare(`SELECT u.name,u.email,u.provider,u.plan,u.trial_ends_at,u.created_at,
    (SELECT COUNT(*) FROM destinations d WHERE d.user_id=u.id) accounts,
    (SELECT COUNT(*) FROM posts p WHERE p.user_id=u.id) posts FROM users u ORDER BY u.created_at DESC LIMIT 100`).all()).results || []; } catch {}
  const card = (t, v) => `<div style="background:#fff;border:1px solid #e2e6ed;border-radius:8px;padding:16px"><div style="color:#4a5568">${t}</div><div style="font-size:28px;font-weight:700;color:#14213d">${v}</div></div>`;
  const rows = list.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.provider)}</td><td>${esc(u.plan || (u.trial_ends_at && new Date(u.trial_ends_at) > new Date() ? 'Pro Trial' : 'Free'))}</td><td>${esc(u.trial_ends_at ? String(u.trial_ends_at).slice(0,10) : '-')}</td><td>${u.accounts}</td><td>${u.posts}</td><td>${esc(String(u.created_at||'').slice(0,10))}</td></tr>`).join('');
  return new Response(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Admin · BeresKonten</title><link rel="icon" href="/favicon.ico"></head>
<body style="font-family:system-ui,sans-serif;background:#f6f7fa;margin:0;padding:24px;color:#14213d"><main style="max-width:1100px;margin:auto">
<h1>Dashboard Master Admin</h1><p><a href="/dashboard">Kembali ke dashboard</a></p>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px">${card('Pengguna',users)}${card('Workspace',workspaces)}${card('Akun sosial',accounts)}${card('Post',posts)}${card('Terjadwal',scheduled)}${card('Terbit',published)}</div>
<h2>Pengguna</h2><div style="overflow:auto;background:#fff;border:1px solid #e2e6ed;border-radius:8px"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Nama</th><th>Email</th><th>Login</th><th>Paket</th><th>Trial sampai</th><th>Akun</th><th>Post</th><th>Daftar</th></tr></thead><tbody>${rows}</tbody></table></div>
<style>th,td{padding:10px;text-align:left;border-bottom:1px solid #e2e6ed}</style></main></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
