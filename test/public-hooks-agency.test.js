import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHmac } from 'node:crypto';
import { ensureWorkspaceSchema } from '../apps/api/src/workspaces.js';
import { generateTokenEncryptionKey } from '../packages/shared/src/security.js';
import { webhookApi } from '../apps/api/src/public-webhooks.js';
import { approvedTarget } from '../apps/api/src/hook-subscriptions.js';
import { dispatchHooks, nextAttempt } from '../apps/api/src/hook-dispatch.js';
import { buildOpenApi } from '../apps/api/src/openapi.js';
import {
  agencyLinks, createRedirectOrigin, updateConnectSettings, startConnectAttempt, connectContext,
  claimConnectAttempt, completeConnectAttempt, connectRedirectUrl, deleteRedirectOrigin,
} from '../apps/api/src/connect-links.js';

const receiver = 'https://receiver.example';
const profile = { id:'w',name:'Agency fixture' };
async function fixture() {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      let args=[];
      return {
        bind(...values) { args=values; return this; },
        async first() { return db.prepare(sql).get(...args) || null; },
        async all() { return { results:db.prepare(sql).all(...args) }; },
        async run() { return { success:true,meta:{ changes:Number(db.prepare(sql).run(...args).changes) } }; },
      };
    },
    async batch(stmts) {
      db.exec('BEGIN');
      try {
        const rows=[];
        for (const stmt of stmts) rows.push(await stmt.run());
        db.exec('COMMIT');
        return rows;
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
  const env={ DB,TOKEN_ENCRYPTION_KEY:generateTokenEncryptionKey(),WEBHOOK_ALLOWED_ORIGINS:receiver,
    THREADS_APP_SECRET:crypto.randomUUID() };
  await ensureWorkspaceSchema(env);
  db.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,status TEXT,plan TEXT,created_at TEXT);
    INSERT INTO users VALUES('u','active','agency','2026-01-01'),('other','active','starter','2026-01-02');
    INSERT INTO workspaces(id,user_id,name,is_default,created_at)
      VALUES('w','u','One',1,'2026-01-01'),('w2','u','Two',0,'2026-01-01'),('foreign','other','Other',1,'2026-01-02');`);
  const api = (method,suffix='',body={},owner='u',key) => {
    const req = new Request('https://app.example/v1/webhooks'+suffix,{method,headers:key ? {'Idempotency-Key':key} : {}});
    return webhookApi(env,owner,req,new URL(req.url).pathname,body);
  };
  return { env,db,api };
}
const config = { url:receiver+'/private-path',profile_id:'w',events:['post.scheduled','account.connected'] };

test('closed allowlist and no URL tricks',()=>{
  const env={ WEBHOOK_ALLOWED_ORIGINS:receiver };
  assert.equal(approvedTarget(env,config.url),config.url);
  for (const value of ['https://127.0.0.1','https://[::1]','https://169.254.169.254','http://receiver.example',
    receiver+':8443',receiver+'.invalid',receiver+'@other.example','https://user@receiver.example',receiver+'/#fragment']) {
    assert.throws(()=>approvedTarget(env,value));
  }
  assert.throws(()=>approvedTarget({},config.url));
  assert.equal(nextAttempt(1,429),60000);
  assert.equal(nextAttempt(2,429),300000);
  for (const status of [500,408,425,null,307]) assert.equal(nextAttempt(1,status),null);
  assert.equal(nextAttempt(3,429),null);
});

test('registration, ownership, one-time signing material and scoped capture',async()=>{
  const {api,db}=await fixture();
  assert.equal((await api('POST','',{...config,profile_id:'foreign'})).status,404);
  const initial = await api('POST','',config,'u','create1');
  assert.equal(initial.status,201);
  const { id,secret,revision } = await initial.json();
  assert.match(secret,/^[0-9a-f]{64}$/);
  const replay=await (await api('POST','',config,'u','create1')).json();
  assert.equal(replay.id,id);
  assert.equal(replay.secret,undefined);
  assert.equal((await api('GET','/'+id,{},'other')).status,404);
  assert.equal((await api('GET','/'+id+'?profile_id=w2')).status,404);
  assert.equal((await api('PATCH','/'+id,{ revision:'stale',active:false })).status,409);
  db.exec(`INSERT INTO posts(id,user_id,workspace_id,status) VALUES('p','u','w','scheduled'),('p2','u','w2','scheduled');
    INSERT INTO connections(id,user_id,workspace_id,platform,access_token) VALUES('c','u','w','threads','fixture');
    INSERT INTO destinations(id,user_id,workspace_id,connection_id,platform) VALUES('a','u','w','c','threads');
    UPDATE destinations SET connection_id='c' WHERE id='a';`);
  assert.equal(db.prepare('SELECT count(*) n FROM hook_jobs').get().n,2);
  const visible = await (await api('GET','/'+id)).text();
  assert.ok(!visible.includes(secret) && !visible.includes('private-path'));
  assert.equal((await api('PATCH','/'+id,{ revision,active:false })).status,200);
  assert.equal(db.prepare("SELECT count(*) n FROM hook_jobs WHERE state='queued'").get().n,0);
  assert.equal((await api('POST','/'+id+'/test',{},'u','key')).status,409);
  await api('DELETE','/'+id,{},'other');
  assert.equal((await api('GET','/'+id)).status,200);
  await api('DELETE','/'+id);
  assert.equal((await api('GET','/'+id)).status,404);
});

test('test event deduplication, signature, refusal, bounded replay and unknown outcome',async t=>{
  const {api,env,db}=await fixture();
  const {id,secret}=await (await api('POST','',config)).json();
  const target='/'+id+'/test';
  assert.equal((await api('POST',target)).status,400);
  const queue=async()=> (await api('POST',target,{},'u','once')).json();
  const job=await queue();
  assert.equal((await queue()).id,job.id);
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    calls.push({url,...opts});
    return new Response(null,{status:calls.length===1?400:503});
  });
  await dispatchHooks(env);
  assert.equal(calls.length,1);
  const call=calls[0];
  assert.equal(call.redirect,'manual');
  assert.equal(call.headers['Idempotency-Key'],job.id);
  assert.equal(JSON.parse(call.body).type,'webhook.test');
  assert.equal(call.headers['X-BK-Signature'],'v1='+createHmac('sha256',secret)
    .update(call.headers['X-BK-Timestamp']+'.'+call.body).digest('hex'));
  const resend='/'+id+'/deliveries/'+job.id+'/resend';
  assert.equal((await api('POST',resend,{},'other')).status,404);
  assert.equal((await api('POST',resend)).status,202);
  assert.equal((await api('POST',resend)).status,409);
  await dispatchHooks(env);
  assert.equal(calls.length,2);
  assert.equal(calls[1].body,call.body);
  assert.equal((await api('POST',resend)).status,409);
  assert.equal(db.prepare('SELECT state FROM hook_jobs WHERE id=?').get(job.id).state,'unknown');
  const history=await (await api('GET','/'+id+'/deliveries')).json();
  assert.deepEqual(history.data[0].attempts.map(a=>a.http_status),[400,503]);
  assert.ok(!JSON.stringify(history).includes('private-path'));
});

test('agency plan, brand, exact state, attempt completion, origin revocation',async()=>{
  const {env,db,api}=await fixture();
  await api('POST','',config);
  const state=' +&=✓/ % ';
  const make=()=>agencyLinks(env,'u',profile,{headless:true,redirect_url:receiver+'/done',platforms:['threads','discord'],state},'https://app.example');
  await assert.rejects(make(),{code:'redirect_origin_not_allowed'});
  const {origin}=await createRedirectOrigin(env,'u',{origin:receiver});
  await updateConnectSettings(env,'u',{brand_name:'Brand fixture'});
  db.exec("UPDATE users SET plan='starter' WHERE id='u'");
  await assert.rejects(make(),{code:'agency_required'});
  db.exec("UPDATE users SET plan='agency' WHERE id='u'");
  const made=await make();
  assert.equal(made.brand_name,'Brand fixture');
  assert.equal(made.errors[0].code,'platform_not_configured'); // Discord didukung, app belum dikonfigurasi di fixture
  const start=new URL(made.start_urls.threads);
  assert.ok(start.pathname.endsWith('/start'));
  const token=start.pathname.split('/')[2];
  const {attempt,link}=await startConnectAttempt(env,token);
  assert.ok((await startConnectAttempt(env,token)).error);
  const callback=new URL('https://app.example/auth/threads/callback?state=bkcl_'+attempt.id);
  const req=new Request(callback,{headers:{cookie:'bk_connect='+attempt.id}});
  const ctx=await connectContext(env,req,callback,'threads');
  assert.equal(await claimConnectAttempt(env,ctx),true);
  const stamp=new Date().toISOString();
  db.prepare(`INSERT INTO connections(id,user_id,workspace_id,platform,access_token,connect_link_id,updated_at)
    VALUES('co','u','w','threads','fixture',?,?)`).run(link.id,stamp);
  db.prepare(`INSERT INTO destinations(id,user_id,workspace_id,connection_id,platform,updated_at)
    VALUES('d','u','w','co','threads',?)`).run(stamp);
  const count=()=>db.prepare("SELECT count(*) n FROM hook_jobs WHERE event='account.connected'").get().n;
  assert.equal(count(),0);
  assert.equal(await completeConnectAttempt(env,ctx),true);
  assert.equal(count(),1);
  assert.equal(await completeConnectAttempt(env,ctx),false);
  assert.equal(count(),1);
  assert.equal(new URL(await connectRedirectUrl(env,ctx)).searchParams.get('state'),state);
  await deleteRedirectOrigin(env,'u',origin.id);
  assert.equal(await connectRedirectUrl(env,ctx),null);
});

test('OpenAPI describes all eight webhook operations',()=>{
  const {paths}=buildOpenApi();
  const entries=Object.entries(paths).filter(([path])=>path.startsWith('/v1/webhooks')).flatMap(([,v])=>Object.values(v));
  assert.equal(entries.length,8);
  assert.equal(paths['/v1/webhooks/{id}/test'].post.parameters.find(p=>p.name==='Idempotency-Key').required,true);
  assert.equal(paths['/v1/webhooks/{id}'].patch['x-api-key-scope'],'write');
});
