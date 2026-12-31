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
