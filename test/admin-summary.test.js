import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  ensureAdminSchema, isSuperAdmin, requireSuperAdmin, getAdminSummary, handleAdminSummary,
} from '../apps/api/src/admin.js';

// Shim D1 minimal di atas SQLite bawaan Node (sejalan test billing).
function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return {
        _binds: [],
        bind(...args) { this._binds = args; return this; },
        async run() {
          const info = db.prepare(sql).run(...this._binds.map((v) => v ?? null));
          return { success: true, meta: { changes: Number(info.changes) } };
        },
        async first() { return db.prepare(sql).get(...this._binds.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._binds.map((v) => v ?? null)) }; },
      };
    },
    async batch(statements) {
      const out = [];
      db.exec('BEGIN');
      try { for (const st of statements) out.push(await st.run()); db.exec('COMMIT'); }
      catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
      return out;
    },
  };
  return { DB, _db: db, ...extra };
}

const NOW = Date.parse('2026-12-31T12:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();
const DAY = 86400_000;

async function seed(env) {
  const db = env._db;
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, name TEXT, provider TEXT,
      plan TEXT, plan_expires_at TEXT, trial_ends_at TEXT, is_admin INTEGER DEFAULT 0,
      created_at TEXT);
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, created_at TEXT);
    CREATE TABLE workspace_members (id TEXT PRIMARY KEY, workspace_id TEXT, user_id TEXT, role TEXT);
    CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, user_id TEXT, workspace_id TEXT, created_at TEXT);
    CREATE TABLE posts (id TEXT PRIMARY KEY, status TEXT, user_id TEXT, created_at TEXT);
    CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT, status TEXT, created_at TEXT);
    CREATE TABLE qris_invoices (id TEXT PRIMARY KEY, user_id TEXT, plan TEXT, amount_idr INTEGER,
      status TEXT, paid_at TEXT, created_at TEXT);
    CREATE TABLE billing_vouchers (code TEXT PRIMARY KEY, active INTEGER);
    CREATE TABLE billing_voucher_redemptions (id TEXT PRIMARY KEY, status TEXT);
    CREATE TABLE error_logs (id TEXT PRIMARY KEY, code TEXT, message TEXT, created_at TEXT);
  `);
  const user = db.prepare('INSERT INTO users VALUES (?,?,?,?,?,?,?,?,?)');
  // Super admin/pemilik: Agency permanen, trial lama dinormalisasi.
  user.run('u-admin', 'boss@example.test', 'Boss', 'google', null, null, iso(NOW + 5 * DAY), 1, iso(NOW - 40 * DAY));
  // Super admin kedua: juga pemilik permanen, bukan paket berbayar.
  user.run('u-super2', 'super2@example.test', 'Super2', 'email', 'pro', iso(NOW + 20 * DAY), null, 1, iso(NOW - 3 * DAY));
  // User biasa paket kedaluwarsa -> free; baru daftar.
  user.run('u-free', 'free@example.test', 'Free', 'email', 'starter', iso(NOW - DAY), iso(NOW - DAY), 0, iso(NOW - DAY));
  db.prepare('INSERT INTO workspaces VALUES (?,?,?,?)').run('w1', 'u-admin', 'Main', iso(NOW));
  db.prepare('INSERT INTO workspace_members VALUES (?,?,?,?)').run('m1', 'w1', 'u-admin', 'owner');
  db.prepare('INSERT INTO workspace_members VALUES (?,?,?,?)').run('m2', 'w1', 'u-free', 'member');
  const dest = db.prepare('INSERT INTO destinations VALUES (?,?,?,?,?)');
  dest.run('d1', 'instagram', 'u-admin', 'w1', iso(NOW));
  dest.run('d2', 'instagram', 'u-free', 'w1', iso(NOW));
  dest.run('d3', 'tiktok', 'u-free', 'w1', iso(NOW));
  const post = db.prepare('INSERT INTO posts VALUES (?,?,?,?)');
  post.run('p1', 'published', 'u-admin', iso(NOW));
  post.run('p2', 'scheduled', 'u-free', iso(NOW));
  post.run('p3', 'scheduled', 'u-free', iso(NOW));
  const del = db.prepare('INSERT INTO deliveries VALUES (?,?,?,?)');
  del.run('dl1', 'p1', 'sent', iso(NOW));
  del.run('dl2', 'p2', 'failed', iso(NOW));
  const inv = db.prepare('INSERT INTO qris_invoices VALUES (?,?,?,?,?,?,?)');
  inv.run('i1', 'u-super2', 'pro', 19912, 'paid', iso(NOW - 2 * DAY), iso(NOW - 2 * DAY));
  inv.run('i2', 'u-free', 'starter', 9905, 'paid', iso(NOW - 40 * DAY), iso(NOW - 40 * DAY));
  inv.run('i3', 'u-free', 'starter', 9910, 'pending', null, iso(NOW));
  inv.run('i4', 'u-free', 'basic', 14900, 'expired', null, iso(NOW - 9 * DAY));
  db.prepare('INSERT INTO billing_vouchers VALUES (?,?)').run('HEMAT10', 1);
  db.prepare('INSERT INTO billing_vouchers VALUES (?,?)').run('MATI', 0);
  db.prepare('INSERT INTO billing_voucher_redemptions VALUES (?,?)').run('r1', 'redeemed');
  const err = db.prepare('INSERT INTO error_logs VALUES (?,?,?,?)');
  err.run('e1', 'db_error', 'x', iso(NOW - 3600_000));
  err.run('e2', 'db_error', 'x', iso(NOW - 3 * DAY));
  err.run('e3', 'timeout', 'x', iso(NOW - 20 * DAY));
}

test('ringkasan super admin: user, workspace, akun, post, revenue, voucher, error', async () => {
  const env = makeEnv();
  await seed(env);
  const s = await getAdminSummary(env, { now: NOW });
  assert.equal(s.users.total, 3);
  assert.equal(s.users.new_7d, 2);
  assert.equal(s.users.new_30d, 2);
  assert.equal(s.users.trial_active, 0);
  assert.equal(s.users.paid_active, 0);
  assert.equal(s.users.owner_permanent, 2);
  assert.equal(s.users.free, 1);
  assert.deepEqual(s.users.by_plan, { agency: 2, free: 1 });
  assert.deepEqual(s.users.by_provider, { email: 2, google: 1 });
  assert.deepEqual(s.workspaces, { total: 1, members: 2 });
  assert.deepEqual(s.accounts, { total: 3, by_platform: { instagram: 2, tiktok: 1 } });
  assert.deepEqual(s.posts, { total: 3, by_status: { scheduled: 2, published: 1 } });
  assert.deepEqual(s.deliveries, { total: 2, by_status: { sent: 1, failed: 1 } });
  assert.equal(s.revenue.paid_total_idr, 19912 + 9905);
  assert.equal(s.revenue.paid_count, 2);
  assert.equal(s.revenue.paid_30d_idr, 19912);
  assert.equal(s.revenue.pending_count, 1);
  assert.equal(s.revenue.pending_total_idr, 9910);
  assert.deepEqual(s.revenue.by_plan, [
    { plan: 'pro', count: 1, total_idr: 19912 },
    { plan: 'starter', count: 1, total_idr: 9905 },
  ]);
  assert.deepEqual(s.vouchers, { total: 2, active: 1, redeemed: 1 });
  assert.deepEqual(s.errors, { last_24h: 1, last_7d: 2, by_code_7d: { db_error: 2 } });
});

test('hanya super admin dari database: env email dan spoof klien ditolak', async () => {
  const env = makeEnv({ ADMIN_EMAILS: 'free@example.test' });
  await seed(env);
  assert.equal(await isSuperAdmin(env, { id: 'u-admin' }), true);
  assert.equal(await isSuperAdmin(env, { id: 'u-super2' }), true);
  assert.equal(await isSuperAdmin(env, { id: 'u-free', email: 'free@example.test' }), false);
  assert.equal(await isSuperAdmin(env, { id: 'u-free', is_admin: 1, role: 'super_admin' }), false);
  assert.equal(await isSuperAdmin(env, { email: 'boss@example.test', is_admin: 1 }), false);
  assert.equal(await isSuperAdmin(env, null), false);

  const denied = await handleAdminSummary(env, {
    user: { id: 'u-free', email: 'free@example.test' }, authMethod: 'session', now: NOW,
  });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).error.code, 'super_admin_required');

  const anon = await handleAdminSummary(env, { user: null, now: NOW });
  assert.equal(anon.status, 401);
});

test('pembacaan ringkasan tercatat di audit log tanpa secret', async () => {
  const env = makeEnv();
  await seed(env);
  const res = await handleAdminSummary(env, {
    user: { id: 'u-admin', email: 'boss@example.test' }, authMethod: 'api_key', now: NOW,
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.users.total, 3);
  assert.equal(JSON.stringify(body).includes('boss@example.test'), false);
  const audit = env._db.prepare('SELECT * FROM admin_audit_logs').all();
  assert.equal(audit.length, 1);
  assert.equal(audit[0].action, 'admin.summary.view');
  assert.equal(audit[0].actor_user_id, 'u-admin');
  assert.equal(audit[0].auth_method, 'api_key');
});

test('DB kosong/tabel belum ada: ringkasan nol, tidak meledak', async () => {
  const env = makeEnv();
  env._db.exec('CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT)');
  await ensureAdminSchema(env);
  const s = await getAdminSummary(env, { now: NOW });
  assert.equal(s.users.total, 0);
  assert.equal(s.revenue.paid_total_idr, 0);
  assert.deepEqual(s.accounts.by_platform, {});
});


test('middleware requireSuperAdmin: 401 tanpa login, 403 user biasa, 200 super admin', async () => {
  const env = makeEnv();
  await seed(env);
  const req = () => new Request('https://bereskonten.test/v1/admin/summary');
  const anon = await requireSuperAdmin(env, req(), { user: null });
  assert.equal(anon.ok, false);
  assert.equal(anon.response.status, 401);
  const ordinary = await requireSuperAdmin(env, req(), {
    user: { id: 'u-free', role: 'admin', account_type: 'agency' },
  });
  assert.equal(ordinary.ok, false);
  assert.equal(ordinary.response.status, 403);
  const ok = await requireSuperAdmin(env, req(), { user: { id: 'u-admin' } });
  assert.equal(ok.ok, true);
});

test('middleware CSRF: aksi sesi POST/PATCH wajib token, API key bebas CSRF', async () => {
  const env = makeEnv();
  await seed(env);
  for (const method of ['POST', 'PATCH']) {
    const req = new Request('https://bereskonten.test/v1/admin/users/u-free', { method });
    const denied = await requireSuperAdmin(env, req, {
      user: { id: 'u-admin' }, authMethod: 'session', csrfGuard: async () => false,
    });
    assert.equal(denied.response.status, 403);
    assert.equal((await denied.response.json()).error.code, 'csrf_failed');
    const allowed = await requireSuperAdmin(env, req, {
      user: { id: 'u-admin' }, authMethod: 'session', csrfGuard: async () => true,
    });
    assert.equal(allowed.ok, true);
    const apiKey = await requireSuperAdmin(env, req, {
      user: { id: 'u-admin' }, authMethod: 'api_key',
    });
    assert.equal(apiKey.ok, true);
  }
});
