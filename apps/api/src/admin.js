// Super admin BeresKonten: keamanan tahap 1, database tahap 2, ringkasan.
// Hanya super admin dari database: users.is_admin = 1, ditetapkan lewat
// migrasi/database, tidak lewat API, env, atau data kiriman klien.
// Pemeriksaan selalu di backend; role workspace (owner/admin/member) dan
// account_type publik (kreator/freelancer/agency) tidak memberi akses ini.
// Setiap pembacaan ringkasan dicatat ke admin_audit_logs.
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
  ]);
  // Tahap 2: audit log diperluas target + nilai sebelum/sesudah + alasan.
  // Baris lama tetap utuh, kolom baru kosong untuk aksi lama.
  await addMissingColumns(env, 'admin_audit_logs', [
    ['target_type', 'TEXT'], ['target_id', 'TEXT'],
    ['before_value', 'TEXT'], ['after_value', 'TEXT'], ['reason', 'TEXT'],
  ]);
  if (usersReady) {
    // Data lama tanpa status dianggap aktif; tidak ada akun yang
    // tiba-tiba nonaktif karena migrasi.
    await env.DB.prepare(
      "UPDATE users SET status = 'active' WHERE status IS NULL OR status = ''"
    ).run().catch(() => {});
    for (const sql of ADMIN_STAGE2_INDEXES) {
      try { await env.DB.prepare(sql).run(); } catch {}
    }
    await env.DB.prepare('INSERT OR IGNORE INTO admin_migrations (id, applied_at) VALUES (?, ?)')
      .bind(ADMIN_STAGE2_MIGRATION_ID, new Date().toISOString()).run().catch(() => {});
  }
  // Migrasi bootstrap satu kali: akun pemilik lama yang sebelumnya lolos
  // lewat email hardcoded kini ditetapkan di database. Setelah migrasi ini
  // tercatat, penetapan super admin hanya lewat database/migrasi berikutnya.
  const bootstrapId = '2026-12-31-super-admin-bootstrap';
  const applied = await env.DB.prepare('SELECT id FROM admin_migrations WHERE id = ?')
    .bind(bootstrapId).first().catch(() => null);
  if (!applied) {
    await env.DB.prepare('UPDATE users SET is_admin = 1 WHERE lower(email) = ?')
      .bind('devnoca@gmail.com').run().catch(() => {});
    await env.DB.prepare('INSERT OR IGNORE INTO admin_migrations (id, applied_at) VALUES (?, ?)')
      .bind(bootstrapId, new Date().toISOString()).run().catch(() => {});
  }
}

export async function isSuperAdmin(env, user) {
  if (!user?.id) return false;
  await ensureAdminSchema(env).catch(() => {});
  const row = await env.DB.prepare('SELECT is_admin FROM users WHERE id = ?')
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

export async function recordAdminAudit(env, {
  actor, action, authMethod = null, detail = null,
  targetType = null, targetId = null, before = null, after = null,
  reason = null, now = Date.now(),
}) {
  await ensureAdminSchema(env);
  const row = {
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
  await env.DB.prepare(
    `INSERT INTO admin_audit_logs (id, actor_user_id, actor_email, action, auth_method,
       detail, target_type, target_id, before_value, after_value, reason, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(row.id, row.actor_user_id, row.actor_email, row.action,
    row.auth_method, row.detail, row.target_type, row.target_id,
    row.before_value, row.after_value, row.reason, row.created_at).run();
  return row;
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

  const users = await one(env, `SELECT COUNT(*) total,
    SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) new_7d,
    SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) new_30d,
    SUM(CASE WHEN trial_ends_at > ? THEN 1 ELSE 0 END) trial_active,
    SUM(CASE WHEN plan IS NOT NULL AND plan NOT IN ('', 'free')
      AND (plan_expires_at IS NULL OR plan_expires_at > ?) THEN 1 ELSE 0 END) paid_active
    FROM users`, [d7, d30, nowIso, nowIso]);
  const byPlan = await all(env, `SELECT CASE
      WHEN plan IS NOT NULL AND plan NOT IN ('', 'free')
        AND (plan_expires_at IS NULL OR plan_expires_at > ?) THEN plan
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
      paid_active: paidActive,
      free: Math.max(0, totalUsers - trialActive - paidActive),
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

// GET /v1/admin/summary — gerbang requireSuperAdmin di entry sudah jalan;
// di sini role dicek lagi dari database sebagai pertahanan berlapis.
export async function handleAdminSummary(env, { user, authMethod = 'session', now = Date.now() } = {}) {
  const gate = await requireSuperAdmin(env,
    new Request('https://bereskonten.invalid/v1/admin/summary'),
    { user, authMethod });
  if (!gate.ok) return gate.response;
  const data = await getAdminSummary(env, { now });
  await recordAdminAudit(env, {
    actor: user, action: 'admin.summary.view', authMethod, now,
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
