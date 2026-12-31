import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  handleAdminRequest, performAdminUserAction, listAdminAuditLogs,
  isUserDisabled, postOwnerDisabled,
} from '../apps/api/src/admin.js';
import { currentUser, createSession } from '../apps/api/src/google-auth.js';

// Shim D1 minimal di atas SQLite bawaan Node, termasuk batch atomik.
function makeEnv() {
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
      db.exec('BEGIN');
      try {
        const out = [];
        for (const st of statements) out.push(await st.run());
        db.exec('COMMIT');
        return out;
      } catch (err) { db.exec('ROLLBACK'); throw err; }
    },
  };
  return { DB, _db: db };
}

const NOW = Date.parse('2026-12-31T12:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();
const DAY = 86400_000;
const ADMIN = { id: 'u-admin', email: 'boss@example.test' };

function seed(env) {
  const db = env._db;
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, name TEXT, picture TEXT,
      provider TEXT, account_type TEXT, mode TEXT, timezone TEXT,
      password_hash TEXT, email_verified_at TEXT, plan TEXT, plan_expires_at TEXT,
      trial_ends_at TEXT, is_admin INTEGER DEFAULT 0, status TEXT,
      disabled_at TEXT, google_email TEXT, google_connected_at TEXT,
      onboarded_at TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT, expires_at TEXT, created_at TEXT);
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT,
      colour TEXT, timezone TEXT, is_default INTEGER, created_at TEXT);
    CREATE TABLE workspace_members (id TEXT PRIMARY KEY, workspace_id TEXT,
      user_id TEXT, email TEXT, role TEXT, created_at TEXT);
    CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, name TEXT,
      chat_id TEXT, username TEXT, user_id TEXT, workspace_id TEXT,
      connection_id TEXT, metadata TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE connections (id TEXT PRIMARY KEY, platform TEXT,
      access_token TEXT, refresh_token TEXT, expires_at TEXT, user_id TEXT,
      workspace_id TEXT, created_at TEXT);
    CREATE TABLE posts (id TEXT PRIMARY KEY, text TEXT, title TEXT,
      media_url TEXT, link_url TEXT, status TEXT, scheduled_at TEXT,
      user_id TEXT, workspace_id TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT,
      destination_id TEXT, status TEXT, scheduled_at TEXT, published_at TEXT,
      error TEXT, created_at TEXT, updated_at TEXT);
  `);
  const user = db.prepare(`INSERT INTO users (id,email,name,provider,plan,
    plan_expires_at,trial_ends_at,is_admin,status,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  user.run('u-admin', 'boss@example.test', 'Boss', 'google', null, null, iso(NOW + 3 * DAY), 1, 'active', iso(NOW - 40 * DAY), iso(NOW));
  user.run('u-ani', 'ani@example.test', 'Ani', 'email', null, null, iso(NOW + 2 * DAY), 0, 'active', iso(NOW - 5 * DAY), iso(NOW));
  user.run('u-budi', 'budi@example.test', 'Budi', 'email', 'pro', iso(NOW + 20 * DAY), iso(NOW - DAY), 0, 'active', iso(NOW - 4 * DAY), iso(NOW));
  db.prepare('INSERT INTO sessions VALUES (?,?,?,?)')
    .run('11111111-1111-4111-8111-111111111111', 'u-ani', iso(NOW + 30 * DAY), iso(NOW));
  db.prepare('INSERT INTO sessions VALUES (?,?,?,?)')
    .run('22222222-2222-4222-8222-222222222222', 'u-ani', iso(NOW + 30 * DAY), iso(NOW));
  db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)')
    .run('w-ani', 'u-ani', 'Workspace Ani', 'Biru', 'Asia/Jakarta', 1, iso(NOW));
  const post = db.prepare('INSERT INTO posts VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  post.run('p-ani', 'Post Ani', null, null, null, 'scheduled', iso(NOW + DAY), 'u-ani', 'w-ani', iso(NOW), iso(NOW));
  post.run('p-legacy', 'Post lama', null, null, null, 'scheduled', iso(NOW + DAY), null, 'w-ani', iso(NOW), iso(NOW));
  const delivery = db.prepare('INSERT INTO deliveries VALUES (?,?,?,?,?,?,?,?,?)');
  delivery.run('dl-ani', 'p-ani', 'd1', 'scheduled', iso(NOW + DAY), null, null, iso(NOW), iso(NOW));
  delivery.run('dl-legacy', 'p-legacy', 'd1', 'retry_wait', iso(NOW + DAY), null, 'gagal', iso(NOW), iso(NOW));
}

const act = (env, path, body, extra = {}) => handleAdminRequest(env, {
  user: ADMIN, authMethod: 'api_key', method: 'POST', path, body, now: NOW, ...extra,
});
const auditRows = (env) => env._db.prepare(
  'SELECT * FROM admin_audit_logs ORDER BY created_at, rowid').all();

test('401 tanpa login, 403 user biasa dan spoof role, 200 super admin', async () => {
  const env = makeEnv(); seed(env);
  const noLogin = await handleAdminRequest(env, {
    user: null, method: 'POST', path: '/v1/admin/users/u-ani/disable',
    body: { reason: 'uji' }, now: NOW,
  });
  assert.equal(noLogin.status, 401);
  for (const fake of [
    { id: 'u-ani', email: 'ani@example.test' },
    { id: 'u-ani', email: 'boss@example.test', is_admin: 1, role: 'super_admin' },
  ]) {
    const res = await handleAdminRequest(env, {
      user: fake, authMethod: 'api_key', method: 'POST',
      path: '/v1/admin/users/u-budi/disable', body: { reason: 'uji spoof' }, now: NOW,
    });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error.code, 'super_admin_required');
  }
  const ok = await act(env, '/v1/admin/users/u-ani/extend-trial', { days: 7, reason: 'kompensasi gangguan' });
  assert.equal(ok.status, 200);
});

test('aksi sesi tanpa CSRF ditolak, dengan CSRF lolos', async () => {
  const env = makeEnv(); seed(env);
  const denied = await handleAdminRequest(env, {
    user: ADMIN, authMethod: 'session', method: 'POST',
    path: '/v1/admin/users/u-ani/disable', body: { reason: 'uji csrf' },
    csrfGuard: async () => false, now: NOW,
  });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).error.code, 'csrf_failed');
  const allowed = await handleAdminRequest(env, {
    user: ADMIN, authMethod: 'session', method: 'POST',
    path: '/v1/admin/users/u-ani/disable', body: { reason: 'uji csrf' },
    csrfGuard: async () => true, now: NOW,
  });
  assert.equal(allowed.status, 200);
});

test('perpanjang trial dari akhir trial berjalan, alasan wajib, audit lengkap', async () => {
  const env = makeEnv(); seed(env);
  const noReason = await act(env, '/v1/admin/users/u-ani/extend-trial', { days: 7 });
  assert.equal(noReason.status, 400);
  assert.equal((await noReason.json()).error.code, 'reason_required');
  const badDays = await act(env, '/v1/admin/users/u-ani/extend-trial', { days: 0, reason: 'uji hari' });
  assert.equal(badDays.status, 400);

  const res = await act(env, '/v1/admin/users/u-ani/extend-trial', { days: 7, reason: 'kompensasi gangguan' });
  const { data } = await res.json();
  assert.equal(data.user.trial_ends_at, iso(NOW + 9 * DAY)); // sisa 2 hari + 7
  assert.equal(data.user.effective_plan, 'pro_trial');
  const [row] = auditRows(env);
  assert.equal(row.action, 'admin.user.extend_trial');
  assert.equal(row.actor_user_id, 'u-admin');
  assert.equal(row.target_type, 'user');
  assert.equal(row.target_id, 'u-ani');
  assert.equal(row.reason, 'kompensasi gangguan');
  assert.equal(JSON.parse(row.before_value).trial_ends_at, iso(NOW + 2 * DAY));
  assert.equal(JSON.parse(row.after_value).trial_ends_at, iso(NOW + 9 * DAY));
  assert.ok(row.created_at);
});

test('ubah paket: berbayar, gratis mengakhiri trial, pro_trial, validasi', async () => {
  const env = makeEnv(); seed(env);
  const paid = await handleAdminRequest(env, {
    user: ADMIN, authMethod: 'api_key', method: 'PATCH',
    path: '/v1/admin/users/u-ani/plan',
    body: { plan: 'starter', duration_days: 30, reason: 'pembayaran manual terkonfirmasi' }, now: NOW,
  });
  assert.equal(paid.status, 200);
  const paidData = (await paid.json()).data;
  assert.equal(paidData.user.plan, 'starter');
  assert.equal(paidData.user.plan_expires_at, iso(NOW + 30 * DAY));
  assert.equal(paidData.user.effective_plan, 'starter');

  const badPlan = await handleAdminRequest(env, {
    user: ADMIN, authMethod: 'api_key', method: 'PATCH',
    path: '/v1/admin/users/u-ani/plan', body: { plan: 'sultan', reason: 'uji paket' }, now: NOW,
  });
  assert.equal(badPlan.status, 400);
  const pastExpiry = await handleAdminRequest(env, {
    user: ADMIN, authMethod: 'api_key', method: 'PATCH',
    path: '/v1/admin/users/u-ani/plan',
    body: { plan: 'pro', plan_expires_at: iso(NOW - DAY), reason: 'uji tanggal' }, now: NOW,
  });
  assert.equal(pastExpiry.status, 400);

  const free = await performAdminUserAction(env, {
    actor: ADMIN, authMethod: 'api_key', targetId: 'u-budi', action: 'change_plan',
    body: { plan: 'free', reason: 'refund dan turun paket' }, now: NOW,
  });
  assert.equal(free.user.effective_plan, 'free');

  const trial = await performAdminUserAction(env, {
    actor: ADMIN, authMethod: 'api_key', targetId: 'u-budi', action: 'change_plan',
    body: { plan: 'pro_trial', reason: 'uji coba ulang' }, now: NOW,
  });
  assert.equal(trial.user.effective_plan, 'pro_trial');
  assert.equal(trial.user.trial_ends_at, iso(NOW + 14 * DAY));

  const actions = auditRows(env).map((r) => r.action);
  assert.deepEqual(actions, [
    'admin.user.change_plan', 'admin.user.change_plan', 'admin.user.change_plan',
  ]);
});

test('nonaktifkan: sesi dicabut, login/API key/cron ditahan, audit efek', async () => {
  const env = makeEnv(); seed(env);
  const res = await act(env, '/v1/admin/users/u-ani/disable', { reason: 'spam berulang' });
  assert.equal(res.status, 200);
  const { data } = await res.json();
  assert.equal(data.user.status, 'disabled');
  assert.equal(data.effects.sessions_revoked, 2);
  assert.equal(data.effects.scheduled_deliveries_held, 2); // post sendiri + legacy workspace
  assert.equal(env._db.prepare("SELECT COUNT(*) n FROM sessions WHERE user_id='u-ani'").get().n, 0);
  // Delivery ditahan, bukan digagalkan/dibatalkan.
  assert.deepEqual(
    env._db.prepare('SELECT status FROM deliveries ORDER BY id').all().map((r) => r.status),
    ['scheduled', 'retry_wait']);
  assert.equal(await isUserDisabled(env, 'u-ani'), true);
  assert.equal(await postOwnerDisabled(env, { user_id: 'u-ani', workspace_id: 'w-ani' }), true);
  assert.equal(await postOwnerDisabled(env, { user_id: null, workspace_id: 'w-ani' }), true);
  assert.equal(await postOwnerDisabled(env, { user_id: 'u-budi', workspace_id: null }), false);
  // Sesi baru tidak bisa dibuat lewat jalur login mana pun.
  await assert.rejects(() => createSession(env, 'u-ani'),
    (err) => err.code === 'account_disabled');
  const [row] = auditRows(env);
  assert.equal(row.action, 'admin.user.disable');
  assert.equal(JSON.parse(row.before_value).status, 'active');
  assert.equal(JSON.parse(row.after_value).status, 'disabled');
  assert.equal(JSON.parse(row.detail).sessions_revoked, 2);

  // Nonaktifkan lagi = no-op tercatat, bukan error.
  const again = await act(env, '/v1/admin/users/u-ani/disable', { reason: 'masih spam' });
  assert.equal(again.status, 200);
  assert.equal((await again.json()).data.already_in_state, true);
});

test('sesi lama akun nonaktif dicabut saat dibaca', async () => {
  const env = makeEnv(); seed(env);
  env._db.prepare("UPDATE users SET status='disabled' WHERE id='u-ani'").run();
  const req = new Request('https://bereskonten.invalid/dashboard', {
    headers: { cookie: 'bk_session=11111111-1111-4111-8111-111111111111' },
  });
  assert.equal(await currentUser(env, req), null);
  assert.equal(env._db.prepare('SELECT COUNT(*) n FROM sessions').get().n, 1);
});

test('aktifkan lagi melepas penahanan, status endpoint alias jalan', async () => {
  const env = makeEnv(); seed(env);
  await act(env, '/v1/admin/users/u-ani/disable', { reason: 'spam berulang' });
  const res = await handleAdminRequest(env, {
    user: ADMIN, authMethod: 'api_key', method: 'PATCH',
    path: '/v1/admin/users/u-ani/status',
    body: { status: 'active', reason: 'banding diterima' }, now: NOW,
  });
  assert.equal(res.status, 200);
  const { data } = await res.json();
  assert.equal(data.user.status, 'active');
  assert.equal(data.user.disabled_at, null);
  assert.equal(data.effects.scheduled_deliveries_released, 2);
  assert.equal(await isUserDisabled(env, 'u-ani'), false);
  assert.ok(await createSession(env, 'u-ani'));
  assert.deepEqual(auditRows(env).map((r) => r.action),
    ['admin.user.disable', 'admin.user.enable']);
});

test('super admin tidak bisa menonaktifkan dirinya sendiri', async () => {
  const env = makeEnv(); seed(env);
  const res = await act(env, '/v1/admin/users/u-admin/disable', { reason: 'uji diri sendiri' });
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error.code, 'cannot_disable_self');
  assert.equal(env._db.prepare("SELECT status FROM users WHERE id='u-admin'").get().status, 'active');
  assert.equal(auditRows(env).length, 0);
});

test('target tidak ditemukan 404, method salah 405, audit immutable', async () => {
  const env = makeEnv(); seed(env);
  const missing = await act(env, '/v1/admin/users/u-hantu/disable', { reason: 'uji target' });
  assert.equal(missing.status, 404);
  const wrongMethod = await handleAdminRequest(env, {
    user: ADMIN, authMethod: 'api_key', method: 'GET',
    path: '/v1/admin/users/u-ani/disable', now: NOW,
  });
  assert.equal(wrongMethod.status, 405);
  for (const method of ['PATCH', 'DELETE', 'POST']) {
    const res = await handleAdminRequest(env, {
      user: ADMIN, authMethod: 'api_key', method,
      path: '/v1/admin/audit-logs/abc', body: { reason: 'coba ubah audit' }, now: NOW,
    });
    assert.equal(res.status, 405);
    assert.equal((await res.json()).error.code, 'audit_immutable');
  }
});

test('daftar audit log bisa dibaca dan difilter tanpa secret', async () => {
  const env = makeEnv(); seed(env);
  await act(env, '/v1/admin/users/u-ani/extend-trial', { days: 3, reason: 'kompensasi' });
  await act(env, '/v1/admin/users/u-ani/disable', { reason: 'spam berulang' });
  const list = await listAdminAuditLogs(env, { target_id: 'u-ani', limit: 10 });
  assert.equal(list.total, 2);
  assert.equal(list.data[0].action, 'admin.user.disable');
  assert.equal(list.data[0].reason, 'spam berulang');
  assert.equal(list.data[0].before.status, 'active');
  assert.equal(list.data[0].after.status, 'disabled');
  assert.ok(!JSON.stringify(list).includes('password_hash'));
  const filtered = await listAdminAuditLogs(env, { action: 'admin.user.extend_trial' });
  assert.equal(filtered.total, 1);
});

test('integrasi entry: aksi admin via API key, key akun nonaktif ditolak', async () => {
  const { createHash } = await import('node:crypto');
  const worker = (await import('../apps/api/src/index.js')).default;
  const env = makeEnv(); seed(env);
  const sha = (v) => createHash('sha256').update(v).digest('hex');
  env._db.exec(`CREATE TABLE api_keys (id TEXT PRIMARY KEY, name TEXT,
    key_hash TEXT, user_id TEXT, scopes TEXT, expires_at TEXT,
    last_used_at TEXT, revoked_at TEXT, created_at TEXT)`);
  const key = env._db.prepare('INSERT INTO api_keys VALUES (?,?,?,?,?,?,?,?,?)');
  key.run('k-admin', 'admin', sha('bk_admin_test'), 'u-admin', 'read,write,admin', null, null, null, iso(NOW));
  key.run('k-ani', 'ani', sha('bk_ani_test'), 'u-ani', 'read,write', null, null, null, iso(NOW));
  const call = (path, { method = 'GET', key: apiKey, body } = {}) => worker.fetch(
    new Request(`https://bereskonten.invalid${path}`, {
      method,
      headers: {
        ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
        'content-type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    }), env, { waitUntil() {} });

  assert.equal((await call('/v1/admin/users/u-ani/disable', {
    method: 'POST', body: { reason: 'tanpa login' },
  })).status, 401);
  assert.equal((await call('/v1/me', { key: 'bk_ani_test' })).status, 200);

  const disabled = await call('/v1/admin/users/u-ani/disable', {
    method: 'POST', key: 'bk_admin_test', body: { reason: 'spam berulang' },
  });
  assert.equal(disabled.status, 200);
  const rejected = await call('/v1/me', { key: 'bk_ani_test' });
  assert.equal(rejected.status, 403);
  assert.equal((await rejected.json()).error.code, 'account_disabled');
  assert.equal((await call('/v1/admin/summary', { key: 'bk_admin_test' })).status, 200);
  assert.equal((await call('/v1/admin/audit-logs', { key: 'bk_admin_test' })).status, 200);
});
