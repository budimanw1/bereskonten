import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { permissionForRoute } from '../apps/api/src/route-permissions.js';
import { schedulePost } from '../apps/api/src/index.js';
import { processQrisPaymentEvent, createQrisInvoice } from '../apps/api/src/qris-payments.js';

function makeEnv(extra={}) {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql){ return { _b:[], bind(...a){this._b=a;return this;},
      async run(){ const i=db.prepare(sql).run(...this._b.map(v=>v??null)); return {success:true,meta:{changes:Number(i.changes)}}; },
      async first(){ return db.prepare(sql).get(...this._b.map(v=>v??null)) ?? null; },
      async all(){ return {results: db.prepare(sql).all(...this._b.map(v=>v??null))}; } }; },
    async batch(sts){ const o=[]; db.exec('BEGIN'); try{ for(const s of sts)o.push(await s.run()); db.exec('COMMIT'); }catch(e){ try{db.exec('ROLLBACK')}catch{} throw e;} return o; },
  };
  return { DB, _db: db, ...extra };
}
const NOW = Date.parse('2027-01-02T00:00:00Z');
const iso = ms => new Date(ms).toISOString();

test('dashboard disconnect terpetakan accounts:disconnect', () => {
  assert.equal(permissionForRoute('POST','/dashboard/accounts/disconnect'),'accounts:disconnect');
});

test('post cancelled tidak bisa dijadwalkan lagi', async () => {
  const env = makeEnv();
  env._db.exec(`CREATE TABLE posts (id TEXT PRIMARY KEY, status TEXT, destination_ids TEXT, scheduled_at TEXT, updated_at TEXT, user_id TEXT, workspace_id TEXT, expires_at TEXT);
  CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT, destination_id TEXT, status TEXT, scheduled_at TEXT, attempts INTEGER, error TEXT, next_attempt_at TEXT, claim_token TEXT, claim_expires_at TEXT, created_at TEXT, updated_at TEXT, provider_message_id TEXT, published_at TEXT);
  CREATE TABLE users (id TEXT PRIMARY KEY, status TEXT, is_admin INTEGER, plan TEXT, plan_expires_at TEXT, trial_ends_at TEXT);`);
  env._db.prepare("INSERT INTO posts VALUES ('p1','cancelled','[\"d1\"]',NULL,?,NULL,NULL,NULL)").run(iso(NOW));
  env._db.prepare("INSERT INTO deliveries VALUES ('dl1','p1','d1','cancelled',NULL,0,NULL,NULL,NULL,NULL,?,?,NULL,NULL)").run(iso(NOW),iso(NOW));
  await assert.rejects(() => schedulePost(env,{id:'p1',destination_ids:'["d1"]',status:'cancelled'},iso(NOW)),
    e => e.code==='post_not_schedulable');
  assert.equal(env._db.prepare("SELECT status FROM deliveries WHERE id='dl1'").get().status,'cancelled');
});

test('QRIS menolak event pending/test-mode dan nominal parsial', async () => {
  const env = makeEnv({QRIS_LISTENER_WEBHOOK_SECRET:'whsec_'+Buffer.from('kunci-uji-audit-next-0123456789').toString('base64')});
  env._db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, plan TEXT, plan_expires_at TEXT, trial_ends_at TEXT, is_admin INTEGER DEFAULT 0, status TEXT DEFAULT 'active', created_at TEXT, updated_at TEXT);`);
  env._db.prepare("INSERT INTO users VALUES ('u1','u@example.test',NULL,NULL,NULL,0,'active',?,?)").run(iso(NOW),iso(NOW));
  const { invoice } = await createQrisInvoice(env,'u1',{plan:'starter'},NOW);
  let out = await processQrisPaymentEvent(env,{eventId:'e1',body:{type:'payment.pending',amount:invoice.amount_idr}},NOW);
  assert.equal(out.matched,false); assert.equal(out.reason,'unsupported_event_type');
  out = await processQrisPaymentEvent(env,{eventId:'e2',body:{type:'payment.paid',livemode:false,amount:invoice.amount_idr}},NOW);
  assert.equal(out.reason,'test_mode_event');
  out = await processQrisPaymentEvent(env,{eventId:'e3',body:{type:'payment.paid',livemode:true,data:{amount:invoice.amount_idr-1000,invoice:{payable:invoice.amount_idr,status:'paid'}}}},NOW);
  assert.equal(out.reason,'amount_mismatch');
  assert.equal(env._db.prepare("SELECT plan FROM users WHERE id='u1'").get().plan,null);
  out = await processQrisPaymentEvent(env,{eventId:'e4',body:{type:'payment.paid',livemode:true,data:{amount:invoice.amount_idr,invoice:{payable:invoice.amount_idr,status:'paid'}}}},NOW);
  assert.equal(out.matched,true);
});

test('QRIS beli paket lebih rendah tidak menurunkan paket aktif', async () => {
  const env = makeEnv({QRIS_LISTENER_WEBHOOK_SECRET:'whsec_'+Buffer.from('kunci-uji-audit-next-0123456789').toString('base64')});
  env._db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, plan TEXT, plan_expires_at TEXT, trial_ends_at TEXT, is_admin INTEGER DEFAULT 0, status TEXT DEFAULT 'active', created_at TEXT, updated_at TEXT);`);
  env._db.prepare("INSERT INTO users VALUES ('u1','u@example.test','agency',?,NULL,0,'active',?,?)").run(iso(NOW+90*86400000),iso(NOW),iso(NOW));
  await assert.rejects(() => createQrisInvoice(env,'u1',{plan:'starter',months:1},NOW),
    e => e.code === 'higher_plan_active');
  // Invoice lama yang terlanjur dibuat sebelum Agency aktif: nilainya
  // dikonversi proporsional, bukan memperpanjang Agency sebulan penuh.
  env._db.prepare("UPDATE users SET plan=NULL, plan_expires_at=NULL WHERE id='u1'").run();
  const { invoice } = await createQrisInvoice(env,'u1',{plan:'starter',months:1},NOW);
  env._db.prepare("UPDATE users SET plan='agency', plan_expires_at=? WHERE id='u1'").run(iso(NOW+90*86400000));
  const out = await processQrisPaymentEvent(env,{eventId:'e9',body:{type:'payment.paid',livemode:true,amount:invoice.amount_idr}},NOW);
  assert.equal(out.matched,true);
  const user = env._db.prepare("SELECT plan,plan_expires_at FROM users WHERE id='u1'").get();
  assert.equal(user.plan,'agency');
  const extension = Date.parse(user.plan_expires_at) - (NOW+90*86400000);
  assert.ok(extension > 0 && extension < 10*86400000, `extension=${extension}`);
});
