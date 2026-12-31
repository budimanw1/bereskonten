// Regresi sisa audit backend internal: atomisitas delivery, race
// connect-link/invite/trial/voucher, SSRF media_url, batas body, delete
// account semua tabel + R2, kuota semua jalur, session hash, enkripsi
// token fail closed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { validatePublicHttpsUrl, fetchPublicHttps, enforceRequestBodyLimit } from '../apps/api/src/http-security.js';
import { encryptToken, decryptToken } from '../packages/shared/src/security.js';
import { reservePostQuota } from '../packages/shared/src/backend-hardening.js';
import { claimTrial } from '../apps/api/src/trial-guard.js';
import { createConnectLink, startConnectAttempt } from '../apps/api/src/connect-links.js';
import { inviteMember, acceptInvite } from '../apps/api/src/workspace-members.js';
import { createSession, currentUser, destroySession } from '../apps/api/src/google-auth.js';
import { createVoucher, createBillingInvoice, syncBillingVoucherState } from '../apps/api/src/billing-vouchers.js';
import { createQrisInvoice, ensureQrisSchema, QRIS_MAX_PENDING_PER_USER } from '../apps/api/src/qris-payments.js';
import { handleAccountSecurity } from '../apps/api/src/account-security.js';
import { attemptDelivery, schedulePost, migratePlaintextTokens } from '../apps/api/src/index.js';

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
      db.exec('BEGIN');
      try {
        const out = [];
        for (const s of statements) out.push(await s.run());
        db.exec('COMMIT');
        return out;
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
  return { DB, _db: db, ...extra };
}
const NOW = new Date().toISOString();
const FUTURE = new Date(Date.now() + 30 * 86400_000).toISOString();
const WHSEC = 'whsec_' + Buffer.from('kunci-uji-qris-listener-0123456789').toString('base64');
function seedUsersWorkspaces(env) {
  env._db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE, name TEXT, picture TEXT,
      provider TEXT, password_hash TEXT, email_verified_at TEXT, plan TEXT,
      plan_expires_at TEXT, trial_ends_at TEXT, is_admin INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active', account_type TEXT, onboarded_at TEXT,
      mode TEXT, timezone TEXT, preferences_json TEXT, google_sub TEXT,
      google_email TEXT, google_connected_at TEXT, disabled_at TEXT,
      reset_token_hash TEXT, reset_token_expires_at TEXT, reset_token_issued_at TEXT,
      created_at TEXT, updated_at TEXT);
    CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT, expires_at TEXT, created_at TEXT);
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, colour TEXT,
      timezone TEXT, is_default INTEGER, created_at TEXT);
  `);
  const u = env._db.prepare('INSERT INTO users (id,email,name,provider,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)');
  u.run('u-a', 'a@example.test', 'A', 'google', 'active', NOW, NOW);
  u.run('u-b', 'b@example.test', 'B', 'google', 'active', NOW, NOW);
  env._db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run('w-a', 'u-a', 'A', 'Biru', 'Asia/Jakarta', 1, NOW);
  env._db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run('w-b', 'u-b', 'B', 'Biru', 'Asia/Jakarta', 1, NOW);
}

test('SSRF: host privat/lokal/metadata ditolak, redirect ke privat tidak diikuti', async () => {
  for (const bad of [
    'https://127.0.0.1/x.jpg', 'https://10.0.0.5/x.jpg', 'https://172.16.0.1/x.jpg',
    'https://192.168.1.1/x.jpg', 'https://169.254.169.254/latest/meta-data',
    'https://[::1]/x.jpg', 'https://[fd00::1]/x.jpg', 'https://[::ffff:127.0.0.1]/x.jpg',
    'https://localhost/x.jpg', 'https://foo.local/x.jpg', 'https://svc.internal/x.jpg',
    'http://example.com/x.jpg', 'https://user:pass@example.com/x.jpg',
  ]) assert.throws(() => validatePublicHttpsUrl(bad, 'media_url'), /media_url/, bad);
  assert.equal(validatePublicHttpsUrl('https://cdn.example.com/x.jpg', 'media_url').hostname, 'cdn.example.com');
  const redirectFetch = async () => new Response(null, {
    status: 302, headers: { location: 'https://169.254.169.254/latest/meta-data' },
  });
  await assert.rejects(
    () => fetchPublicHttps('https://cdn.example.com/x.jpg', { fetchImpl: redirectFetch }),
    /media_url/);
});

test('batas body: streaming cap 413, body normal lolos utuh', async () => {
  const big = new Request('https://bereskonten.pages.dev/v1/posts', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: 'x'.repeat(1024 * 1024 + 10) }),
  });
  const limited = await enforceRequestBodyLimit(big);
  assert.equal(limited.response.status, 413);
  const ok = new Request('https://bereskonten.pages.dev/v1/posts', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: 'halo' }),
  });
  const passed = await enforceRequestBodyLimit(ok);
  assert.deepEqual(await passed.request.json(), { text: 'halo' });
});

test('enkripsi token fail closed tanpa kunci; migrasi plaintext lama', async () => {
  await assert.rejects(() => encryptToken({}, 'token-rahasia'),
    (e) => e.code === 'token_encryption_key_missing' && e.status === 503);
  const env = makeEnv({ TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString('base64') });
  env._db.exec(`CREATE TABLE connections (id TEXT PRIMARY KEY, access_token TEXT, refresh_token TEXT);
    CREATE TABLE shopee_affiliate_credentials (user_id TEXT PRIMARY KEY, secret_encrypted TEXT);`);
  env._db.prepare('INSERT INTO connections VALUES (?,?,?)').run('c1', 'plain-access', 'plain-refresh');
  env._db.prepare('INSERT INTO shopee_affiliate_credentials VALUES (?,?)').run('u-a', 'plain-secret');
  assert.equal(await migratePlaintextTokens(env), 2);
  const row = env._db.prepare('SELECT * FROM connections WHERE id=?').get('c1');
  assert.match(row.access_token, /^enc:v1:/);
  assert.equal(await decryptToken(env, row.access_token), 'plain-access');
  const shopee = env._db.prepare('SELECT * FROM shopee_affiliate_credentials').get();
  assert.match(shopee.secret_encrypted, /^enc:v1:/);
});

test('session: DB hanya hash, sesi legacy termigrasi, logout mencabut', async () => {
  const env = makeEnv();
  seedUsersWorkspaces(env);
  const token = await createSession(env, 'u-a');
  assert.match(token, /^[0-9a-f]{64}$/);
  const stored = env._db.prepare('SELECT id FROM sessions').get();
  assert.notEqual(stored.id, token);
  const req = () => new Request('https://bereskonten.pages.dev/dashboard', {
    headers: { cookie: `bk_session=${token}` },
  });
  assert.equal((await currentUser(env, req())).id, 'u-a');
  await destroySession(env, req());
  assert.equal(await currentUser(env, req()), null);
  // Legacy UUID mentah diterima sekali lalu id-nya jadi hash.
  const legacy = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  env._db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(legacy, 'u-a', FUTURE, NOW);
  const legacyReq = new Request('https://bereskonten.pages.dev/dashboard', {
    headers: { cookie: `bk_session=${legacy}` },
  });
  assert.equal((await currentUser(env, legacyReq)).id, 'u-a');
  assert.equal(env._db.prepare('SELECT COUNT(*) n FROM sessions WHERE id=?').get(legacy).n, 0);
});

test('trial race: identitas sama satu pemenang, IP maks 3 bersamaan', async () => {
  const env = makeEnv();
  const [a, b] = await Promise.all([
    claimTrial(env, { userId: 'u-1', email: 'sama@gmail.com', ip: '1.2.3.4' }),
    claimTrial(env, { userId: 'u-2', email: 's.a.m.a+promo@gmail.com', ip: '1.2.3.4' }),
  ]);
  assert.equal([a, b].filter(Boolean).length, 1);
  const env2 = makeEnv();
  const results = await Promise.all([1, 2, 3, 4, 5].map((i) =>
    claimTrial(env2, { userId: `u-${i}`, email: `user${i}@example.test`, ip: '5.6.7.8' })));
  assert.equal(results.filter(Boolean).length, 3);
});

test('connect-link sekali pakai: start bersamaan hanya satu attempt aktif', async () => {
  const env = makeEnv();
  seedUsersWorkspaces(env);
  const link = await createConnectLink(env, 'u-a', { platform: 'threads' }, 'https://bereskonten.pages.dev');
  const token = link.connect_url.split('/connect/')[1];
  const [a, b] = await Promise.all([startConnectAttempt(env, token), startConnectAttempt(env, token)]);
  assert.equal([a, b].filter((r) => r.attempt).length, 1);
  assert.equal([a, b].filter((r) => r.error).length, 1);
});

test('invite: pending unik per email, accept bersamaan satu pemenang', async () => {
  const env = makeEnv();
  seedUsersWorkspaces(env);
  const owner = { id: 'u-a', email: 'a@example.test', name: 'A' };
  const [i1, i2] = await Promise.all([
    inviteMember(env, owner, { email: 'b@example.test', role: 'member', origin: 'https://x.test' }),
    inviteMember(env, owner, { email: 'b@example.test', role: 'member', origin: 'https://x.test' }),
  ]);
  assert.equal(env._db.prepare(
    "SELECT COUNT(*) n FROM workspace_invites WHERE status='pending'").get().n, 1);
  const pending = [i1, i2].find((i) => env._db.prepare(
    "SELECT id FROM workspace_invites WHERE id=? AND status='pending'").get(i.id));
  const token = pending.invite_link.split('#token=')[1];
  const guest = { id: 'u-b', email: 'b@example.test', name: 'B' };
  const accepts = await Promise.allSettled([acceptInvite(env, guest, token), acceptInvite(env, guest, token)]);
  assert.equal(accepts.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(env._db.prepare('SELECT COUNT(*) n FROM workspace_members WHERE user_id=?').get('u-b').n, 1);
});

test('kuota post atomik: sisa 1 slot, dua reservasi bersamaan satu lolos', async () => {
  const env = makeEnv();
  seedUsersWorkspaces(env);
  env._db.exec(`CREATE TABLE posts (id TEXT PRIMARY KEY, user_id TEXT, created_at TEXT);`);
  const ins = env._db.prepare('INSERT INTO posts VALUES (?,?,?)');
  for (let i = 0; i < 29; i++) ins.run(`p${i}`, 'u-a', NOW);
  const results = await Promise.allSettled([reservePostQuota(env, 'u-a', 1), reservePostQuota(env, 'u-a', 1)]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(results.find((r) => r.status === 'rejected').reason.code, 'quota_exceeded');
});

test('delivery: klaim atomik satu pengirim, schedule tidak duplikat', async () => {
  const env = makeEnv();
  seedUsersWorkspaces(env);
  env._db.exec(`
    CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, name TEXT, chat_id TEXT,
      username TEXT, user_id TEXT, workspace_id TEXT, connection_id TEXT, metadata TEXT,
      created_at TEXT, updated_at TEXT);
    CREATE TABLE posts (id TEXT PRIMARY KEY, text TEXT, title TEXT, media_url TEXT,
      link_url TEXT, alt_text TEXT, destination_ids TEXT, caption_variants TEXT,
      expires_at TEXT, scheduled_at TEXT, status TEXT, user_id TEXT, workspace_id TEXT,
      created_at TEXT, updated_at TEXT);
    CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT, destination_id TEXT,
      status TEXT, scheduled_at TEXT, attempts INTEGER DEFAULT 0, next_attempt_at TEXT,
      published_at TEXT, provider_message_id TEXT, reported_manually INTEGER DEFAULT 0,
      error TEXT, claim_token TEXT, claim_expires_at TEXT, created_at TEXT, updated_at TEXT);
  `);
  env._db.prepare('INSERT INTO destinations (id,platform,name,chat_id,user_id,workspace_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
    .run('d1', 'manual-x', 'Manual', null, 'u-a', 'w-a', NOW, NOW);
  env._db.prepare(`INSERT INTO posts (id,text,destination_ids,caption_variants,status,user_id,workspace_id,created_at,updated_at)
    VALUES ('post1','halo','["d1"]','{}','draft','u-a','w-a',?,?)`).run(NOW, NOW);
  const post = env._db.prepare('SELECT * FROM posts WHERE id=?').get('post1');
  await Promise.all([schedulePost(env, post, NOW), schedulePost(env, post, NOW)]);
  assert.equal(env._db.prepare('SELECT COUNT(*) n FROM deliveries').get().n, 1);
  const delivery = env._db.prepare('SELECT * FROM deliveries').get();
  const attempts = await Promise.all([attemptDelivery(env, delivery), attemptDelivery(env, delivery)]);
  assert.equal(attempts.filter(Boolean).length, 1);
  assert.equal(env._db.prepare('SELECT status FROM deliveries').get().status, 'action_required');
});

test('voucher race user sama + rilis kuota tidak dobel; cap invoice pending atomik', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC });
  await ensureQrisSchema(env);
  env._db.prepare('INSERT INTO users (id,email,created_at,updated_at) VALUES (?,?,?,?)')
    .run('u-a', 'a@example.test', NOW, NOW);
  await createVoucher(env, { code: 'HEMAT10', kind: 'percent', value: 10, quota: 5 });
  const results = await Promise.allSettled([
    createBillingInvoice(env, 'u-a', { plan: 'starter', voucher_code: 'HEMAT10' }),
    createBillingInvoice(env, 'u-a', { plan: 'basic', voucher_code: 'HEMAT10' }),
  ]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(env._db.prepare(
    "SELECT COUNT(*) n FROM billing_voucher_redemptions WHERE status='reserved'").get().n, 1);
  assert.equal(env._db.prepare('SELECT used_count FROM billing_vouchers').get().used_count, 1);
  // Batalkan invoice -> sync bersamaan hanya mengurangi kuota sekali.
  env._db.prepare("UPDATE qris_invoices SET status='cancelled'").run();
  await Promise.all([syncBillingVoucherState(env), syncBillingVoucherState(env)]);
  assert.equal(env._db.prepare('SELECT used_count FROM billing_vouchers').get().used_count, 0);

  const env2 = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC });
  await ensureQrisSchema(env2);
  env2._db.prepare('INSERT INTO users (id,email,created_at,updated_at) VALUES (?,?,?,?)')
    .run('u-a', 'a@example.test', NOW, NOW);
  const plans = ['starter', 'basic', 'pro', 'agency'];
  const invoices = await Promise.allSettled(plans.flatMap((plan) => [1, 3].map((months) =>
    createQrisInvoice(env2, 'u-a', { plan, months }))));
  const pending = env2._db.prepare(
    "SELECT COUNT(*) n FROM qris_invoices WHERE status='pending'").get().n;
  assert.ok(pending <= QRIS_MAX_PENDING_PER_USER, `pending ${pending}`);
  assert.ok(invoices.some((r) => r.status === 'rejected'));
});

test('delete account: semua tabel user + objek R2 terhapus, user lain utuh', async () => {
  const deletedKeys = [];
  const env = makeEnv({
    MEDIA: { delete: async (key) => { deletedKeys.push(key); } },
  });
  seedUsersWorkspaces(env);
  const token = await createSession(env, 'u-a');
  env._db.exec(`
    CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, chat_id TEXT, user_id TEXT, workspace_id TEXT, connection_id TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE connections (id TEXT PRIMARY KEY, platform TEXT, access_token TEXT, user_id TEXT, workspace_id TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE posts (id TEXT PRIMARY KEY, text TEXT, destination_ids TEXT, user_id TEXT, workspace_id TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT, destination_id TEXT, status TEXT);
    CREATE TABLE media_assets (id TEXT PRIMARY KEY, user_id TEXT, workspace_id TEXT, source TEXT, storage_key TEXT, status TEXT);
    CREATE TABLE affiliate_products (id TEXT PRIMARY KEY, user_id TEXT, workspace_id TEXT);
    CREATE TABLE shopee_affiliate_credentials (user_id TEXT PRIMARY KEY, app_id TEXT, secret_encrypted TEXT);
    CREATE TABLE qris_invoices (id TEXT PRIMARY KEY, user_id TEXT, status TEXT);
    CREATE TABLE billing_voucher_redemptions (id TEXT PRIMARY KEY, user_id TEXT, voucher_code TEXT, invoice_id TEXT, status TEXT);
    CREATE TABLE billing_vouchers (code TEXT PRIMARY KEY, created_by TEXT);
    CREATE TABLE webhooks (id TEXT PRIMARY KEY, url TEXT, user_id TEXT, created_at TEXT);
    CREATE TABLE workspace_posting_times (id TEXT PRIMARY KEY, workspace_id TEXT, time TEXT);
    CREATE TABLE idempotency_keys (user_id TEXT, route TEXT, key TEXT);
    CREATE TABLE quota_usage (user_id TEXT, period TEXT, metric TEXT, used INTEGER);
    CREATE TABLE account_quota_locks (user_id TEXT PRIMARY KEY, token TEXT, expires_at TEXT);
    CREATE TABLE qris_payment_events (event_id TEXT PRIMARY KEY, user_id TEXT);
    CREATE TABLE error_logs (id TEXT PRIMARY KEY, user_id TEXT, workspace_id TEXT, message TEXT);
    CREATE TABLE inbox_events (id TEXT PRIMARY KEY, platform TEXT, account_id TEXT, sender_id TEXT, kind TEXT, payload TEXT, created_at TEXT);
    CREATE TABLE trial_claims (claim_key TEXT PRIMARY KEY, user_id TEXT, kind TEXT, created_at TEXT);
    CREATE TABLE admin_audit_logs (id TEXT PRIMARY KEY, actor_user_id TEXT, actor_email TEXT, action TEXT, target_id TEXT);
    CREATE TABLE api_keys (id TEXT PRIMARY KEY, user_id TEXT);
    CREATE TABLE workspace_members (id TEXT PRIMARY KEY, workspace_id TEXT, user_id TEXT, email TEXT, role TEXT, created_at TEXT);
    CREATE TABLE workspace_invites (id TEXT PRIMARY KEY, workspace_id TEXT, email TEXT, invited_by TEXT, accepted_by TEXT);
  `);
  const ins = (sql, ...args) => env._db.prepare(sql).run(...args);
  ins('INSERT INTO destinations VALUES (?,?,?,?,?,?,?,?)', 'd-a', 'instagram', 'ig-a', 'u-a', 'w-a', 'c-a', NOW, NOW);
  ins('INSERT INTO destinations VALUES (?,?,?,?,?,?,?,?)', 'd-b', 'instagram', 'ig-b', 'u-b', 'w-b', 'c-b', NOW, NOW);
  ins('INSERT INTO connections VALUES (?,?,?,?,?,?,?)', 'c-a', 'meta', 'enc:v1:x', 'u-a', 'w-a', NOW, NOW);
  ins('INSERT INTO posts VALUES (?,?,?,?,?,?,?)', 'p-a', 'halo', '["d-a"]', 'u-a', 'w-a', NOW, NOW);
  ins('INSERT INTO deliveries VALUES (?,?,?,?)', 'del-a', 'p-a', 'd-a', 'scheduled');
  ins('INSERT INTO media_assets VALUES (?,?,?,?,?,?)', 'm-a', 'u-a', 'w-a', 'upload', 'media/u-a/m-a.jpg', 'ready');
  ins('INSERT INTO media_assets VALUES (?,?,?,?,?,?)', 'm-b', 'u-b', 'w-b', 'upload', 'media/u-b/m-b.jpg', 'ready');
  ins('INSERT INTO affiliate_products VALUES (?,?,?)', 'ap-a', 'u-a', 'w-a');
  ins('INSERT INTO shopee_affiliate_credentials VALUES (?,?,?)', 'u-a', 'app', 'enc:v1:y');
  ins('INSERT INTO qris_invoices VALUES (?,?,?)', 'inv-a', 'u-a', 'pending');
  ins('INSERT INTO billing_voucher_redemptions VALUES (?,?,?,?,?)', 'r-a', 'u-a', 'HEMAT10', 'inv-a', 'reserved');
  ins('INSERT INTO billing_vouchers VALUES (?,?)', 'HEMAT10', 'u-a');
  ins('INSERT INTO webhooks VALUES (?,?,?,?)', 'wh-a', 'https://example.com/hook', 'u-a', NOW);
  ins('INSERT INTO workspace_posting_times VALUES (?,?,?)', 't-a', 'w-a', '06:30');
  ins('INSERT INTO idempotency_keys VALUES (?,?,?)', 'u-a', 'POST /v1/posts', 'k1');
  ins('INSERT INTO quota_usage VALUES (?,?,?,?)', 'u-a', '2027-01', 'posts_per_month', 3);
  ins('INSERT INTO account_quota_locks VALUES (?,?,?)', 'u-a', 'tok', FUTURE);
  ins('INSERT INTO qris_payment_events VALUES (?,?)', 'ev-a', 'u-a');
  ins('INSERT INTO error_logs VALUES (?,?,?,?)', 'err-a', 'u-a', 'w-a', 'boom');
  ins('INSERT INTO inbox_events VALUES (?,?,?,?,?,?,?)', 'in-a', 'instagram', 'ig-a', 's1', 'comment', '{}', NOW);
  ins('INSERT INTO inbox_events VALUES (?,?,?,?,?,?,?)', 'in-b', 'instagram', 'ig-b', 's2', 'comment', '{}', NOW);
  ins('INSERT INTO trial_claims VALUES (?,?,?,?)', 'email:hash-a', 'u-a', 'email', NOW);
  ins('INSERT INTO trial_claims VALUES (?,?,?,?)', 'ip:hash-ip:u-a', 'u-a', 'ip', NOW);
  ins('INSERT INTO admin_audit_logs VALUES (?,?,?,?,?)', 'audit-a', 'u-a', 'a@example.test', 'disable', 'u-a');
  ins('INSERT INTO api_keys VALUES (?,?)', 'key-a', 'u-a');
  ins('INSERT INTO workspace_members VALUES (?,?,?,?,?,?)', 'wm-a', 'w-a', 'u-a', 'a@example.test', 'owner', NOW);
  ins('INSERT INTO workspace_invites VALUES (?,?,?,?,?)', 'wi-a', 'w-a', 'x@example.test', 'u-a', null);

  const req = new Request('https://bereskonten.pages.dev/account/delete', {
    method: 'POST',
    headers: { cookie: `bk_session=${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ confirm: 'hapus' }),
  });
  const res = await handleAccountSecurity(req, env, new URL(req.url), '/account/delete');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.deleted.r2_objects, 1);
  assert.deepEqual(deletedKeys, ['media/u-a/m-a.jpg']);
  for (const table of ['users', 'sessions', 'workspaces', 'destinations', 'connections',
    'posts', 'deliveries', 'media_assets', 'affiliate_products', 'shopee_affiliate_credentials',
    'qris_invoices', 'billing_voucher_redemptions', 'webhooks', 'workspace_posting_times',
    'idempotency_keys', 'quota_usage', 'account_quota_locks', 'qris_payment_events',
    'error_logs', 'api_keys', 'workspace_members', 'workspace_invites']) {
    const n = env._db.prepare(`SELECT COUNT(*) n FROM ${table}`).get().n;
    assert.equal(n, table === 'users' || table === 'workspaces' || table === 'destinations'
      || table === 'media_assets' ? 1 : 0, `${table} sisa ${n}`);
  }
  assert.equal(env._db.prepare("SELECT COUNT(*) n FROM inbox_events WHERE id='in-b'").get().n, 1);
  assert.equal(env._db.prepare("SELECT COUNT(*) n FROM inbox_events WHERE id='in-a'").get().n, 0);
  // Klaim trial + audit dianonimkan, bukan terhubung ke user lagi.
  assert.equal(env._db.prepare("SELECT COUNT(*) n FROM trial_claims WHERE user_id='deleted'").get().n, 2);
  assert.equal(env._db.prepare('SELECT actor_user_id FROM admin_audit_logs').get().actor_user_id, 'deleted');
  assert.equal(env._db.prepare('SELECT created_by FROM billing_vouchers').get().created_by, 'deleted');
});
