import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { handleEmailAuth } from '../apps/api/src/email-auth.js';
import { changePassword } from '../apps/api/src/profile-prefs.js';
import { createQrisInvoice, processQrisPaymentEvent } from '../apps/api/src/qris-payments.js';
import { permissionForRoute } from '../apps/api/src/route-permissions.js';
import { canWorkspaceRole } from '../packages/shared/src/backend-hardening.js';
import { deleteAutomation, processComment } from '../apps/api/src/automations.js';
import { listAccounts } from '../apps/api/src/accounts.js';

function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return {
        _b: [], bind(...a) { this._b = a; return this; },
        async run() { const i = db.prepare(sql).run(...this._b.map(v => v ?? null)); return { success: true, meta: { changes: Number(i.changes) } }; },
        async first() { return db.prepare(sql).get(...this._b.map(v => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._b.map(v => v ?? null)) }; },
      };
    },
    async batch(sts) {
      const out = []; db.exec('BEGIN');
      try { for (const s of sts) out.push(await s.run()); db.exec('COMMIT'); }
      catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
      return out;
    },
  };
  return { DB, _db: db, ...extra };
}
const sha256 = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))]
  .map(b => b.toString(16).padStart(2, '0')).join('');
const formReq = (path, fields, headers = {}) => new Request('https://bereskonten.pages.dev' + path, {
  method: 'POST', headers, body: new URLSearchParams(fields),
});
const jsonReq = (path, body, headers = {}) => new Request('https://bereskonten.pages.dev' + path, {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
});
const callAuth = (env, req) => handleEmailAuth(req, env, new URL(req.url), new URL(req.url).pathname);

test('verifikasi email menetapkan kata sandi pemilik mailbox, bukan pendaftar pertama', async () => {
  const env = makeEnv();
  await callAuth(env, formReq('/register', { name: 'Penyerang', email: 'korban@example.test', password: 'password-penyerang' }));
  await callAuth(env, formReq('/register', { name: 'Korban', email: 'korban@example.test', password: 'password-korban' }));
  env._db.prepare('UPDATE users SET verify_token_hash = ?, verify_token_expires_at = ? WHERE email = ?')
    .run(await sha256('token-verifikasi'), new Date(Date.now() + 3600000).toISOString(), 'korban@example.test');
  const verified = await callAuth(env, jsonReq('/verify-email', { token: 'token-verifikasi', password: 'password-korban' }));
  assert.equal(verified.status, 200);
  const bad = await callAuth(env, formReq('/login', { email: 'korban@example.test', password: 'password-penyerang' }));
  assert.equal(bad.status, 401);
  const good = await callAuth(env, formReq('/login', { email: 'korban@example.test', password: 'password-korban' }));
  assert.equal(good.status, 302);
});

test('resend verifikasi tidak merotasi token yang masih baru', async () => {
  const env = makeEnv();
  await callAuth(env, formReq('/register', { name: 'A', email: 'a@example.test', password: 'password-awal' }));
  const before = env._db.prepare('SELECT verify_token_hash FROM users WHERE email = ?').get('a@example.test').verify_token_hash;
  const res = await callAuth(env, formReq('/check-email/resend', {}, { cookie: 'bk_pending_email=a%40example.test' }));
  assert.equal(res.status, 429);
  assert.equal(env._db.prepare('SELECT verify_token_hash FROM users WHERE email = ?').get('a@example.test').verify_token_hash, before);
});

test('ganti kata sandi mencabut API key lama', async () => {
  const env = makeEnv();
  await callAuth(env, formReq('/register', { name: 'A', email: 'a@example.test', password: 'password-awal' }));
  const user = env._db.prepare('SELECT id FROM users WHERE email = ?').get('a@example.test');
  env._db.exec('CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, user_id TEXT)');
  env._db.prepare('INSERT INTO api_keys VALUES (?, ?)').run('k1', user.id);
  await changePassword(env, user.id, { current_password: 'password-awal', new_password: 'password-baru', confirm_password: 'password-baru' });
  assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM api_keys WHERE user_id = ?').get(user.id).n, 0);
});

test('QRIS menolak plan prototype dan merchant hilang, aktivasi pending bisa dipulihkan', async () => {
  const env = makeEnv({
    QRIS_LISTENER_WEBHOOK_SECRET: 'whsec_' + Buffer.from('kunci-uji-pr50-0123456789abcdef').toString('base64'),
    QRIS_MERCHANT_ID: 'merchant-resmi',
  });
  env._db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, plan TEXT, plan_expires_at TEXT,
    trial_ends_at TEXT, is_admin INTEGER DEFAULT 0, status TEXT DEFAULT 'active', created_at TEXT, updated_at TEXT)`);
  const now = Date.parse('2027-01-02T00:00:00Z');
  env._db.prepare("INSERT INTO users VALUES ('u1','u@example.test',NULL,NULL,NULL,0,'active',?,?)")
    .run(new Date(now).toISOString(), new Date(now).toISOString());
  await assert.rejects(() => createQrisInvoice(env, 'u1', { plan: 'constructor' }, now),
    e => e.code === 'invalid_plan');
  const { invoice } = await createQrisInvoice(env, 'u1', { plan: 'starter' }, now);
  const noMerchant = await processQrisPaymentEvent(env, {
    eventId: 'e-no-merchant', body: { type: 'payment.paid', livemode: true, amount: invoice.amount_idr },
  }, now);
  assert.equal(noMerchant.reason, 'merchant_mismatch');
  env._db.prepare("UPDATE qris_invoices SET status='paid_pending_activation', paid_event_id='e-retry' WHERE id=?").run(invoice.id);
  env._db.prepare(`INSERT INTO qris_payment_events (event_id, amount_idr, status, received_at)
    VALUES ('e-retry', ?, 'received', ?)`).run(invoice.amount_idr, new Date(now).toISOString());
  const recovered = await processQrisPaymentEvent(env, {
    eventId: 'e-retry',
    body: { type: 'payment.paid', livemode: true, amount: invoice.amount_idr, merchant_id: 'merchant-resmi' },
  }, now);
  assert.equal(recovered.matched, true);
  assert.equal(env._db.prepare('SELECT status FROM qris_invoices WHERE id = ?').get(invoice.id).status, 'paid');
  assert.equal(env._db.prepare("SELECT plan FROM users WHERE id='u1'").get().plan, 'starter');
});

test('inbox hanya owner/admin, bukan member workspace', () => {
  assert.equal(permissionForRoute('GET', '/v1/inbox'), 'inbox:read');
  assert.equal(permissionForRoute('POST', '/v1/inbox/send'), 'inbox:send');
  assert.equal(canWorkspaceRole('member', 'inbox:read'), false);
  assert.equal(canWorkspaceRole('member', 'inbox:send'), false);
  assert.equal(canWorkspaceRole('admin', 'inbox:send'), true);
});

test('rule generic tanpa workspace komentar tidak cocok dan hapus rule mempertahankan claim', async () => {
  const env = makeEnv();
  env._db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, status TEXT DEFAULT 'active');
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, colour TEXT, timezone TEXT, is_default INTEGER, created_at TEXT);`);
  env._db.prepare("INSERT INTO users VALUES ('u1','u@example.test','active')").run();
  env._db.prepare("INSERT INTO workspaces VALUES ('w1','u1','W','Biru','Asia/Jakarta',1,?)").run(new Date().toISOString());
  const { createAutomation } = await import('../apps/api/src/automations.js');
  const rule = await createAutomation(env, 'u1', { workspace_id: 'w1', keyword: 'LINK', dm_text: 'ini linknya' });
  let sent = 0;
  const outcomes = await processComment(env, {
    platform: 'instagram', text: 'LINK dong', commenter_id: 'c1', post_id: 'p1', workspace_id: null,
  }, async () => { sent++; return { message_id: 'm1' }; });
  assert.equal(sent, 0);
  assert.equal(outcomes.length, 0);
  env._db.prepare(`INSERT INTO automation_runs (id, automation_id, comment_id, post_id, commenter_id, status, created_at)
    VALUES ('r1', ?, 'cm1', 'p1', 'c1', 'processing', ?)`).run(rule.id, new Date().toISOString());
  await deleteAutomation(env, 'u1', rule.id, 'w1');
  assert.equal(env._db.prepare("SELECT COUNT(*) AS n FROM automation_runs WHERE id='r1'").get().n, 1);
});

test('list accounts tidak mengekspos connection_id', async () => {
  const env = makeEnv();
  env._db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, plan TEXT, plan_expires_at TEXT,
      trial_ends_at TEXT, is_admin INTEGER DEFAULT 0, status TEXT DEFAULT 'active', created_at TEXT);
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, colour TEXT, timezone TEXT, is_default INTEGER, created_at TEXT);
    CREATE TABLE workspace_members (id TEXT PRIMARY KEY, workspace_id TEXT, user_id TEXT, email TEXT, role TEXT, created_at TEXT);`);
  const now = new Date().toISOString();
  env._db.prepare("INSERT INTO users VALUES ('u1','u@example.test','pro',NULL,NULL,0,'active',?)").run(now);
  env._db.prepare("INSERT INTO workspaces VALUES ('w1','u1','W','Biru','Asia/Jakarta',1,?)").run(now);
  const { ensureAccountSchema } = await import('../apps/api/src/accounts.js');
  await ensureAccountSchema(env);
  env._db.prepare(`INSERT INTO destinations (id, platform, name, chat_id, username, user_id, workspace_id, connection_id, metadata, created_at, updated_at)
    VALUES ('d1','tiktok','TT','tt1','tt','u1','w1','conn-secret','{}',?,?)`).run(now, now);
  env._db.prepare(`INSERT INTO connections (id, platform, access_token, refresh_token, scope, expires_at, user_id, workspace_id, created_at, updated_at)
    VALUES ('conn-secret','tiktok','token',NULL,'video.publish',?,'u1','w1',?,?)`)
    .run(new Date(Date.now() + 86400000).toISOString(), now, now);
  const out = await listAccounts(env, 'u1');
  assert.equal(out.data.length, 1);
  assert.equal('connection_id' in out.data[0], false);
});
