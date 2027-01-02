import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  tiktokBusinessStatus, saveTikTokBusinessConnection, getTikTokBusinessConnection,
  listTikTokBusinessComments, mutateTikTokBusinessComment,
  tiktokBusinessAccountInsights, tiktokBusinessVideoInsights,
  tiktokBusinessDemographics, verifyTikTokBusinessWebhook,
  processTikTokBusinessWebhook,
} from '../apps/api/src/tiktok-business.js';
import { API_OPERATIONS } from '../apps/api/src/openapi.js';

const ENC = Buffer.alloc(32, 11).toString('base64');

function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE destinations (
    id TEXT PRIMARY KEY, platform TEXT, name TEXT, user_id TEXT,
    workspace_id TEXT, connection_id TEXT, created_at TEXT, updated_at TEXT)`);
  const DB = {
    prepare(sql) {
      return { _b: [], bind(...a) { this._b = a; return this; },
        async run() { const i = db.prepare(sql).run(...this._b.map((v) => v ?? null)); return { meta: { changes: Number(i.changes) } }; },
        async first() { return db.prepare(sql).get(...this._b.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._b.map((v) => v ?? null)) }; } };
    },
    async batch(sts) { const out = []; for (const s of sts) out.push(await s.run()); return out; },
  };
  return { DB, _db: db, TOKEN_ENCRYPTION_KEY: ENC, ...extra };
}

const destination = { id: 'tt1', platform: 'tiktok', user_id: 'u1', workspace_id: 'w1' };

test('env kosong jujur belum dikonfigurasi dan tidak mengarang data', async () => {
  const env = makeEnv();
  const status = tiktokBusinessStatus(env);
  assert.equal(status.configured, false);
  assert.equal(status.status, 'not_configured');
  await assert.rejects(() => listTikTokBusinessComments(env, destination, { video_id: 'v1' }),
    (e) => e.status === 503 && e.code === 'tiktok_business_not_configured');
  await assert.rejects(() => tiktokBusinessDemographics(env, destination, {}),
    (e) => e.status === 503);
});

test('token Business terenkripsi terpisah dan komentar/insight/demografi memakai endpoint resmi', async () => {
  const env = makeEnv({ TIKTOK_BUSINESS_APP_ID: 'app-id', TIKTOK_BUSINESS_APP_SECRET: 'app-secret' });
  env._db.prepare('INSERT INTO destinations VALUES (?,?,?,?,?,?,?,?)')
    .run('tt1', 'tiktok', 'TikTok', 'u1', 'w1', 'content-conn', '2027-01-02', '2027-01-02');
  await saveTikTokBusinessConnection(env, destination, {
    access_token: 'business-access', refresh_token: 'business-refresh',
    open_id: 'business-1', scope: 'comment.list', expires_in: 86400,
    refresh_token_expires_in: 31536000,
  });
  const row = await getTikTokBusinessConnection(env, 'tt1');
  assert.notEqual(row.access_token, 'business-access');
  assert.notEqual(row.refresh_token, 'business-refresh');
  assert.equal(tiktokBusinessStatus(env, row).status, 'connected');

  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const u = String(url);
    if (u.includes('/business/comment/list/')) return Response.json({ code: 0, data: {
      comments: [{ comment_id: 'c1', video_id: 'v1', text: 'Halo', likes: 2, replies: 1,
        username: 'ibu', display_name: 'Ibu', status: 'PUBLIC', create_time: 1767225600 }],
      cursor: 0, has_more: false } });
    if (u.includes('/business/comment/reply/create/')) return Response.json({ code: 0, data: { comment_id: 'c2' } });
    if (u.includes('/business/comment/like/')) return Response.json({ code: 0, data: {} });
    if (u.includes('/business/comment/hide/')) return Response.json({ code: 0, data: {} });
    if (u.includes('/business/comment/delete/')) return Response.json({ code: 0, data: {} });
    if (u.includes('/business/video/list/')) return Response.json({ code: 0, data: {
      videos: [{ item_id: 'v1', video_views: 100, likes: 5 }], cursor: 0, has_more: false } });
    if (u.includes('/business/get/')) {
      const fields = decodeURIComponent(u);
      return Response.json({ code: 0, data: { followers_count: 123,
        video_views: [{ date: '2027-01-01', value: 9 }],
        audience_ages: [{ age: '25-34', percentage: 0.5 }],
        audience_genders: [], audience_countries: [], audience_cities: [] } });
    }
    return Response.json({ code: 0, data: {} });
  };
  try {
    const comments = await listTikTokBusinessComments(env, destination, { video_id: 'v1' });
    assert.equal(comments.data[0].comment_id, 'c1');
    assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM engagement_comments').get().n, 1);
    assert.equal((await mutateTikTokBusinessComment(env, destination, 'reply',
      { video_id: 'v1', comment_id: 'c1', text: 'Balasan' })).data.comment_id, 'c2');
    await mutateTikTokBusinessComment(env, destination, 'like', { comment_id: 'c1' });
    await mutateTikTokBusinessComment(env, destination, 'hide', { video_id: 'v1', comment_id: 'c1' });
    await mutateTikTokBusinessComment(env, destination, 'delete', { comment_id: 'c1' });
    assert.equal((await tiktokBusinessAccountInsights(env, destination, {})).followers_count, 123);
    assert.equal((await tiktokBusinessVideoInsights(env, destination, { video_id: 'v1' })).data[0].item_id, 'v1');
    const demo = await tiktokBusinessDemographics(env, destination, {});
    assert.equal(demo.demographics_available, true);
    assert.equal(demo.audience_ages[0].age, '25-34');
  } finally { globalThis.fetch = original; }
  assert.ok(calls.every((c) => c.init.headers['Access-Token'] === 'business-access'));
  assert.ok(calls.some((c) => c.url.includes('/open_api/v1.3/business/comment/list/')));
});

test('webhook comment.update terverifikasi dan idempoten', async () => {
  const env = makeEnv({ TIKTOK_BUSINESS_APP_ID: 'app-id', TIKTOK_BUSINESS_APP_SECRET: 'app-secret' });
  env._db.prepare('INSERT INTO destinations VALUES (?,?,?,?,?,?,?,?)')
    .run('tt1', 'tiktok', 'TikTok', 'u1', 'w1', 'content-conn', '2027-01-02', '2027-01-02');
  await saveTikTokBusinessConnection(env, destination, {
    access_token: 'business-access', refresh_token: 'business-refresh',
    open_id: 'business-1', scope: 'comment.list', expires_in: 86400,
  });
  const payload = { client_key: 'app-id', event: 'comment.update', create_time: 1767225600,
    user_openid: 'business-1',
    content: JSON.stringify({ comment_id: 'c9', video_id: 'v1', text: 'Baru', status: 'PUBLIC' }) };
  const raw = JSON.stringify(payload);
  const ts = Math.floor(Date.now() / 1000);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('app-secret'),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = Buffer.from(await crypto.subtle.sign('HMAC', key,
    new TextEncoder().encode(`${ts}.${raw}`))).toString('hex');
  assert.equal(await verifyTikTokBusinessWebhook(env, raw, `t=${ts},s=${sig}`), true);
  assert.equal(await verifyTikTokBusinessWebhook(env, raw, `t=${ts},s=${'0'.repeat(64)}`), false);
  assert.equal((await processTikTokBusinessWebhook(env, payload)).matched, true);
  assert.equal((await processTikTokBusinessWebhook(env, payload)).duplicate, true);
  assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM engagement_comments').get().n, 1);
});

test('OpenAPI TikTok Business terdaftar lengkap', () => {
  const paths = new Set(API_OPERATIONS.map((op) => `${op.method} ${op.path}`));
  for (const path of [
    'get /v1/accounts/{id}/tiktok-business/status',
    'get /v1/accounts/{id}/tiktok-business/comments',
    'post /v1/accounts/{id}/tiktok-business/comments/reply',
    'post /v1/accounts/{id}/tiktok-business/comments/like',
    'post /v1/accounts/{id}/tiktok-business/comments/hide',
    'delete /v1/accounts/{id}/tiktok-business/comments/delete',
    'get /v1/accounts/{id}/tiktok-business/insights/account',
    'get /v1/accounts/{id}/tiktok-business/insights/videos',
    'get /v1/accounts/{id}/tiktok-business/audience',
  ]) assert.ok(paths.has(path), path);
});

test('TikTok Business refuses duplicate tenant and ambiguous legacy delivery',async()=>{
  const env=makeEnv({TIKTOK_BUSINESS_APP_ID:'app-id',TIKTOK_BUSINESS_APP_SECRET:'app-secret'});
  const grant={access_token:'fixture',open_id:'business-1',expires_in:3600};
  const other={...destination,id:'tt2',user_id:'u2',workspace_id:'w2'};
  for(const d of [destination,other])
    env._db.prepare('INSERT INTO destinations VALUES (?,?,?,?,?,?,?,?)')
      .run(d.id,'tiktok','TikTok',d.user_id,d.workspace_id,'conn','t','t');
  await saveTikTokBusinessConnection(env,destination,grant);
  await assert.rejects(saveTikTokBusinessConnection(env,other,grant),{status:409});
  env._db.exec("INSERT INTO tiktok_business_connections(id,destination_id,user_id,workspace_id,business_id,access_token,created_at,updated_at) VALUES('b','tt2','u2','w2','business-1','fixture','t','t')");
  await assert.rejects(processTikTokBusinessWebhook(env,{client_key:'app-id',event:'comment.update',
    user_openid:'business-1',content:{comment_id:'c1'}}),{status:409});
  assert.equal(env._db.prepare('SELECT COUNT(*) n FROM tiktok_business_webhook_events').get().n,0);
});
