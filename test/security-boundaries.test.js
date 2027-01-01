import { test } from 'node:test';
import assert from 'node:assert/strict';
import { privateByDefault } from '../packages/shared/src/response-policy.js';
import { keyListView, newKeyView } from '../apps/web/src/account-views.js';
import { dashboardHooks, maskedHost } from '../apps/api/src/dashboard-webhooks.js';
import { normalizeRoute } from '../apps/api/src/observability.js';

const origin = 'https://bereskonten.pages.dev';
const req = (path, options) => new Request(origin+path,options);

test('Private responses include failures and redirects, without losing status or cookies',()=>{
  for (const path of ['/dashboard','/auth/google/callback?code=private','/admin','/v1/me','/account/delete','/mcp','/reset-password','/connect/private']) {
    for (const status of [200,302,403,500]) {
      const input = new Response(null,{status,headers:{'cache-control':'public','set-cookie':'session=; Max-Age=0','cdn-cache-control':'public'}});
      const result = privateByDefault(req(path),input);
      assert.equal(result.status,status);
      assert.match(result.headers.get('cache-control'),/no-store/);
      assert.ok(result.headers.has('set-cookie'));
      assert.ok(!result.headers.has('cdn-cache-control'));
    }
    assert.match(privateByDefault(req(path),new Response()).headers.get('cache-control'),/no-store/);
  }
});

test('Public assets keep explicit caching',()=>{
  const asset = new Response(null,{headers:{'cache-control':'public, max-age=86400'}});
  assert.equal(privateByDefault(req('/logo.jpg'),asset).headers.get('cache-control'),'public, max-age=86400');
});

test('Only creation displays a key, never the subsequent listing',()=>{
  const key='bk_'+'a'.repeat(48);
  const id='12345678-ffff-ffff-ffff-abcdef123456';
  assert.equal(newKeyView(key,id).split(key).length,2);
  const list=keyListView([{id,name:key,api_key:key,key_hash:'PRIVATE_VERIFIER'}]);
  assert.match(list,/12345678••••/);
  for (const value of [id,key,'PRIVATE_VERIFIER']) assert.equal(list.includes(value),false);
});

test('Dashboard webhook writes reject missing sessions, cross-origin or unmarked requests before DB access', async()=>{
  const path='/dashboard/integrations/webhooks';
  assert.equal((await dashboardHooks({},req(path),null)).status,401);
  for (const headers of [{origin},{origin:'https://example.org','x-bk-action':'webhook'}]) {
    const request=req(path,{method:'POST',headers:{...headers,'content-type':'application/json'}});
    assert.equal((await dashboardHooks({},request,{id:'owner'})).status,403);
  }
});

test('Do not disclose webhook paths, query parameters or capability tokens',()=>{
  const label=maskedHost('https://tenant.example.org/private?key=sensitive');
  assert.doesNotMatch(label,/tenant|private|sensitive/);
  assert.equal(normalizeRoute('/connect/private/start?extra=secret'),'/connect/:token');
});

import { DatabaseSync } from 'node:sqlite';
import { claimConnectAttempt, completeConnectAttempt, revokeConnectLink } from '../apps/api/src/connect-links.js';
function sqliteEnv() {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) { return { _b: [], bind(...a) { this._b = a; return this; },
      async run() { const i = db.prepare(sql).run(...this._b.map(v => v ?? null)); return { meta: { changes: Number(i.changes) } }; },
      async first() { return db.prepare(sql).get(...this._b.map(v => v ?? null)) ?? null; },
      async all() { return { results: db.prepare(sql).all(...this._b.map(v => v ?? null)) }; } }; },
    async batch(stmts) { const out = []; for (const st of stmts) out.push(await st.run()); return out; },
  };
  return { DB, _db: db };
}
test('Connect-link claim is point of no return', async () => {
  const env = sqliteEnv(); const db = env._db;
  db.exec(`CREATE TABLE workspaces(id TEXT PRIMARY KEY,user_id TEXT,name TEXT,colour TEXT,timezone TEXT,is_default INTEGER,created_at TEXT);
    CREATE TABLE connections(id TEXT PRIMARY KEY); CREATE TABLE destinations(id TEXT PRIMARY KEY);`);
  const future = new Date(Date.now() + 3600000).toISOString(); const now = new Date().toISOString();
  const linkId = '11111111-1111-4111-8111-111111111111';
  const attemptId = '22222222-2222-4222-8222-222222222222';
  const ctx = { attemptId, linkId, ownerUserId: 'owner', workspaceId: 'ws', platform: 'meta', singleUse: true };
  assert.equal(await claimConnectAttempt(env, ctx), false);
  db.prepare(`INSERT INTO connect_links(id,workspace_id,owner_user_id,platform,token_hash,single_use,status,use_count,expires_at,created_at,active_attempt_id,active_attempt_expires_at) VALUES(?,?,?,?,?,1,'pending',0,?,?,?,?)`).run(linkId,'ws','owner','meta','hash',future,now,attemptId,future);
  db.prepare(`INSERT INTO connect_link_attempts(id,connect_link_id,platform,status,expires_at,created_at) VALUES(?,?,?,'started',?,?)`).run(attemptId,linkId,'meta',future,now);
  assert.equal(await claimConnectAttempt(env, ctx), true);
  assert.equal((await revokeConnectLink(env, 'owner', linkId)).status, 'completing');
  assert.equal(await completeConnectAttempt(env, ctx), true);
  assert.equal(db.prepare('SELECT status FROM connect_links WHERE id=?').get(linkId).status, 'used');
});
test('Encoded connect token is normalized out of logs', () => {
  assert.equal(normalizeRoute('/connect%2Fsecret-token'), '/connect/:token');
  assert.equal(normalizeRoute('//connect/secret-token'), '/connect/:token');
});
