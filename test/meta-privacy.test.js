import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { metaPrivacy } from '../apps/api/src/meta-privacy.js';

const now=Math.floor(Date.now()/1000);
const deletion='/auth/meta/data-deletion';
const deauth='/auth/meta/deauthorize';
function fixture() {
  const sql=new DatabaseSync(':memory:');
  sql.exec(`
    CREATE TABLE connections(id PRIMARY KEY,platform,open_id,user_id,workspace_id,created_at);
    INSERT INTO connections VALUES
      ('c','meta','123456789012345678','u','w','2026-01-01'),
      ('old','meta','','u','w','2026-01-01'),
      ('other','meta','88','v','z','2026-01-01'),
      ('th','threads','123456789012345678','u','w','2026-01-01');
    CREATE TABLE destinations(id PRIMARY KEY,connection_id,user_id,workspace_id,platform,chat_id);
    INSERT INTO destinations VALUES
      ('page','c','u','w','facebook','55'),('ig','c','u','w','instagram','66'),
      ('ig2','other','v','z','instagram','66'),('t','th','u','w','threads','77');
    CREATE TABLE engagement_conversations(id,destination_id);
    INSERT INTO engagement_conversations VALUES ('a','page'),('b','ig2');
    CREATE TABLE engagement_messages(conversation_id,destination_id);
    INSERT INTO engagement_messages VALUES ('a',NULL),('b','ig2');
    CREATE TABLE engagement_comments(destination_id);
    INSERT INTO engagement_comments VALUES ('ig'),('ig2');
    CREATE TABLE inbox_events(platform,account_id);
    INSERT INTO inbox_events VALUES ('page','55'),('instagram','66');
    CREATE TABLE insight_latest(subject);
    INSERT INTO insight_latest VALUES ('["u","w","ig"]'),('["v","z","ig2"]');
    CREATE TABLE automations(id,destination_id);
    INSERT INTO automations VALUES ('r','page'),('s',NULL);
    CREATE TABLE automation_runs(automation_id);
    INSERT INTO automation_runs VALUES ('r'),('s');
    CREATE TABLE deliveries(destination_id);
    INSERT INTO deliveries VALUES ('ig'),('ig2');
  `);
  const DB={
    prepare(query) {
      let args=[];
      return {
        bind(...values){ args=values; return this; },
        async first(){ return sql.prepare(query).get(...args); },
        async run(){ return {meta:sql.prepare(query).run(...args)}; },
        async all(){ return {results:sql.prepare(query).all(...args)}; },
      };
    },
    async batch(queries){
      sql.exec('BEGIN');
      try {
        const results=[]; for (const stmt of queries) results.push(await stmt.all());
        sql.exec('COMMIT');
        return results;
      } catch(error) { sql.exec('ROLLBACK'); throw error; }
    },
  };
  return {DB,sql,META_APP_SECRET:'fixture-meta',THREADS_APP_SECRET:'fixture-threads'};
}

function sign(overrides={},key='fixture-meta') {
  const encoded=Buffer.from(JSON.stringify({algorithm:'HMAC-SHA256',issued_at:now,
    user_id:'123456789012345678',...overrides})).toString('base64url');
  return createHmac('sha256',key).update(encoded).digest('base64url')+'.'+encoded;
}
function post(env,path=deletion,value=sign()) {
  const request=new Request('https://untrusted.invalid'+path,{
    method:'POST',body:new URLSearchParams({signed_request:value}),
  });
  return metaPrivacy(request,env,path);
}
function status(env,url) { return metaPrivacy(new Request(url),env,new URL(url).pathname); }
const values=(env,table,column)=>env.sql.prepare('SELECT '+column+' FROM '+table+' ORDER BY 1').all().map(r=>r[column]);

test('reject bad MAC, duplicate field, malformed, wrong provider, purpose constraints and timestamps',async()=>{
  const env=fixture();
  for (const value of ['', 'a.b.c',sign()+'a',sign({},'other'),sign({algorithm:'none'}),
    sign({user_id:''}),sign({user_id:1e18}),sign({app_id:'1'}),sign({issued_at:now+600}),
    sign({issued_at:now-86500}),sign({expires:now-1})]) {
    assert.equal((await post(env,deletion,value)).status,400);
  }
  const body=new URLSearchParams([['signed_request',sign()],['signed_request',sign()]]);
  assert.equal((await metaPrivacy(new Request('https://test.invalid',{method:'POST',body}),env,deletion)).status,400);
  assert.equal((await post(env,'/auth/threads/deauthorize')).status,400);
  assert.equal((await post({...env,META_APP_SECRET:''})).status,503);
  assert.deepEqual(values(env,'connections','id'),['c','old','other','th']);
});

test('scoped deletion, retention of shared events, private status, expiry and idempotent replay',async()=>{
  const env=fixture();
  const res=await post(env);
  assert.equal(res.status,200);
  const receipt=await res.json();
  assert.match(receipt.confirmation_code,/^[a-f0-9]{32}$/);
  assert.equal(receipt.url,'https://bereskonten.pages.dev/auth/meta/deletion-status?code='+receipt.confirmation_code);
  assert.deepEqual(values(env,'connections','id'),['old','other','th']);
  assert.deepEqual(values(env,'destinations','id'),['ig2','t']);
  assert.deepEqual(values(env,'engagement_messages','conversation_id'),['b']);
  for (const table of ['engagement_comments','engagement_conversations','deliveries'])
    assert.deepEqual(values(env,table,'destination_id'),['ig2']);
  assert.deepEqual(values(env,'inbox_events','account_id'),['66']);
  assert.deepEqual(values(env,'automation_runs','automation_id'),['s']);
  assert.deepEqual(values(env,'insight_latest','subject'),['["v","z","ig2"]']);
  const page=await status(env,receipt.url);
  assert.equal(page.status,200);
  assert.match(page.headers.get('cache-control'),/no-store/);
  assert.doesNotMatch(await page.text(),new RegExp('123456789012345678|fixture-meta|'+receipt.confirmation_code));
  assert.equal((await status(env,receipt.url+'1')).status,404);
  env.sql.exec("INSERT INTO connections VALUES ('new','meta','123456789012345678','u','w','2026-02-02')");
  assert.deepEqual(await (await post(env)).json(),receipt);
  assert.deepEqual(await (await post(env,deauth)).json(),{success:true});
  assert.ok(values(env,'connections','id').includes('new'));
  env.sql.exec('UPDATE meta_privacy_receipts SET expires=0');
  assert.equal((await status(env,receipt.url)).status,404);
});

test('deauthorization isolated by provider and grant creation time',async()=>{
  const env=fixture();
  env.sql.exec("INSERT INTO connections VALUES ('new','threads','123456789012345678','u','w','2099-01-01')");
  const response=await post(env,'/auth/threads/deauthorize',sign({},env.THREADS_APP_SECRET));
  assert.equal(response.status,200);
  assert.deepEqual(values(env,'connections','id'),['c','new','old','other']);
  assert.deepEqual(values(env,'destinations','id'),['ig','ig2','page']);
});

test('transaction failure rolls back both data and receipt, retry succeeds',async()=>{
  const env=fixture();
  env.sql.exec("CREATE TRIGGER stop BEFORE DELETE ON connections BEGIN SELECT RAISE(ABORT,'private'); END");
  const response=await post(env);
  assert.equal(response.status,503);
  assert.doesNotMatch(await response.text(),/private/);
  assert.deepEqual(values(env,'meta_privacy_receipts','code'),[]);
  assert.deepEqual(values(env,'engagement_messages','conversation_id'),['a','b']);
  env.sql.exec('DROP TRIGGER stop');
  assert.equal((await post(env)).status,200);
});

import worker from '../apps/api/src/index.js';
import { accountsView } from '../apps/web/src/account-views.js';
import { plans } from '../apps/web/src/plan-catalog.js';

test('Worker callback and public status work without session and do not log secrets',async t=>{
  const env=fixture();
  const logs=[];
  for (const key of ['info','log','warn','error']) t.mock.method(console,key,(...args)=>logs.push(...args));
  const signed=sign();
  const response=await worker.fetch(new Request('https://bereskonten.pages.dev'+deletion,{
    method:'POST',body:new URLSearchParams({signed_request:signed}),
  }),env);
  assert.equal(response.status,200);
  const receipt=await response.json();
  const page=await worker.fetch(new Request(receipt.url),env);
  assert.equal(page.status,200);
  assert.match(await page.text(),/Permintaan diproses/);
  for (const token of [signed,env.META_APP_SECRET,receipt.confirmation_code,'123456789012345678']) {
    assert.equal(JSON.stringify(logs).includes(token),false);
  }
});

test('public policies use current catalog, public contact and local disconnect guidance',async()=>{
  for (const path of ['/privacy','/terms']) {
    const res=await worker.fetch(new Request('https://bereskonten.pages.dev'+path),fixture());
    assert.equal(res.status,200);
    const html=await res.text();
    for (const term of ['mailto:devnoca@gmail.com','NAIKIN IMPERA DIGITAL','QRIS belum aktif','Token koneksi','webhook','DM',
      ...plans.map(p=>p.name+' Rp'+p.amount.toLocaleString('id-ID'))]) assert.ok(html.includes(term),term);
  }
  const ui=accountsView({data:[],summary:{active_accounts:0}});
  assert.match(ui,/token lokal terakhir/);
  assert.match(ui,/privacy#meta/);
});

import { disconnectAccount } from '../apps/api/src/accounts.js';

test('disconnect keeps the shared local token until the last destination, without claiming revoke',async()=>{
  const env=fixture();
  env.sql.exec("CREATE TABLE users(id PRIMARY KEY,created_at); INSERT INTO users VALUES ('u','2026-01-01'); UPDATE destinations SET workspace_id=NULL WHERE user_id='u'; UPDATE connections SET workspace_id=NULL WHERE user_id='u'");
  await assert.rejects(disconnectAccount(env,'u','ig2'),{code:'forbidden'});
  const first=await disconnectAccount(env,'u','ig');
  assert.equal(first.connection_removed,false);
  assert.equal(first.platform_revoked,false);
  assert.ok(values(env,'connections','id').includes('c'));
  const second=await disconnectAccount(env,'u','page');
  assert.equal(second.connection_removed,true);
  assert.equal(second.platform_revoked,false);
  assert.deepEqual(values(env,'connections','id'),['old','other','th']);
});

test('public guides show current Meta capabilities and no purchase instruction',async()=>{
  for (const [slug,term] of [['facebook','Reels'],['instagram','carousel'],['threads','mention'],['bantuan','QRIS belum aktif']]) {
    const page=await worker.fetch(new Request('https://bereskonten.pages.dev/docs/'+slug),fixture());
    assert.equal(page.status,200);
    assert.ok((await page.text()).includes(term),slug);
  }
});
