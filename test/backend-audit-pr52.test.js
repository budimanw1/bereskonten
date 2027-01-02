import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { handleEmailAuth } from '../apps/api/src/email-auth.js';
import { claimConnectAttempt, completeConnectAttempt, failConnectAttempt, ensureConnectLinkSchema } from '../apps/api/src/connect-links.js';
import { calendarRange, importPostsCsv } from '../apps/api/src/calendar.js';
import { serveMedia } from '../apps/api/src/media-storage.js';
import { createVoucher, createBillingInvoice } from '../apps/api/src/billing-vouchers.js';
import { ensureQrisSchema } from '../apps/api/src/qris-payments.js';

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
const formReq = (path, fields) => new Request('https://bereskonten.pages.dev' + path, {
  method: 'POST', body: new URLSearchParams(fields),
});
const callAuth = (env, req) => handleEmailAuth(req, env, new URL(req.url), new URL(req.url).pathname);

test('trial tidak diklaim sebelum email terverifikasi, diberikan saat verifikasi', async () => {
  const env = makeEnv();
  await callAuth(env, formReq('/register', { name: 'A', email: 'korban+promo@gmail.com', password: 'password-awal' }));
  const before = env._db.prepare('SELECT trial_ends_at FROM users').get();
  assert.equal(before.trial_ends_at, null);
  const claims = env._db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name='trial_claims'").get();
  if (claims.n) assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM trial_claims').get().n, 0);
  env._db.prepare('UPDATE users SET verify_token_hash = ?, verify_token_expires_at = ?')
    .run(await sha256('tok'), new Date(Date.now() + 3600000).toISOString());
  const req = new Request('https://bereskonten.pages.dev/verify-email', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: 'tok', password: 'password-baru' }),
  });
  assert.equal((await callAuth(env, req)).status, 200);
  const after = env._db.prepare('SELECT trial_ends_at FROM users').get();
  assert.ok(Date.parse(after.trial_ends_at) > Date.now() + 13 * 86400000);
});

test('connect-link reusable: fail attempt lain tidak membatalkan attempt aktif', async () => {
  const env = makeEnv();
  await ensureConnectLinkSchema(env);
  const future = new Date(Date.now() + 3600000).toISOString();
  env._db.prepare(`INSERT INTO connect_links (id,workspace_id,owner_user_id,platform,token_hash,single_use,status,expires_at,created_at)
    VALUES ('cl1','ws1','owner','threads','hash',0,'pending',?,?)`).run(future, future);
  for (const id of ['att-a', 'att-b']) {
    env._db.prepare(`INSERT INTO connect_link_attempts (id,connect_link_id,platform,status,expires_at,created_at)
      VALUES (?,'cl1','threads','started',?,?)`).run(id, future, future);
  }
  const ctxA = { attemptId: 'att-a', linkId: 'cl1', platform: 'threads', singleUse: false };
  const ctxB = { attemptId: 'att-b', linkId: 'cl1', platform: 'threads', singleUse: false };
  assert.equal(await claimConnectAttempt(env, ctxA), true);
  assert.equal(await claimConnectAttempt(env, ctxB), false);
  await failConnectAttempt(env, ctxB);
  assert.equal(await completeConnectAttempt(env, ctxA), true);
  const link = env._db.prepare('SELECT status,use_count FROM connect_links WHERE id=?').get('cl1');
  assert.equal(link.status, 'pending');
  assert.equal(link.use_count, 1);
});

test('CSV tanggal masa lalu ditolak per baris dan kalender rentang dibatasi', async () => {
  const env = makeEnv();
  env._db.exec(`CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, user_id TEXT, workspace_id TEXT);
    INSERT INTO destinations VALUES ('d1','threads','u1',NULL);`);
  const csv = 'text,scheduled_at,destination_ids\nHalo,2020-01-01T00:00:00Z,d1';
  const report = await importPostsCsv(env, 'u1', { csv });
  assert.equal(report.created, 0);
  assert.match(report.rows[0].error, /masa lalu/);
  assert.throws(() => calendarRange({ from: '2026-01-01', to: '2027-01-01' }), /62 hari/);
  assert.throws(() => calendarRange({ date: '2026-02-31' }), /nyata/);
});

test('media belum ready tidak disajikan publik', async () => {
  const env = makeEnv();
  const res = await serveMedia(env, {
    id: 'm1', status: 'uploading', source: 'upload', storage_key: 'k1',
  }, { request: new Request('https://bereskonten.pages.dev/media/m1') });
  assert.equal(res.status, 404);
});

test('invoice voucher menghormati karantina nominal 24 jam', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: 'whsec_' + Buffer.from('kunci-uji-0123456789abcdef').toString('base64') });
  await ensureQrisSchema(env);
  const now = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  env._db.prepare('INSERT INTO users (id,email,created_at,updated_at) VALUES (?,?,?,?)')
    .run('u1', 'u1@example.test', iso(now), iso(now));
  await createVoucher(env, { code: 'HEMAT', kind: 'fixed', value: 900 }, now);
  // finalBase starter = 9000; semua kode kecuali 7 pending, kode 7 baru cancelled.
  const ins = env._db.prepare(`INSERT INTO qris_invoices
    (id,user_id,plan,months,base_amount_idr,unique_code,amount_idr,currency,status,expires_at,created_at,updated_at)
    VALUES (?,?,?,?,9000,?,?,'IDR',?,?,?,?)`);
  for (let c = 1; c <= 499; c++) {
    ins.run('inv' + c, 'lain', 'starter', 1, c, 9000 + c, c === 7 ? 'cancelled' : 'pending',
      iso(now + 3600000), iso(now), iso(now));
  }
  await assert.rejects(
    createBillingInvoice(env, 'u1', { plan: 'starter', voucher_code: 'HEMAT' }, now),
    (e) => e.code === 'unique_code_exhausted',
  );
});
