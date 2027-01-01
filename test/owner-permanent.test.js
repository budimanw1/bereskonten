import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { effectivePlan, reservePostQuota } from '../packages/shared/src/backend-hardening.js';
import { ensureAdminSchema, getAdminSummary, performAdminUserAction } from '../apps/api/src/admin.js';
import { planForUser } from '../apps/api/src/accounts.js';
import { billingView } from '../apps/web/src/billing-view.js';
import { createQrisInvoice } from '../apps/api/src/qris-payments.js';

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

function seed(env){
  env._db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, name TEXT, provider TEXT, plan TEXT, plan_expires_at TEXT, trial_ends_at TEXT, is_admin INTEGER DEFAULT 0, status TEXT DEFAULT 'active', email_verified_at TEXT, google_sub TEXT, created_at TEXT);
  CREATE TABLE posts (id TEXT PRIMARY KEY, user_id TEXT, created_at TEXT);`);
  const ins = env._db.prepare('INSERT INTO users VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
  ins.run('owner','devnoca@gmail.com','Owner','google','pro_trial',iso(NOW+86400000),iso(NOW+5*86400000),1,'active',iso(NOW),'sub',iso(NOW-86400000));
  ins.run('user','user@example.test','User','email',null,null,iso(NOW+5*86400000),0,'active',iso(NOW),null,iso(NOW));
}

test('effectivePlan pemilik Agency permanen, user lain tetap trial', () => {
  const owner = effectivePlan({is_admin:1,status:'active',plan:'free',trial_ends_at:iso(NOW+86400000),plan_expires_at:iso(NOW-1)}, NOW);
  assert.equal(owner.plan,'agency'); assert.equal(owner.permanent,true);
  assert.equal(owner.trial_active,false); assert.equal(owner.trial_ends_at,null); assert.equal(owner.plan_expires_at,null);
  assert.equal(owner.limits.accounts,200);
  const user = effectivePlan({is_admin:0,plan:null,trial_ends_at:iso(NOW+86400000)}, NOW);
  assert.equal(user.plan,'pro_trial'); assert.equal(user.permanent,false);
  const agencyType = effectivePlan({is_admin:0,account_type:'agency',plan:null,trial_ends_at:null}, NOW);
  assert.equal(agencyType.plan,'free');
});

test('ensureAdminSchema normalisasi pemilik saja, summary jujur', async () => {
  const env = makeEnv(); seed(env);
  await ensureAdminSchema(env);
  const rows = env._db.prepare('SELECT id,plan,plan_expires_at,trial_ends_at FROM users ORDER BY id').all();
  assert.deepEqual({...rows[0]}, {id:'owner',plan:'agency',plan_expires_at:null,trial_ends_at:null});
  assert.equal(rows[1].trial_ends_at, iso(NOW+5*86400000));
  const s = await getAdminSummary(env,{now:NOW});
  assert.equal(s.users.owner_permanent,1);
  assert.equal(s.users.trial_active,1);
  assert.equal(s.users.paid_active,0);
  assert.equal(s.users.by_plan.agency,1);
  assert.equal(s.users.by_plan.pro_trial,1);
  assert.equal(s.users.free,0);
});

test('planForUser dan kuota pemilik Agency, invoice ditolak', async () => {
  const env = makeEnv({QRIS_LISTENER_WEBHOOK_SECRET:'x'}); seed(env);
  const plan = await planForUser(env,'owner');
  assert.equal(plan.plan,'agency'); assert.equal(plan.account_limit,200);
  assert.equal(plan.trial_active,false); assert.equal(plan.permanent,true);
  const quota = await reservePostQuota(env,'owner',1,NOW);
  assert.equal(quota.unlimited,true); assert.equal(quota.plan,'agency');
  await assert.rejects(() => createQrisInvoice(env,'owner',{plan:'agency'},NOW),
    e => e.code==='owner_permanent_plan' && e.status===409);
});

test('aksi admin tidak bisa trial/turunkan pemilik', async () => {
  const env = makeEnv(); seed(env); await ensureAdminSchema(env);
  await assert.rejects(() => performAdminUserAction(env,{actor:{id:'owner'},targetId:'owner',action:'change_plan',body:{plan:'free',reason:'uji pemilik permanen'},now:NOW}),
    e => e.code==='owner_permanent_plan');
  await assert.rejects(() => performAdminUserAction(env,{actor:{id:'owner'},targetId:'owner',action:'extend_trial',body:{days:14,reason:'uji pemilik permanen'},now:NOW}),
    e => e.code==='owner_permanent_plan');
});

test('billing pemilik tampil permanen tanpa form bayar', () => {
  const html = billingView({is_admin:1,permanent:true,trial_active:false}, true);
  assert.match(html,/Agency · Pemilik permanen/);
  assert.match(html,/Tidak berlaku untuk akun pemilik/);
  assert.match(html,/id="bi-order"[^>]*hidden/);
  assert.doesNotMatch(html,/Pro Trial ·/);
  const userHtml = billingView({trial_active:true,trial_days_left:3,trial_ends_at:iso(NOW+3*86400000)}, true);
  assert.match(userHtml,/Pro Trial · 3 hari tersisa/);
});
