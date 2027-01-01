import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  getAdminSummary, listAdminUsers, getAdminUserDetail,
  handleAdminUsers, handleAdminUserDetail, handleAdminRead,
} from '../apps/api/src/admin.js';

// Shim D1 minimal di atas SQLite bawaan Node (sejalan test admin lain).
function makeEnv() {
  const db = new DatabaseSync(':memory:');
  let prepareCount = 0;
  const DB = {
    prepare(sql) {
      prepareCount += 1;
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
  return { DB, _db: db, prepareCount: () => prepareCount };
}

const NOW = Date.parse('2026-12-31T12:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();
const DAY = 86400_000;

function seed(env) {
  const db = env._db;
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, name TEXT, picture TEXT,
      provider TEXT, account_type TEXT, mode TEXT, timezone TEXT,
      password_hash TEXT, email_verified_at TEXT, plan TEXT, plan_expires_at TEXT,
      trial_ends_at TEXT, is_admin INTEGER DEFAULT 0, status TEXT,
      disabled_at TEXT, created_at TEXT, updated_at TEXT);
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
    CREATE TABLE qris_invoices (id TEXT PRIMARY KEY, user_id TEXT, plan TEXT,
      amount_idr INTEGER, status TEXT, paid_at TEXT, created_at TEXT);
    CREATE TABLE billing_vouchers (code TEXT PRIMARY KEY, active INTEGER);
    CREATE TABLE billing_voucher_redemptions (id TEXT PRIMARY KEY, status TEXT);
    CREATE TABLE error_logs (id TEXT PRIMARY KEY, code TEXT, message TEXT, created_at TEXT);
  `);
  const user = db.prepare(`INSERT INTO users (id,email,name,picture,provider,
    account_type,mode,timezone,password_hash,email_verified_at,plan,
    plan_expires_at,trial_ends_at,is_admin,status,disabled_at,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const addUser = (id, email, name, plan, planExpires, trialEnds, isAdmin, status, createdDaysAgo) =>
    user.run(id, email, name, null, 'email', 'creator', 'creator', 'Asia/Jakarta',
      'HASH-RAHASIA', iso(NOW - DAY), plan, planExpires, trialEnds, isAdmin,
      status, status === 'disabled' ? iso(NOW - DAY) : null,
      iso(NOW - createdDaysAgo * DAY), iso(NOW));
  addUser('u-admin', 'boss@example.test', 'Boss', null, null, iso(NOW + 3 * DAY), 1, 'active', 40);
  addUser('u-ani', 'ani@example.test', 'Ani Creator', null, null, iso(NOW + 7 * DAY), 0, 'active', 5);
  addUser('u-budi', 'budi@example.test', 'Budi Pro', 'pro', iso(NOW + 20 * DAY), iso(NOW + 2 * DAY), 0, 'active', 4);
  addUser('u-citra', 'citra@example.test', 'Citra Free', 'starter', iso(NOW - DAY), iso(NOW - DAY), 0, 'disabled', 3);
  addUser('u-dodi', 'dodi%promo@example.test', 'Dodi Promo', null, null, iso(NOW + 8 * DAY), 0, 'active', 2);

  const ws = db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)');
  ws.run('w-ani', 'u-ani', 'Workspace Ani', 'Biru', 'Asia/Jakarta', 1, iso(NOW - 5 * DAY));
  ws.run('w-budi', 'u-budi', 'Workspace Budi', 'Hijau', 'Asia/Jakarta', 1, iso(NOW - 4 * DAY));
  const member = db.prepare('INSERT INTO workspace_members VALUES (?,?,?,?,?,?)');
  member.run('m1', 'w-ani', 'u-ani', 'ani@example.test', 'owner', iso(NOW));
  member.run('m2', 'w-budi', 'u-ani', 'ani@example.test', 'member', iso(NOW));
  member.run('m3', 'w-budi', 'u-budi', 'budi@example.test', 'owner', iso(NOW));

  db.prepare('INSERT INTO connections VALUES (?,?,?,?,?,?,?,?)').run(
    'c-ig', 'instagram', 'ACCESS-TOKEN-RAHASIA', 'REFRESH-TOKEN-RAHASIA',
    iso(NOW + 30 * DAY), 'u-ani', 'w-ani', iso(NOW));
  const dest = db.prepare('INSERT INTO destinations VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  dest.run('d-ig', 'instagram', 'Ani IG', 'ig-123', 'ani.creator', 'u-ani', 'w-ani',
    'c-ig', JSON.stringify({
      name: 'Ani Creator', followers_count: 123,
      access_token: 'TOKEN-DI-METADATA', nested: { secret: 'x' },
    }), iso(NOW - 4 * DAY), iso(NOW));
  dest.run('d-tt', 'tiktok', 'Budi TT', 'tt-456', 'budi', 'u-budi', 'w-budi',
    null, '{}', iso(NOW - 3 * DAY), iso(NOW));

  const post = db.prepare('INSERT INTO posts VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  post.run('p-old', 'Post lama Ani', null, null, null, 'published', null,
    'u-ani', 'w-ani', iso(NOW - 3 * DAY), iso(NOW - 3 * DAY));
  post.run('p-fail', 'Post gagal Ani', 'Judul gagal', 'https://example.test/a.jpg',
    null, 'failed', iso(NOW - DAY), 'u-ani', 'w-ani', iso(NOW - DAY), iso(NOW));
  post.run('p-budi', 'Post Budi', null, null, null, 'scheduled', iso(NOW + DAY),
    'u-budi', 'w-budi', iso(NOW), iso(NOW));
  const delivery = db.prepare('INSERT INTO deliveries VALUES (?,?,?,?,?,?,?,?,?)');
  delivery.run('dl-old', 'p-old', 'd-ig', 'sent', null, iso(NOW - 3 * DAY), null,
    iso(NOW - 3 * DAY), iso(NOW - 3 * DAY));
  delivery.run('dl-fail', 'p-fail', 'd-ig', 'failed', iso(NOW - DAY), null,
    'Meta menolak access_token=TOKEN-ERROR-RAHASIA karena izin kurang',
    iso(NOW - DAY), iso(NOW));
}

test('ringkasan: trial berakhir dalam 7 hari terhitung inklusif', async () => {
  const env = makeEnv();
  seed(env);
  const summary = await getAdminSummary(env, { now: NOW });
  // Boss pemilik permanen tidak dihitung trial. Ani tepat 7 hari dan Budi
  // 2 hari masuk; Dodi 8 hari tidak, Citra sudah lewat.
  assert.equal(summary.users.trial_active, 3);
  assert.equal(summary.users.trial_ending_7d, 2);
  assert.equal(summary.users.owner_permanent, 1);
});

test('daftar user: pagination, search, filter paket/status, sorting allowlist', async () => {
  const env = makeEnv();
  seed(env);

  const page1 = await listAdminUsers(env, { page: 1, limit: 2 }, { now: NOW });
  assert.equal(page1.total, 5);
  assert.equal(page1.total_pages, 3);
  assert.deepEqual(page1.data.map((u) => u.id), ['u-dodi', 'u-citra']);
  const page3 = await listAdminUsers(env, { page: 3, limit: 2 }, { now: NOW });
  assert.deepEqual(page3.data.map((u) => u.id), ['u-admin']);

  const search = await listAdminUsers(env, { search: 'ANI@EXAMPLE' }, { now: NOW });
  assert.deepEqual(search.data.map((u) => u.id), ['u-ani']);
  assert.equal(search.data[0].plan, 'pro_trial');
  assert.equal(search.data[0].trial_ending_7d, true);
  // Ani: workspace sendiri + anggota workspace Budi; akun IG sendiri +
  // TikTok workspace Budi; post miliknya saja.
  assert.deepEqual(search.data[0].counts, { workspaces: 2, accounts: 2, posts: 2 });

  // Karakter % pada search adalah literal, bukan wildcard LIKE.
  const literal = await listAdminUsers(env, { search: '%' }, { now: NOW });
  assert.deepEqual(literal.data.map((u) => u.id), ['u-dodi']);

  const trial = await listAdminUsers(env, { plan: 'trial', sort: 'name', order: 'asc' }, { now: NOW });
  assert.deepEqual(trial.data.map((u) => u.id), ['u-ani', 'u-dodi']); // pemilik Agency permanen, bukan trial
  const disabledFree = await listAdminUsers(env,
    { plan: 'free', status: 'disabled' }, { now: NOW });
  assert.deepEqual(disabledFree.data.map((u) => u.id), ['u-citra']);
  const byAccounts = await listAdminUsers(env,
    { sort: 'accounts', order: 'desc', limit: 2 }, { now: NOW });
  assert.equal(byAccounts.data[0].id, 'u-ani');
  assert.equal(JSON.stringify(page1).includes('HASH-RAHASIA'), false);
  assert.equal(JSON.stringify(page1).includes('password'), false);
});

test('daftar user: query tidak valid ditolak 400', async () => {
  const env = makeEnv();
  seed(env);
  for (const query of [
    { page: 0 }, { page: 'x' }, { limit: 101 }, { plan: 'enterprise' },
    { status: 'banned' }, { sort: 'password_hash' }, { sort: 'id; DROP TABLE users' },
    { order: 'sideways' }, { search: 'x'.repeat(101) },
  ]) {
    const res = await handleAdminUsers(env, {
      user: { id: 'u-admin', email: 'boss@example.test' }, query, now: NOW,
    });
    assert.equal(res.status, 400, JSON.stringify(query));
  }
  assert.equal(env._db.prepare('SELECT COUNT(*) n FROM users').get().n, 5);
});

test('detail user: workspace, akun tanpa token, post terakhir + alasan gagal', async () => {
  const env = makeEnv();
  seed(env);
  const detail = await getAdminUserDetail(env, 'u-ani', { posts_limit: 1 }, { now: NOW });
  assert.equal(detail.user.email, 'ani@example.test');
  assert.deepEqual(detail.user.counts, { workspaces: 2, accounts: 2, posts: 2 });
  assert.deepEqual(detail.workspaces.map((w) => [w.id, w.role]),
    [['w-ani', 'owner'], ['w-budi', 'member']]);
  assert.deepEqual(detail.accounts.map((a) => a.platform), ['instagram', 'tiktok']);
  assert.equal(detail.accounts[0].username, '@ani.creator');
  assert.equal(detail.accounts[0].status, 'active');
  assert.equal(detail.recent_posts.length, 1);
  assert.equal(detail.recent_posts[0].id, 'p-fail');
  assert.equal(detail.recent_posts[0].failed_delivery_count, 1);
  assert.match(detail.recent_posts[0].failure_reason, /izin kurang/);
  const serialized = JSON.stringify(detail);
  for (const secret of [
    'HASH-RAHASIA', 'ACCESS-TOKEN-RAHASIA', 'REFRESH-TOKEN-RAHASIA',
    'TOKEN-DI-METADATA', 'TOKEN-ERROR-RAHASIA',
  ]) assert.equal(serialized.includes(secret), false, secret);
  assert.equal(await getAdminUserDetail(env, 'u-tidak-ada', {}, { now: NOW }), null);
});

test('handler baca: 401 tanpa login, 403 user biasa, 200 super admin, audit tercatat', async () => {
  const env = makeEnv();
  seed(env);
  const anonList = await handleAdminUsers(env, { user: null, now: NOW });
  assert.equal(anonList.status, 401);
  const ordinaryList = await handleAdminUsers(env, {
    user: { id: 'u-ani', role: 'admin', is_admin: 1 }, now: NOW,
  });
  assert.equal(ordinaryList.status, 403);
  const anonDetail = await handleAdminUserDetail(env, { user: null, userId: 'u-ani', now: NOW });
  assert.equal(anonDetail.status, 401);
  const ordinaryDetail = await handleAdminUserDetail(env, {
    user: { id: 'u-budi' }, userId: 'u-ani', now: NOW,
  });
  assert.equal(ordinaryDetail.status, 403);

  const admin = { id: 'u-admin', email: 'boss@example.test' };
  const list = await handleAdminUsers(env, {
    user: admin, authMethod: 'api_key', query: { search: 'ani@example.test' }, now: NOW,
  });
  assert.equal(list.status, 200);
  assert.equal((await list.json()).data[0].id, 'u-ani');
  const detail = await handleAdminUserDetail(env, {
    user: admin, authMethod: 'session', userId: 'u-ani', now: NOW,
  });
  assert.equal(detail.status, 200);
  assert.equal((await detail.json()).data.user.id, 'u-ani');
  const missing = await handleAdminUserDetail(env, {
    user: admin, userId: 'u-tidak-ada', now: NOW,
  });
  assert.equal(missing.status, 404);

  const audit = env._db.prepare(
    'SELECT action, target_type, target_id, detail FROM admin_audit_logs ORDER BY created_at, rowid',
  ).all();
  assert.deepEqual(audit.map((a) => a.action),
    ['admin.users.list', 'admin.user.view', 'admin.user.view']);
  assert.equal(audit[1].target_type, 'user');
  assert.equal(audit[1].target_id, 'u-ani');
  assert.equal(JSON.stringify(audit).includes('ani@example.test'), false);
});

test('dispatch baca: route users/detail dikenal, method dan route lain ditolak', async () => {
  const env = makeEnv();
  seed(env);
  const admin = { id: 'u-admin', email: 'boss@example.test' };
  const list = await handleAdminRead(env, {
    user: admin, method: 'GET', path: '/v1/admin/users', query: { limit: 1 }, now: NOW,
  });
  assert.equal(list.status, 200);
  const detail = await handleAdminRead(env, {
    user: admin, method: 'GET', path: '/v1/admin/users/u-ani', now: NOW,
  });
  assert.equal(detail.status, 200);
  const mutating = await handleAdminRead(env, {
    user: admin, method: 'POST', path: '/v1/admin/users', now: NOW,
  });
  assert.equal(mutating.status, 405);
  const unknown = await handleAdminRead(env, {
    user: admin, method: 'GET', path: '/v1/admin/revenue', now: NOW,
  });
  assert.equal(unknown.status, 404);
});

test('daftar user anti N+1: jumlah query tidak tumbuh bersama jumlah user', async () => {
  const env = makeEnv();
  seed(env);
  // Pemanasan: bootstrap skema admin satu kali bukan bagian query daftar.
  await listAdminUsers(env, { limit: 100 }, { now: NOW });
  const before = env.prepareCount();
  await listAdminUsers(env, { limit: 100 }, { now: NOW });
  const firstCount = env.prepareCount() - before;
  const insert = env._db.prepare(`INSERT INTO users (id,email,name,provider,
    plan,trial_ends_at,is_admin,status,created_at)
    VALUES (?,?,?,?,?,?,?,?,?)`);
  for (let i = 0; i < 30; i += 1) {
    insert.run(`u-extra-${i}`, `extra${i}@example.test`, `Extra ${i}`, 'email',
      null, iso(NOW + DAY), 0, 'active', iso(NOW));
  }
  const beforeSecond = env.prepareCount();
  const result = await listAdminUsers(env, { limit: 100 }, { now: NOW });
  assert.equal(result.total, 35);
  assert.equal(env.prepareCount() - beforeSecond, firstCount);
});
