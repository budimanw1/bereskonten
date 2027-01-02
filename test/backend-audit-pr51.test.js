import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { canAccessDestination } from '../apps/api/src/accounts.js';
import { canAccessMedia } from '../apps/api/src/media-storage.js';
import { createLink, handleShortLink, ensureLinkSchema } from '../apps/api/src/links.js';
import { resolveConnectToken, ensureConnectLinkSchema } from '../apps/api/src/connect-links.js';
import { createQrisInvoice, ensureQrisSchema } from '../apps/api/src/qris-payments.js';
import { runDueDeliveries, schedulePost } from '../apps/api/src/index.js';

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

test('ex-member tidak bisa akses resource workspace lewat user_id kreator', () => {
  const row = { user_id: 'member', workspace_id: 'ws-klien' };
  assert.equal(canAccessDestination(row, 'member', ['ws-sendiri']), false);
  assert.equal(canAccessDestination(row, 'member', ['ws-klien']), true);
  assert.equal(canAccessDestination({ user_id: 'member', workspace_id: null }, 'member', []), true);
  assert.equal(canAccessMedia(row, 'member', []), false);
  assert.equal(canAccessMedia(row, 'member', ['ws-klien']), true);
});

test('short link menolak URL privat/kredensial dan redirect lama privat mati', async () => {
  const env = makeEnv();
  await assert.rejects(createLink(env, 'u1', { url: 'http://127.0.0.1/admin' }), /privat/);
  await assert.rejects(createLink(env, 'u1', { url: 'https://user:pass@contoh.id/x' }), /kredensial/);
  await ensureLinkSchema(env);
  env._db.prepare("INSERT INTO links (id,url,slug,clicks,created_at) VALUES ('l1','http://localhost:8787/admin','lama',0,?)")
    .run(new Date().toISOString());
  const res = await handleShortLink(env, new Request('https://bereskonten.pages.dev/l/lama'), 'lama');
  assert.equal(res.status, 404);
});

test('connect-link completing kedaluwarsa lease pulih ke pending', async () => {
  const env = makeEnv();
  await ensureConnectLinkSchema(env);
  const token = 'a'.repeat(64);
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))]
    .map(b => b.toString(16).padStart(2, '0')).join('');
  const past = new Date(Date.now() - 3600000).toISOString();
  const future = new Date(Date.now() + 3600000).toISOString();
  env._db.prepare(`INSERT INTO connect_links (id,token_hash,owner_user_id,workspace_id,platform,single_use,status,expires_at,active_attempt_id,active_attempt_expires_at,created_at)
    VALUES ('cl1',?,'owner','ws1','threads',1,'completing',?,'att1',?,?)`).run(hash, future, past, past);
  const out = await resolveConnectToken(env, token);
  assert.equal(out.link?.status, 'pending');
});

test('nominal QRIS bekas dikarantina 24 jam', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: 'whsec_' + Buffer.from('kunci-uji-pr51-0123456789abcdef').toString('base64') });
  await ensureQrisSchema(env);
  const now = Date.now();
  env._db.prepare("INSERT INTO users (id,email,created_at,updated_at) VALUES ('u1','u1@example.test',?,?)")
    .run(new Date(now).toISOString(), new Date(now).toISOString());
  // Semua kode kecuali 7 baru saja dipakai invoice expired nominal starter.
  const ins = env._db.prepare(`INSERT INTO qris_invoices (id,user_id,plan,months,base_amount_idr,unique_code,amount_idr,currency,status,expires_at,created_at,updated_at)
    VALUES (?,?,?,?,9900,?,?,'IDR','expired',?,?,?)`);
  for (let c = 1; c <= 499; c++) {
    if (c === 7) continue;
    ins.run('inv' + c, 'lain', 'starter', 1, c, 9900 + c,
      new Date(now).toISOString(), new Date(now).toISOString(), new Date(now).toISOString());
  }
  const { invoice } = await createQrisInvoice(env, 'u1', { plan: 'starter' }, now);
  assert.equal(invoice.unique_code, 7);
});

test('klaim delivery kedaluwarsa auto-quarantine unknown, attempts tidak direset schedule', async () => {
  const env = makeEnv();
  env._db.exec(`CREATE TABLE posts (id TEXT PRIMARY KEY, user_id TEXT, workspace_id TEXT, destination_ids TEXT, status TEXT, scheduled_at TEXT, expires_at TEXT, caption_variants TEXT, text TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT, destination_id TEXT, status TEXT, scheduled_at TEXT, attempts INTEGER DEFAULT 0, error TEXT, next_attempt_at TEXT, claim_token TEXT, claim_expires_at TEXT, provider_message_id TEXT, published_at TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE automation_runs (id TEXT PRIMARY KEY, automation_id TEXT, status TEXT, error TEXT, created_at TEXT);
    CREATE TABLE users (id TEXT PRIMARY KEY, status TEXT); CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT);`);
  const past = new Date(Date.now() - 3600000).toISOString();
  env._db.prepare("INSERT INTO posts (id,user_id,destination_ids,status,created_at,updated_at) VALUES ('p1','u1','[\"d1\"]','scheduled',?,?)").run(past, past);
  env._db.prepare("INSERT INTO deliveries (id,post_id,destination_id,status,scheduled_at,attempts,claim_token,claim_expires_at,created_at,updated_at) VALUES ('del1','p1','d1','sending',?,2,'tok',?,?,?)")
    .run(past, past, past, past);
  env._db.prepare("INSERT INTO automation_runs (id,automation_id,status,created_at) VALUES ('r1','a1','processing',?)").run(past);
  await runDueDeliveries(env);
  assert.equal(env._db.prepare("SELECT status FROM deliveries WHERE id='del1'").get().status, 'unknown');
  assert.equal(env._db.prepare("SELECT status FROM automation_runs WHERE id='r1'").get().status, 'unknown');
  // schedule tidak mereset attempts dan tidak menghidupkan retry_wait 429 yang belum jatuh tempo
  env._db.prepare("UPDATE deliveries SET status='retry_wait',error='HTTP 429',next_attempt_at=? WHERE id='del1'")
    .run(new Date(Date.now() + 3600000).toISOString());
  await schedulePost(env, { id: 'p1' }, new Date().toISOString());
  const d = env._db.prepare("SELECT status,attempts FROM deliveries WHERE id='del1'").get();
  assert.equal(d.status, 'retry_wait');
  assert.equal(d.attempts, 2);
});
