import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { analyticsRequest, matchAnalytics } from '../apps/api/src/analytics.js';
import { analyticsOperations, analyticsRoute, analyticsTools } from '../apps/api/src/analytics-contract.js';
import { analyticsProviders } from '../apps/api/src/analytics-platforms.js';
import { syncAccount } from '../apps/api/src/analytics-state.js';
import { buildOpenApi } from '../apps/api/src/openapi.js';
import { permissionForRoute } from '../apps/api/src/route-permissions.js';
import { hasScope } from '../packages/shared/src/backend-hardening.js';

function fixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`CREATE TABLE destinations(id TEXT,chat_id TEXT,platform TEXT,user_id TEXT,workspace_id TEXT,connection_id TEXT,created_at TEXT);
    CREATE TABLE posts(id TEXT,workspace_id TEXT,user_id TEXT);
    CREATE TABLE deliveries(id TEXT,post_id TEXT,destination_id TEXT,created_at TEXT,published_at TEXT,status TEXT,provider_message_id TEXT);
    INSERT INTO destinations VALUES ('a','101','threads','u','w','ca','2026-01-01'),('b','102','threads','u','other','cb','2026-01-02');
    INSERT INTO posts VALUES ('p','w','u'),('private','other','u');
    INSERT INTO deliveries VALUES
      ('1','p','a','2026-01-01','2026-01-02','published','receipt1'),
      ('2','p','a','2026-01-01','2026-01-02','published','receipt2'),
      ('3','private','b','2026-01-02','2026-01-03','published','receipt3'),
      ('4','p','a','2026-01-03',NULL,'unknown',NULL);`);
  const db = { prepare(sql) {
    const stmt = sqlite.prepare(sql);
    let args = [];
    return {
      bind(...values) { args = values; return this; },
      async first() { return stmt.get(...args); },
      async all() { return { results:stmt.all(...args) }; },
      async run() { return { meta:{ changes:stmt.run(...args).changes } }; },
    };
  } };
  const calls = [];
  const provider = {
    async metrics(d,opts = {}) { calls.push([d.id,opts.post]); return { insights:{ views:0 } }; },
    async feed(d,kind,params) { calls.push([d.id,kind,params]); return { data:[{ id:'m' }], after:params.after ? null : 'more' }; },
  };
  const spaces = [{ id:'w',role:'owner',is_default:true }];
  function request(path,method='GET',body={},extra={}) {
    const url = new URL(path,'https://example.invalid');
    return analyticsRequest({ db,provider,user:'u',spaces,body,op:matchAnalytics(method,url.pathname),
      path:url.pathname,query:url.searchParams,...extra });
  }
  return { db,request,calls,provider };
}

test('workspace isolation even for stale user_id, no partial reads before authorisation',async () => {
  const { request,calls } = fixture();
  for (const path of ['/v1/insights/summary?account_ids=a,b','/v1/accounts/b/audience',
    '/v1/feed?account_id=b','/v1/posts/private/insights','/v1/accounts/a/insights?workspace_id=other']) {
    await assert.rejects(request(path),{ status:404 });
  }
  assert.equal(calls.length,0);
  const result = await request('/v1/insights/summary?workspace_id=main');
  assert.equal(result.posts,1);
  assert.equal(result.deliveries_by_status.published,2);
  assert.equal((await request('/v1/insights/summary?account_ids=a')).data[0].insights.views,0);
  await assert.rejects(request('/v1/insights/sync','POST',{ account_id:'a' },{ spaces:[] }),{ status:404 });
});

test('stable post cursor on ties, no external call without published receipt',async () => {
  const { request,calls } = fixture();
  const base = '/v1/accounts/a/post-insights?limit=1';
  const first = await request(base);
  assert.equal(first.data[0].delivery_id,'2');
  const second = await request(base+'&cursor='+first.next_cursor);
  assert.equal(second.data[0].delivery_id,'1');
  assert.equal(second.next_cursor,null);
  assert.deepEqual(calls,[['a','receipt2'],['a','receipt1']]);
  const post = await request('/v1/posts/p/insights');
  assert.equal(post.data[0].error.code,'missing_receipt');
  assert.equal(calls.length,4);
  const range = await request(base+'&to=2026-01-02T00:00:00Z');
  assert.deepEqual(range.data,[]);
  await assert.rejects(request(base+'&from=2026-01-03T00:00:00Z&to=2026-01-02T00:00:00Z'),{ code:'invalid_range' });
  await assert.rejects(request(base+'&cursor=bad'),{ code:'invalid_cursor' });
  await assert.rejects(request('/v1/accounts/a/post-insights?limit=6'),{ code:'invalid_limit' });
});

test('sync records actual outcome, isolates callers, rejects concurrent runs and late completion',async () => {
  const { db,request } = fixture();
  const d = { id:'a',workspace_id:'w',platform:'threads',chat_id:'101' };
  let clock = 0;
  const start = read => syncAccount(db,'u',d,true,read,() => clock);
  assert.equal((await request('/v1/insights/status?account_id=a')).status,'never_run');
  const current = await start(async () => {
    await assert.rejects(start(() => assert.fail()),{ code:'sync_busy' });
    return { insights:[0] };
  });
  assert.deepEqual(current.result.insights,[0]);
  assert.equal((await syncAccount(db,'other',d,false)).status,'never_run');
  await assert.rejects(start(async () => {
    clock += 120001;
    assert.equal((await syncAccount(db,'u',d,false,null,() => clock)).status,'interrupted');
    await start(async () => ({ insights:[1] }));
    return { insights:[2] };
  }),{ code:'sync_superseded' });
  assert.deepEqual((await request('/v1/insights/sync?account_id=a')).result.insights,[1]);
  await assert.rejects(start(async () => { throw Object.assign(new Error('private-detail'),{ status:403 }); }),
    { code:'platform_permission_required' });
  const failed = await request('/v1/insights/status?account_id=a');
  assert.equal(failed.status,'failed');
  assert.equal(failed.result,null);
  assert.doesNotMatch(JSON.stringify(failed),/private-detail/);
});

test('mentions require actual observation, status stays local and cursor is scoped',async () => {
  const { request,calls } = fixture();
  const mark = () => request('/v1/mentions/m','PATCH',{ account_id:'a',status:'ignored' });
  await assert.rejects(mark(),{ status:404 });
  const page = await request('/v1/mentions?destination_id=a');
  assert.equal(page.data[0].status,'open');
  assert.equal((await mark()).local_only,true);
  assert.equal(calls.length,1);
  assert.equal((await request('/v1/mentions?account_id=a&cursor='+page.next_cursor)).next_cursor,null);
  assert.equal(calls[1][2].after,'more');
  assert.deepEqual((await request('/v1/mentions?account_id=a&status=open')).data,[]);
  await assert.rejects(request('/v1/feed?account_id=a&cursor='+page.next_cursor),{ code:'invalid_cursor' });
  await assert.rejects(request('/v1/feed?account_id=a&account_id=b'),{ code:'duplicate_parameter' });
});

test('search grants, upstream projection, no fabricated metrics or URLs from paging',async () => {
  const { request } = fixture();
  let scope = 'threads_basic';
  const provider = analyticsProviders({},'u',{
    threadsConnection:async () => ({ scope }),
    thGet:async path => {
      assert.match(path,/keyword_search\?/);
      assert.equal(new URLSearchParams(path.split('?')[1]).get('q'),'A&B');
      return { data:[{ id:'1',text:'untrusted',extra:'hidden' }],paging:{ next:'private-detail' } };
    },
  });
  const search = () => request('/v1/accounts/a/threads/search?q=A%26B','GET',{},{ provider });
  await assert.rejects(search(),{ code:'platform_permission_required' });
  scope = 'threads_keyword_search';
  const result = await search();
  assert.deepEqual(result.data,[{ id:'1',text:'untrusted' }]);
  assert.doesNotMatch(JSON.stringify(result),/hidden|private-detail/);
  await assert.rejects(request('/v1/accounts/a/audience','GET',{},{ provider }),{ status:403 });
});

test('OpenAPI, scope and tool mapping share routes',() => {
  const spec = buildOpenApi();
  for (const op of analyticsOperations) {
    const entry = spec.paths[op.path][op.method];
    assert.equal(entry.operationId,op.operationId);
    assert.equal(hasScope(['read'],entry['x-api-key-scope']),op.method === 'get');
    assert.ok(hasScope(['write'],entry['x-api-key-scope']));
    if (!op.name) continue;
    const [method,path] = analyticsRoute(op.name,{ id:'a' });
    assert.equal(matchAnalytics(method,path),op);
    assert.ok(analyticsTools.some(tool => tool.name === op.name));
  }
  assert.equal(permissionForRoute('POST','/v1/insights/sync'),'workspace:update');
  assert.equal(permissionForRoute('PATCH','/v1/mentions/m'),'inbox:send');
  assert.equal(analyticsRoute('search_threads',{ id:'..' }),null);
});

test('TikTok post insight maps publish_id to actual video before querying metrics',async () => {
  const calls=[];
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async (url,options={}) => {
    calls.push([String(url),JSON.parse(options.body)]);
    const payload=String(url).includes('/post/publish/status/fetch/')
      ? { error:{code:'ok'},data:{status:'PUBLISH_COMPLETE',publicaly_available_post_id:['video-actual']} }
      : { error:{code:'ok'},data:{videos:[{id:'video-actual',view_count:12,like_count:3,comment_count:1,share_count:0,share_url:'https://www.tiktok.com/@x/video/video-actual'}]} };
    return new Response(JSON.stringify(payload),{status:200,headers:{'content-type':'application/json'}});
  };
  try {
    const provider=analyticsProviders({},'u',{connectionToken:async () => 'token'});
    const result=await provider.metrics(
      {id:'t',platform:'tiktok',connection_id:'c',chat_id:'open'},
      {post:'publish-receipt'});
    assert.equal(result.platform_post_id,'video-actual');
    assert.deepEqual(result.insights,{view_count:12,like_count:3,comment_count:1,share_count:0});
    assert.deepEqual(calls[0][1],{publish_id:'publish-receipt'});
    assert.deepEqual(calls[1][1],{filters:{video_ids:['video-actual']}});
  } finally { globalThis.fetch=originalFetch; }
});
