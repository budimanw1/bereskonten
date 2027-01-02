import { queueSnapshot, requeue } from '../apps/api/src/hook-operations.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvedTarget } from '../apps/api/src/hook-subscriptions.js';
import { nextAttempt } from '../apps/api/src/hook-dispatch.js';
import { merchantConfig, payable } from '../apps/api/src/merchant-qr.js';
import { reconcileInvitations } from '../apps/api/src/referral-ledger.js';

test('Outbound origin approval is explicit, exact and HTTPS-only',()=>{
  const origin='https://events.example.org';
  const env={WEBHOOK_ALLOWED_ORIGINS:origin};
  assert.equal(approvedTarget(env,origin+'/sink'),origin+'/sink');
  assert.throws(()=>approvedTarget({},origin));
  for (const url of [origin+'.example.com',origin+':8443',origin+'/#fragment','http://events.example.org','https://127.0.0.1']) {
    assert.throws(()=>approvedTarget(env,url));
  }
});

test('Only transient outcomes receive a bounded delay',()=>{
  for (const status of [429]) {
    assert.deepEqual([1,2,3].map(n=>nextAttempt(n,status)),[60000,300000,null]);
  }
  for (const status of [null,408,425,500,503,200,204,301,307,400,401,403,404]) assert.equal(nextAttempt(1,status),null);
});

test('Receipt metadata and partial configuration never produce an image',()=>{
  assert.equal(merchantConfig({}),null);
  assert.equal(merchantConfig({merchant_id:'fixture',QRIS_MERCHANT_DISPLAY_NAME:'fixture'}),null);
  assert.equal(merchantConfig({QRIS_MERCHANT_DISPLAY_NAME:'fixture',QRIS_MERCHANT_QR_PNG_BASE64:'invalid'}),null);
  assert.equal(payable(null,0),false);
  assert.equal(payable({status:'paid'},0),false);
});

test('Attribution rejects a missing owner before accessing storage',async()=>{
  await assert.rejects(reconcileInvitations(null,null),/owner_required/);
});

import { DatabaseSync } from 'node:sqlite';
import { saveEvents, canSend, ensureOutbox } from '../apps/api/src/hook-subscriptions.js';
import { dispatchHooks } from '../apps/api/src/hook-dispatch.js';
import { referralPage } from '../apps/api/src/referral-ledger.js';
import { validPngBase64 } from '../apps/api/src/merchant-qr.js';

// Shim D1 minimal di atas SQLite bawaan Node, termasuk batch.
function makeDb() {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return {
        _sql: sql, _binds: [],
        bind(...args) { this._binds = args; return this; },
        async run() {
          const info = db.prepare(sql).run(...this._binds.map((v) => v ?? null));
          return { success: true, meta: { changes: Number(info.changes) } };
        },
        async first() { return db.prepare(sql).get(...this._binds.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._binds.map((v) => v ?? null)) }; },
      };
    },
    async batch(stmts) {
      const out = [];
      db.exec('BEGIN');
      try {
        for (const stmt of stmts) out.push(await stmt.run());
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      return out;
    },
  };
  return { DB, _db: db };
}
const ENC_KEY = Buffer.from(new Uint8Array(32).fill(7)).toString('base64');
const SECRET = 'a'.repeat(64);

test('canSend menolak kunci enkripsi yang bukan base64 32 byte', () => {
  const origin = 'https://events.example.org';
  assert.equal(canSend({ WEBHOOK_ALLOWED_ORIGINS: origin, TOKEN_ENCRYPTION_KEY: 'pendek' }, origin), false);
  assert.equal(canSend({ WEBHOOK_ALLOWED_ORIGINS: origin, TOKEN_ENCRYPTION_KEY: ENC_KEY }, origin), true);
});

test('PNG palsu tanpa IDAT/CRC benar ditolak, PNG valid diterima', () => {
  const valid = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=';
  assert.equal(validPngBase64(valid), true);
  const fake = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    Buffer.from('xxxxIHDR' + '\x00'.repeat(21) + 'sampah' + '\x00\x00\x00\x00IEND\xaeB`\x82', 'latin1'),
  ]).toString('base64');
  assert.equal(validPngBase64(fake), false);
  assert.equal(merchantConfig({ QRIS_MERCHANT_DISPLAY_NAME: 'Toko', QRIS_MERCHANT_QR_PNG_BASE64: fake }), null);
  assert.ok(merchantConfig({ QRIS_MERCHANT_DISPLAY_NAME: 'Toko', QRIS_MERCHANT_QR_PNG_BASE64: valid }));
  const now = Date.now();
  const row = { status: 'pending', currency: 'IDR', expires_at: new Date(now + 600000).toISOString(),
    unique_code: 7, base_amount_idr: 9900, amount_idr: 9907 };
  assert.equal(payable(row, now), true);
  assert.equal(payable({ ...row, base_amount_idr: 0, amount_idr: 7 }, now), false);
});

test('webhook: trigger menangkap transisi, rekonfigurasi mempertahankan antrean, akun nonaktif menunda', async () => {
  const env = { ...makeDb(), WEBHOOK_ALLOWED_ORIGINS: 'https://events.example.org', TOKEN_ENCRYPTION_KEY: ENC_KEY };
  const db = env._db;
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, status TEXT);
    CREATE TABLE webhooks (id TEXT PRIMARY KEY, url TEXT, user_id TEXT, created_at TEXT);
    INSERT INTO users VALUES ('u1','u1@example.test','active');
    INSERT INTO webhooks VALUES ('h1','https://events.example.org/sink','u1','2027-01-01');`);
  await ensureOutbox(env.DB);
  const saved = await (await saveEvents(env, 'u1',
    { id: 'h1', revision: '', events: ['post.scheduled', 'post.published'], secret: SECRET })).json();
  assert.equal(saved.ok, true);
  // Post terjadwal langsung (jalur CSV) dan transisi status tertangkap.
  db.exec(`INSERT INTO posts (id,user_id,status) VALUES ('p1','u1','scheduled');
           INSERT INTO posts (id,user_id,status) VALUES ('p2','u1','draft');
           UPDATE posts SET status='published' WHERE id='p2';`);
  let jobs = db.prepare('SELECT event,state,revision FROM hook_jobs ORDER BY event').all();
  assert.deepEqual(jobs.map((j) => j.event), ['post.published', 'post.scheduled']);
  // Events korup tidak memblokir update status post.
  db.exec(`INSERT INTO hook_subscriptions VALUES ('h-bad','u1','NOTJSON','x','r-bad','2027-01-01');
           UPDATE posts SET status='failed' WHERE id='p1';`);
  // Rekonfigurasi: scheduled dicabut -> job-nya batal; published tetap antre revision baru.
  const saved2 = await (await saveEvents(env, 'u1',
    { id: 'h1', revision: saved.revision, events: ['post.published'] })).json();
  assert.equal(saved2.ok, true);
  jobs = db.prepare('SELECT event,state,revision FROM hook_jobs ORDER BY event').all();
  assert.equal(jobs.find((j) => j.event === 'post.scheduled').state, 'cancelled');
  const published = jobs.find((j) => j.event === 'post.published');
  assert.equal(published.state, 'queued');
  assert.equal(published.revision, saved2.revision);
  // Unsubscribe tidak menghancurkan secret tersimpan.
  const saved3 = await (await saveEvents(env, 'u1',
    { id: 'h1', revision: saved2.revision, events: [] })).json();
  assert.equal(saved3.ok, true);
  assert.match(db.prepare("SELECT signing_key FROM hook_subscriptions WHERE hook_id='h1'").get().signing_key, /^enc:v1:/);
  // Subscribe lagi tanpa secret baru, lalu akun nonaktif: job ditunda, bukan blocked.
  const saved4 = await (await saveEvents(env, 'u1',
    { id: 'h1', revision: saved3.revision, events: ['post.published'] })).json();
  assert.equal(saved4.ok, true);
  db.exec(`UPDATE hook_jobs SET state='queued',revision='${saved4.revision}',due=0,claims=0 WHERE event='post.published';
           UPDATE users SET status='disabled' WHERE id='u1';`);
  await dispatchHooks(env);
  const deferred = db.prepare("SELECT state,claims,due FROM hook_jobs WHERE event='post.published'").get();
  assert.equal(deferred.state, 'queued');
  assert.equal(deferred.claims, 0);
  assert.ok(deferred.due > Date.now());
});

test('ledger: satu event per pasangan, undangan lama tidak di-backfill', async () => {
  const env = makeDb();
  const db = env._db;
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, google_sub TEXT, google_email TEXT);
    CREATE TABLE workspace_invites (id TEXT PRIMARY KEY, workspace_id TEXT, email TEXT, invited_by TEXT,
      accepted_by TEXT, status TEXT, created_at TEXT, expires_at TEXT, accepted_at TEXT);
    CREATE TABLE workspace_members (workspace_id TEXT, user_id TEXT, email TEXT);
    INSERT INTO users VALUES ('sender','sender@example.test',NULL,NULL),
      ('recv','recv@example.test',NULL,NULL),('old','old@example.test',NULL,NULL);
    INSERT INTO workspace_members VALUES ('w1','recv','recv@example.test'),('w2','recv','recv@example.test'),
      ('w1','old','old@example.test');
    INSERT INTO workspace_invites VALUES
      ('i1','w1','recv@example.test','sender','recv','accepted','2027-01-02','2027-01-09','2027-01-03'),
      ('i2','w2','recv@example.test','sender','recv','accepted','2027-01-04','2027-01-11','2027-01-05'),
      ('i3','w1','old@example.test','sender','old','accepted','2026-12-20','2026-12-27','2026-12-21');`);
  const page = await referralPage(env.DB, 'sender');
  assert.equal(page.data.length, 1);
  assert.equal(page.data[0].status, 'unpriced');
  const again = await referralPage(env.DB, 'sender');
  assert.equal(again.data.length, 1);
  assert.equal((await referralPage(env.DB, 'recv')).data.length, 0);
  assert.equal((await referralPage(env.DB, 'sender', 'bukan-cursor')).invalid_cursor, true);
});

test('Recovery uses the original job, requires definite refusal and never resets the budget',async()=>{
  const env={...makeDb(),WEBHOOK_ALLOWED_ORIGINS:'https://events.example.org',TOKEN_ENCRYPTION_KEY:ENC_KEY};
  const db=env._db;
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY,status TEXT);
    CREATE TABLE webhooks (id TEXT PRIMARY KEY,url TEXT,user_id TEXT,created_at TEXT);
    INSERT INTO users VALUES ('owner','active');
    INSERT INTO webhooks VALUES ('dest','https://events.example.org/private-path','owner','');`);
  await ensureOutbox(env.DB);
  const config=await (await saveEvents(env,'owner',{
    id:'dest',revision:'',events:['post.scheduled'],secret:SECRET
  })).json();
  db.exec("INSERT INTO posts(id,user_id,status) VALUES('p','owner','scheduled')");
  const {id}=db.prepare('SELECT id FROM hook_jobs').get();
  const input={id,confirmed:true};
  db.prepare("UPDATE hook_jobs SET state='failed',claims=1 WHERE id=?").run(id);
  const denied=async()=>assert.equal((await requeue(env,'owner',input)).status,409);
  await denied();
  db.exec(`INSERT INTO hook_attempts SELECT id,user_id,hook_id,event,1,occurred_at,occurred_at,NULL,'timeout' FROM hook_jobs`);
  await denied();
  db.exec("UPDATE hook_attempts SET outcome='http_error',http_status=403");
  const snapshot=await queueSnapshot(env,'owner');
  assert.equal(snapshot.counts.failed,1);
  assert.equal(snapshot.issues[0].recoverable,true);
  assert.doesNotMatch(JSON.stringify(snapshot),/private-path|signing_key|enc:v1/);
  assert.equal((await queueSnapshot(env,'other')).issues.length,0);
  assert.equal((await requeue(env,'other',input)).status,409);
  assert.equal((await requeue(env,'owner',{id})).status,409);
  assert.equal((await requeue({...env,WEBHOOK_ALLOWED_ORIGINS:''},'owner',input)).status,409);
  for (const state of ['delivered','unknown','blocked','cancelled','sending','queued']) {
    db.prepare('UPDATE hook_jobs SET state=?').run(state);
    await denied();
  }
  db.exec("UPDATE hook_jobs SET state='failed',claims=3");
  await denied();
  db.exec("UPDATE hook_jobs SET claims=1");
  const replies=await Promise.all([requeue(env,'owner',input),requeue(env,'owner',input)]);
  assert.deepEqual(replies.map(r=>r.status).sort(),[200,409]);
  assert.equal((await queueSnapshot(env,'owner')).counts.retrying,1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM hook_jobs').get().n,1);
  assert.equal(db.prepare('SELECT claims FROM hook_jobs WHERE id=?').get(id).claims,1);
  await saveEvents(env,'owner',{id:'dest',revision:config.revision,events:['post.scheduled']});
  assert.equal(db.prepare('SELECT state FROM hook_jobs').get().state,'cancelled');
  db.close();
});

test('Stale send boundary hands the claim back instead of stranding the job',async()=>{
  const env={...makeDb(),WEBHOOK_ALLOWED_ORIGINS:'https://events.example.org',TOKEN_ENCRYPTION_KEY:ENC_KEY};
  const db=env._db;
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY,status TEXT);
    CREATE TABLE webhooks (id TEXT PRIMARY KEY,url TEXT,user_id TEXT,created_at TEXT);
    INSERT INTO users VALUES ('owner','active');
    INSERT INTO webhooks VALUES ('dest','https://events.example.org/sink','owner','');`);
  await ensureOutbox(env.DB);
  await saveEvents(env,'owner',{id:'dest',revision:'',events:['post.scheduled'],secret:SECRET});
  db.exec("INSERT INTO posts(id,user_id,status) VALUES('p','owner','scheduled')");
  let fetched=0;
  const realFetch=globalThis.fetch, realSign=crypto.subtle.sign.bind(crypto.subtle);
  globalThis.fetch=async()=>{fetched++;return new Response(null,{status:200});};
  // Reconfigure while the dispatcher is signing: the send-boundary
  // recheck must refuse the stale revision without burning the claim.
  crypto.subtle.sign=async(...args)=>{
    db.exec("UPDATE hook_subscriptions SET revision='rev-baru' WHERE hook_id='dest'");
    return realSign(...args);
  };
  try { await dispatchHooks(env); }
  finally { globalThis.fetch=realFetch; crypto.subtle.sign=realSign; }
  const job=db.prepare('SELECT state,claims,revision,lease FROM hook_jobs').get();
  assert.equal(fetched,0);
  assert.equal(job.state,'queued');
  assert.equal(job.claims,0);
  assert.equal(job.revision,'rev-baru');
  assert.equal(job.lease,null);
  db.close();
});

test('Recovered job is cancelled, never migrated, when config changes mid-sign',async()=>{
  const env={...makeDb(),WEBHOOK_ALLOWED_ORIGINS:'https://events.example.org',TOKEN_ENCRYPTION_KEY:ENC_KEY};
  const db=env._db;
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY,status TEXT);
    CREATE TABLE webhooks (id TEXT PRIMARY KEY,url TEXT,user_id TEXT,created_at TEXT);
    INSERT INTO users VALUES ('owner','active');
    INSERT INTO webhooks VALUES ('dest','https://events.example.org/sink','owner','');`);
  await ensureOutbox(env.DB);
  await saveEvents(env,'owner',{id:'dest',revision:'',events:['post.scheduled'],secret:SECRET});
  db.exec("INSERT INTO posts(id,user_id,status) VALUES('p','owner','scheduled')");
  // Simulate manual recovery: claim 1 refused with 403, job requeued.
  db.exec(`INSERT INTO hook_attempts SELECT id,user_id,hook_id,event,1,occurred_at,occurred_at,403,'http_error' FROM hook_jobs;
           UPDATE hook_jobs SET claims=1,due=0`);
  let fetched=0;
  const realFetch=globalThis.fetch, realSign=crypto.subtle.sign.bind(crypto.subtle);
  globalThis.fetch=async()=>{fetched++;return new Response(null,{status:200});};
  crypto.subtle.sign=async(...args)=>{
    db.exec("UPDATE hook_subscriptions SET revision='rev-baru' WHERE hook_id='dest'");
    return realSign(...args);
  };
  try { await dispatchHooks(env); }
  finally { globalThis.fetch=realFetch; crypto.subtle.sign=realSign; }
  const job=db.prepare('SELECT state,claims,revision FROM hook_jobs').get();
  assert.equal(fetched,0);
  assert.equal(job.state,'cancelled');
  assert.notEqual(job.revision,'rev-baru');
  db.close();
});

import { dueTasks, beginPulse, endPulse, pulseState, pulses, minute } from '../apps/api/src/heartbeat.js';
import { inspectQueue, quarantine, validHold, overdueQueues } from '../apps/api/src/incident-recovery.js';
import { publishingAccess, grantList } from '../apps/api/src/platform-permissions.js';
import { pinterestScopes } from '../apps/api/src/pinterest.js';
import { linkedinScopes } from '../apps/api/src/linkedin.js';
import { notifyIncident } from '../apps/api/src/observability.js';

test('UTC cadence, empty history, real zero duration, overlapping and late runs',async()=>{
  const {DB,_db}=makeDb();
  const t=Date.UTC(2027,0,2);
  assert.equal(dueTasks(t).length,10);
  assert.equal(dueTasks(t+minute).length,5);
  assert.equal(dueTasks(t+5*minute).length,7);
  assert.equal(await pulses(DB,t),null);
  assert.equal(pulseState('poll',null,t).state,'never');
  const first=await beginPulse(DB,'poll',t);
  const latest=await beginPulse(DB,'poll',t+minute);
  await endPulse(DB,latest,'success',t+minute);
  const pulse=async now=>(await pulses(DB,now)).find(p=>p.name==='poll');
  assert.equal((await pulse(t+minute)).duration,0);
  assert.equal((await pulse(t+minute)).state,'success');
  assert.equal((await pulse(t+11*minute)).overdue,true);
  assert.equal((await pulse(t+16*minute)).stuck,true);
  await endPulse(DB,first,'partial',t+16*minute);
  const after=await pulse(t+16*minute);
  assert.equal(after.duration,0);
  assert.equal(after.failure,t+16*minute);
  assert.equal(after.success,t+minute);
  assert.equal(after.stuck,false);
  _db.close();
});

test('holds compare lease and attempt, require confirmation and fail closed without audit',async()=>{
  const {DB,_db:db}=makeDb();
  const now=Date.UTC(2027,0,2);
  db.exec(`CREATE TABLE users(id PRIMARY KEY,is_admin,status);
    INSERT INTO users VALUES ('actor',1,'active'),('disabled',1,'disabled');
    CREATE TABLE deliveries(id TEXT PRIMARY KEY,status,attempts,claim_expires_at,claim_token,error,scheduled_at,next_attempt_at);
    INSERT INTO deliveries VALUES ('p','sending',1,'2027-01-01','private-lease',NULL,NULL,NULL);
    CREATE TABLE posts(id TEXT PRIMARY KEY,status,updated_at);
    INSERT INTO posts VALUES ('parent','scheduled',NULL);
    ALTER TABLE deliveries ADD COLUMN post_id TEXT DEFAULT 'parent';
    CREATE TABLE hook_jobs(id TEXT PRIMARY KEY,state,claims,lease_until,lease,due);
    INSERT INTO hook_jobs VALUES ('w','sending',1,1,'private-lease',NULL);
    CREATE TABLE automation_runs(id TEXT PRIMARY KEY,status,created_at,error);
    INSERT INTO automation_runs VALUES ('a','processing','2027-01-01',NULL),('b','processing','2027-01-01T23:59:00.000Z',NULL);
    ALTER TABLE deliveries ADD COLUMN destination_id TEXT DEFAULT 'dest';
    ALTER TABLE hook_jobs ADD COLUMN user_id TEXT DEFAULT 'u1';
    ALTER TABLE hook_jobs ADD COLUMN hook_id TEXT DEFAULT 'h1';
    ALTER TABLE hook_jobs ADD COLUMN event TEXT DEFAULT 'post.published';
    ALTER TABLE automation_runs ADD COLUMN automation_id TEXT DEFAULT 'rule1';`);
  const input=async kind=>{
    const q=await inspectQueue(DB,kind,now);
    assert.equal(q.total,1);
    assert.doesNotMatch(JSON.stringify(q),/private-lease/);
    return {kind,ref:q.items[0].ref,confirm:'quarantine'};
  };
  const stale=await input('deliveries');
  assert.equal(validHold({...stale,confirm:false}),false);
  assert.equal(await quarantine(DB,null,stale,now),false);
  await assert.rejects(quarantine(DB,'actor',stale,now));
  assert.equal(db.prepare('SELECT status FROM deliveries').get().status,'sending');
  db.exec(`CREATE TABLE admin_audit_logs(id TEXT PRIMARY KEY,actor_user_id,action,auth_method,target_type,target_id,reason,created_at);
    UPDATE deliveries SET attempts=2;`);
  assert.equal(await quarantine(DB,'actor',stale,now),false);
  for (const kind of ['deliveries','hooks','automation']) {
    const action=await input(kind);
    assert.equal(await quarantine(DB,'disabled',action,now),false);
    assert.equal(await quarantine(DB,'actor',action,now),true);
    assert.equal(await quarantine(DB,'actor',action,now),false);
  }
  assert.equal(db.prepare('SELECT count(*) n FROM admin_audit_logs').get().n,3);
  assert.equal(db.prepare('SELECT state FROM hook_jobs').get().state,'unknown');
  assert.equal(db.prepare('SELECT status FROM deliveries').get().status,'unknown');
  assert.equal(db.prepare('SELECT status FROM posts').get().status,'action_required');
  db.exec("UPDATE deliveries SET status='scheduled',scheduled_at='2027-01-01'; UPDATE hook_jobs SET state='queued',claims=3");
  assert.deepEqual(await overdueQueues(DB,now),{publishing:1,webhooks:1});
  db.close();
});

test('new scope requests are bounded, legacy unknowns do not imply permission',()=>{
  assert.throws(()=>pinterestScopes({PINTEREST_SCOPES:'boards:write,boards:read'}),/izin platform/);
  assert.equal(pinterestScopes({PINTEREST_SCOPES:'boards:write,boards:read,pins:write,user_accounts:read'}),'boards:read,pins:write,user_accounts:read');
  assert.doesNotMatch(linkedinScopes({}),/email|organization/);
  assert.match(linkedinScopes({LINKEDIN_ENABLE_ORG:'1'}),/w_organization_social/);
  assert.deepEqual(grantList('a,b b'),['a','b']);
  const dest={platform:'tiktok',connection_id:'fixture'};
  assert.equal(publishingAccess(dest,null),'reconnect');
  assert.equal(publishingAccess(dest,{scope:null}),'unknown');
  assert.equal(publishingAccess(dest,{scope:'video.upload'}),'reconnect');
  assert.equal(publishingAccess(dest,{scope:'video.publish',expires_at:1},2000),'reconnect');
  assert.equal(publishingAccess(dest,{scope:'video.publish'}),'check');
  assert.equal(publishingAccess({platform:'discord'},null),'unknown'); // Discord otomatis; tanpa koneksi akses belum pasti
});

test('one alert and one resolved edge, no repeated or older samples',async()=>{
  const env=makeDb(), calls=[];
  const send=(now,alert)=>notifyIncident(env,'hooks',{alert,count:alert?1:0,threshold:1,
    cooldown_minutes:60,webhook_configured:true},{now,sink:{log(){},error(){},warn(){}},
      fetchImpl:async(_,init)=>{calls.push(JSON.parse(init.body).event);return {ok:true};}});
  await send(1000,false);
  await send(2000,true);
  await send(3000,true);
  await send(4000,false);
  await send(5000,false);
  await send(3500,true);
  assert.deepEqual(calls,['hooks_alert','hooks_resolved']);
  env._db.close();
});

import { holdRequestAllowed } from '../apps/api/src/incident-recovery.js';
test('quarantine requires a session and explicit same-origin JSON intent after the role and CSRF gate',()=>{
  const origin='https://admin.example.org';
  const make=(values={},method='POST')=>new Request(origin,{method,headers:{
    origin,'content-type':'application/json; charset=UTF-8','x-bk-action':'quarantine',...values
  }});
  assert.equal(holdRequestAllowed(make(),'session',origin),true);
  assert.equal(holdRequestAllowed(make(),'api_key',origin),false);
  assert.equal(holdRequestAllowed(make({},'GET'),'session',origin),false);
  for (const change of [{origin:''},{origin:'null'},{origin:'https://other.example.org'},
    {'content-type':'text/plain'},{'x-bk-action':''}]) {
    assert.equal(holdRequestAllowed(make(change),'session',origin),false);
  }
});

import { transition, cooldown, retryAfter } from '../scripts/watch-policy.mjs';
import { probeState, cronProbe, taskNames } from '../apps/api/src/heartbeat.js';
import { reconcile, reviewList } from '../apps/api/src/incident-recovery.js';

test('external watch distinguishes missing telemetry, deduplicates and needs positive recovery',async()=>{
  const rows=taskNames.map(()=>({started:10,success:10}));
  assert.equal(probeState(null,20),'unavailable');
  assert.equal(probeState(rows,20),'current');
  rows[0].stuck=true;
  assert.equal(probeState(rows,20),'late');
  assert.equal((await cronProbe(new Request('https://example.org/health/cron'),{})).status,404);
  const first=transition(null,'ok',10);
  assert.equal(first.event,null);
  const lost=transition(first,'late',20);
  assert.equal(lost.event,'alert');
  assert.equal(transition(lost,'unavailable',30).event,null);
  const retry=transition(lost,'late',20+retryAfter);
  assert.equal(retry.event,'alert');
  assert.equal(retry.id,lost.id);
  assert.equal(retry.at,lost.at);
  assert.equal(transition(lost,'ok',10),null);
  // Recovery cannot replace an unconfirmed alert; it is sent first.
  const stillAlert=transition(lost,'ok',20+retryAfter);
  assert.equal(stillAlert.event,'alert');
  assert.equal(stillAlert.id,lost.id);
  const recovered=transition({...stillAlert,pending:false},'ok',40+retryAfter);
  assert.equal(recovered.event,'resolved');
  assert.notEqual(recovered.id,lost.id);
  assert.equal(transition({...recovered,pending:false},'ok',50+cooldown).event,null);
  const delivered={...lost,pending:false};
  assert.equal(transition(delivered,'late',20+retryAfter).event,null);
  assert.equal(transition(delivered,'late',20+cooldown).event,'alert');
});

test('reconciliation uses matching receipts only and never reopens an unknown send',async()=>{
  const {DB,_db:db}=makeDb();
  db.exec(`CREATE TABLE users(id PRIMARY KEY,is_admin,status);
    INSERT INTO users VALUES ('admin',1,'active'),('ordinary',0,'active');
    CREATE TABLE admin_audit_logs(id PRIMARY KEY,actor_user_id,action,auth_method,target_type,target_id,reason,created_at);
    CREATE TABLE hook_jobs(id PRIMARY KEY,state,claims,occurred_at,user_id,hook_id,event);
    INSERT INTO hook_jobs VALUES('w','unknown',2,'2027-01-01','owner','endpoint','event');
    CREATE TABLE hook_attempts(job_id,user_id,hook_id,event,attempt,outcome,http_status);
    INSERT INTO hook_attempts VALUES('w','other','endpoint','event',2,'delivered',200);
    INSERT INTO hook_attempts VALUES('w','owner','endpoint','event',1,'delivered',200);
    CREATE TABLE posts(id PRIMARY KEY,status,updated_at);
    INSERT INTO posts VALUES('p','scheduled',NULL);
    CREATE TABLE destinations(id PRIMARY KEY,platform);
    INSERT INTO destinations VALUES('d','telegram');
    CREATE TABLE deliveries(id PRIMARY KEY,status,attempts,updated_at,provider_message_id,published_at,destination_id,post_id,error,reported_manually INTEGER DEFAULT 0);
    INSERT INTO deliveries VALUES('x','unknown',1,'2027-01-01',NULL,NULL,'d','p',NULL,0);
    INSERT INTO deliveries VALUES('y','published',1,'2027-01-01',NULL,NULL,'d','p',NULL,0);`);
  // Reconcile must not depend on a prior snapshot creating its table.
  assert.equal(await reconcile(DB,'admin',{kind:'hooks',confirm:'reconcile',ref:'0'.repeat(64),decision:'retain'}),false);
  const request=async kind=>{
    const [item]=(await reviewList(DB)).find(s=>s.kind===kind).items;
    return {kind,confirm:'reconcile',ref:item.ref,decision:item.verified?'accept':'retain'};
  };
  const hook=await request('hooks');
  assert.equal(hook.decision,'retain');
  assert.equal(await reconcile(DB,'admin',{...hook,decision:'accept'}),false);
  db.exec("INSERT INTO hook_attempts VALUES('w','owner','endpoint','event',2,'delivered',204)");
  assert.equal(await reconcile(DB,'admin',hook),false);
  const verified=await request('hooks');
  assert.equal(await reconcile(DB,'ordinary',verified),false);
  assert.equal(await reconcile(DB,'admin',verified),true);
  assert.equal(await reconcile(DB,'admin',verified),false);
  assert.equal(db.prepare('SELECT state FROM hook_jobs').get().state,'delivered');
  const post=await request('deliveries');
  assert.equal(await reconcile(DB,'admin',post),true);
  assert.equal(db.prepare('SELECT status FROM posts').get().status,'action_required');
  assert.equal(await reconcile(DB,'admin',post),false);
  db.exec("UPDATE deliveries SET provider_message_id='receipt',updated_at='2020-01-01',published_at='2020-01-01' WHERE id='x'");
  db.exec("INSERT INTO deliveries VALUES('z','failed',1,'2027-01-01',NULL,NULL,'d','p',NULL,0)");
  const staleReceipt=await request('deliveries');
  db.exec("UPDATE deliveries SET provider_message_id='replacement' WHERE id='x'");
  assert.equal(await reconcile(DB,'admin',staleReceipt),false);
  assert.equal(await reconcile(DB,'admin',await request('deliveries')),true);
  assert.equal(db.prepare('SELECT status FROM posts').get().status,'partially_published');
  assert.equal(db.prepare('SELECT count(*) n FROM admin_audit_logs').get().n,3);
  db.close();
});

import { createHmac } from 'node:crypto';
test('external probe rejects expired proofs and discloses only aggregate state',async()=>{
  const env=makeDb();
  env.CRON_PROBE_SECRET=crypto.randomUUID();
  const now=Date.UTC(2027,0,2);
  const signature=createHmac('sha256',env.CRON_PROBE_SECRET).update('GET /health/cron '+now).digest('hex');
  const request=new Request('https://example.org/health/cron',{headers:{Authorization:'BK-Probe '+now+'.'+signature}});
  assert.equal((await cronProbe(request,env,now+60001)).status,404);
  const missing=await cronProbe(request,env,now);
  assert.deepEqual(await missing.json(),{sample:String(now),state:'unavailable'});
  for (const name of taskNames) {
    const token=await beginPulse(env.DB,name,now);
    await endPulse(env.DB,token,'success',now);
  }
  const available=await cronProbe(request,env,now);
  assert.match(available.headers.get('cache-control'),/no-store/);
  assert.deepEqual(await available.json(),{sample:String(now),state:'current'});
  env._db.close();
});

import { retryDelay, validSnapshot } from '../scripts/watch-policy.mjs';
import { reviewCounts } from '../apps/api/src/incident-recovery.js';

test('watch backoff preserves the event and rejects inconsistent snapshots',()=>{
  const outage=transition(null,'late',100);
  assert.equal(validSnapshot(outage),true);
  assert.equal(validSnapshot({...outage,id:'other'}),false);
  assert.equal(validSnapshot({...outage,active:false}),false);
  const retry=transition(outage,'ok',100+retryAfter);
  assert.equal(retry.id,outage.id);
  assert.equal(transition(retry,'ok',100+2*retryAfter).event,null);
  assert.equal(transition(retry,'ok',100+3*retryAfter).event,'alert');
  assert.equal(retryDelay(12),cooldown);
});

test('reconciliation count is independent of visible controls and missing sources stay unknown',async()=>{
  const {DB,_db}=makeDb();
  _db.exec('CREATE TABLE automation_runs(id PRIMARY KEY,automation_id,created_at,status)');
  for (let i=0;i<8;i++) _db.prepare("INSERT INTO automation_runs VALUES(?,'rule','2026-01-01','unknown')").run(i);
  const totals=await reviewCounts(DB);
  assert.equal(totals.find(q=>q.kind==='hooks').count,null);
  assert.equal(totals.find(q=>q.kind==='automation').count,8);
  const view=(await reviewList(DB)).find(q=>q.kind==='automation');
  assert.equal(view.count,8);
  assert.equal(view.items.length,5);
  assert.doesNotMatch(JSON.stringify(view),/rule/);
  _db.close();
});

import { ensureAdminSchema } from '../apps/api/src/admin.js';
import { evaluateOperations } from '../apps/api/src/operations.js';

test('Bootstrap super admin menunggu pemilik Google terverifikasi', async () => {
  const env = makeDb();
  env._db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, is_admin INTEGER DEFAULT 0);
    INSERT INTO users VALUES ('u1','devnoca@gmail.com',0);`);
  await ensureAdminSchema(env);
  assert.equal(env._db.prepare('SELECT is_admin FROM users').get().is_admin, 0);
  assert.equal(env._db.prepare("SELECT count(*) n FROM admin_migrations WHERE id LIKE '%bootstrap'").get().n, 0);
  env._db.exec("UPDATE users SET email_verified_at='2027-01-02T00:00:00Z', google_sub='g1'");
  await ensureAdminSchema(env);
  assert.equal(env._db.prepare('SELECT is_admin FROM users').get().is_admin, 1);
  assert.equal(env._db.prepare("SELECT count(*) n FROM admin_migrations WHERE id LIKE '%bootstrap'").get().n, 1);
});

test('Evaluasi operasi sumber tidak terbaca tercatat parsial', async () => {
  const env = makeDb();
  assert.equal((await evaluateOperations(env)).partial, true);
});
