import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  instagramPlan, facebookPlan, threadsPlan, validateWaveContent,
  normalizeWavePost, mergeWavePosts, bestTimesFromPosts, youtubeQuotaInfo,
  dmMessagePayload, dmReactionPayload,
} from '../apps/api/src/meta-youtube-wave.js';
import { normalizeTargetOptions, validatePostContentForDestinations } from '../apps/api/src/post-content.js';
import { analyticsProviders } from '../apps/api/src/analytics-platforms.js';
import { testAutomation } from '../apps/api/src/automations.js';
import { ensureEngagementSchema, sendDm, setDmReaction, getDmMessage } from '../apps/api/src/engagement.js';
import { API_OPERATIONS } from '../apps/api/src/openapi.js';

const img = (n) => ({ url: `https://cdn.example.com/${n}.jpg`, type: 'image' });
const vid = (n) => ({ url: `https://cdn.example.com/${n}.mp4`, type: 'video' });

test('Instagram: story, reels, carousel campuran resmi', () => {
  assert.deepEqual(instagramPlan([vid(1)], 'abaikan', { format: 'story' }).parentPayload,
    { media_type: 'STORIES', video_url: vid(1).url });
  assert.deepEqual(instagramPlan([img(1)], '', { format: 'story' }).parentPayload,
    { media_type: 'STORIES', image_url: img(1).url });
  const reels = instagramPlan([vid(2)], 'caption', { share_to_feed: false, cover_url: 'https://cdn.example.com/c.jpg' });
  assert.equal(reels.parentPayload.media_type, 'REELS');
  assert.equal(reels.parentPayload.share_to_feed, false);
  assert.equal(reels.parentPayload.cover_url, 'https://cdn.example.com/c.jpg');
  const carousel = instagramPlan([img(1), vid(2)], 'campur');
  assert.equal(carousel.childPayloads[0].image_url, img(1).url);
  assert.deepEqual(carousel.childPayloads[1],
    { media_type: 'VIDEO', video_url: vid(2).url, is_carousel_item: true });
  assert.equal(carousel.parentPayload.media_type, 'CAROUSEL');
  assert.throws(() => instagramPlan([img(1)], '', { format: 'reels' }), /tepat satu video/);
  assert.throws(() => instagramPlan([img(1), img(2)], '', { format: 'story' }), /tepat satu/);
});

test('Facebook: video, reels, link, foto; campuran ditolak jujur', () => {
  assert.equal(facebookPlan([vid(1)], 'halo', {}).kind, 'video');
  assert.equal(facebookPlan([vid(1)], 'halo', { format: 'reels', title: 'Judul' }).kind, 'reels');
  assert.deepEqual(facebookPlan([], 'baca', { link_url: 'https://example.com/a' }).payload,
    { message: 'baca', link: 'https://example.com/a' });
  assert.equal(facebookPlan([img(1), img(2)], 'album').kind, 'photos');
  assert.throws(() => facebookPlan([img(1), vid(2)], 'campur'), /tidak menerima carousel campuran/);
  assert.throws(() => facebookPlan([img(1)], 'x', { link_url: 'https://example.com' }), /tidak digabung media/);
  assert.throws(() => facebookPlan([img(1)], 'x', { format: 'story' }), /tidak dibuka API resmi/);
});

test('Threads: video, carousel campuran, poll, link, reply control', () => {
  assert.equal(threadsPlan([vid(1)], 'v').parentPayload.media_type, 'VIDEO');
  const carousel = threadsPlan([img(1), vid(2)], 'c');
  assert.deepEqual(carousel.childPayloads.map((c) => c.media_type), ['IMAGE', 'VIDEO']);
  assert.equal(carousel.parentPayload.media_type, 'CAROUSEL');
  const poll = threadsPlan([], 'pilih', { poll_options: ['A', 'B', 'C'], reply_control: 'mentioned_only' });
  assert.deepEqual(poll.parentPayload.poll_attachment, { option_a: 'A', option_b: 'B', option_c: 'C' });
  assert.equal(poll.parentPayload.reply_control, 'mentioned_only');
  assert.equal(threadsPlan([], 'link', { link_url: 'https://example.com' }).parentPayload.link_attachment,
    'https://example.com');
  assert.throws(() => threadsPlan([img(1)], 'x', { poll_options: ['A', 'B'] }), /hanya untuk post teks/);
  assert.throws(() => threadsPlan([], 'x', { poll_options: ['A'] }), /2-4 opsi/);
  assert.throws(() => validateWaveContent('youtube', [img(1)]), /butuh file video/);
});

test('opsi target gelombang ternormalisasi dan divalidasi per platform', () => {
  const out = normalizeTargetOptions({
    ig1: { format: 'story' },
    th1: { poll_options: [' Ya ', 'Tidak'], reply_control: 'followers_only', topic_tag: 'parenting' },
    fb1: { format: 'reels', title: 'Judul' },
  });
  assert.equal(out.ig1.format, 'story');
  assert.deepEqual(out.th1.poll_options, ['Ya', 'Tidak']);
  validatePostContentForDestinations(
    { mediaItems: [vid(1)], targetOptions: { ig1: { format: 'story' } } },
    [{ id: 'ig1', platform: 'instagram' }]);
  assert.throws(() => validatePostContentForDestinations(
    { mediaItems: [img(1)], targetOptions: { th1: { poll_options: ['A', 'B'] } } },
    [{ id: 'th1', platform: 'threads' }]), /hanya untuk post teks/);
  assert.throws(() => normalizeTargetOptions({ th1: { reply_control: 'semua' } }), /tidak valid/);
});

test('normalisasi post empat platform, merge, best-times, kuota YouTube', () => {
  const dest = { id: 'a1', workspace_id: 'w1' };
  const ig = normalizeWavePost('instagram',
    { id: 'm1', caption: 'c', media_type: 'VIDEO', media_product_type: 'REELS',
      media_url: 'https://cdn.example.com/v.mp4', permalink: 'https://instagram.com/p/x',
      timestamp: '2027-01-01T10:00:00Z', like_count: 10, comments_count: 2 }, dest,
    new Map([['m1', { post_id: 'p1', delivery_id: 'd1' }]]));
  assert.equal(ig.source, 'bereskonten');
  assert.equal(ig.metrics.engagements, 12);
  const fb = normalizeWavePost('facebook',
    { id: 'page_2', message: 'm', created_time: '2027-01-01T11:00:00Z',
      likes: { summary: { total_count: 5 } }, comments: { summary: { total_count: 1 } },
      shares: { count: 1 },
      insights: { data: [{ name: 'post_media_view', values: [{ value: 100 }] }] } }, dest);
  assert.equal(fb.metrics.views, 100);
  assert.equal(fb.metrics.engagement_rate, 0.07);
  const th = normalizeWavePost('threads',
    { id: 't1', text: 'halo', media_type: 'TEXT', timestamp: '2027-01-01T12:00:00Z' }, dest);
  assert.equal(th.metrics.engagements, null);
  const yt = normalizeWavePost('youtube',
    { id: 'y1', snippet: { title: 'Judul', publishedAt: '2027-01-01T13:00:00Z', channelId: 'ch' },
      statistics: { viewCount: '1000', likeCount: '50', commentCount: '5' } }, dest);
  assert.equal(yt.metrics.views, 1000);
  assert.equal(mergeWavePosts([{ data: [ig, fb] }, { data: [ig, yt] }]).length, 3);
  const now = Date.parse('2027-01-02T00:00:00Z');
  const best = bestTimesFromPosts([ig, fb, yt], { timezone: 'Asia/Jakarta', now, days: 30 });
  assert.equal(best.sample_posts, 3); // IG memakai engagements, FB/YouTube views
  assert.equal(best.audience_activity_available, false);
  assert.equal(best.data[0].audience_share, null);
  const quota = youtubeQuotaInfo({ published: 2 });
  assert.equal(quota.remaining_available, false);
  assert.equal(quota.default_buckets.videos_insert_calls_per_day, 100);
  assert.deepEqual(quota.local_today_utc, { published: 2 });
});

test('payload DM media dan reaksi resmi', () => {
  assert.deepEqual(dmMessagePayload({ attachment: { type: 'image', url: 'https://cdn.example.com/a.jpg' } }),
    { attachment: { type: 'image', payload: { url: 'https://cdn.example.com/a.jpg', is_reusable: false } } });
  assert.deepEqual(dmReactionPayload('c1', 'm1', 'love'),
    { recipient: { id: 'c1' }, sender_action: 'react', payload: { message_id: 'm1', reaction: 'love' } });
  assert.equal(dmReactionPayload('c1', 'm1', null).sender_action, 'unreact');
});

test('analytics: audience Facebook negara, metrik FB baru, YouTube negara, insight story IG', async () => {
  const calls = [];
  const provider = analyticsProviders({}, 'u1', {
    threadsConnection: async () => ({ access_token: 'x' }),
    connectionToken: async () => 'x',
    instagramContext: async (env, id) => ({ destination: { id }, token: 'ig-token' }),
    facebookContext: async (env, id) => ({ destination: { id }, pageId: 'page1', token: 'fb-token', metaToken: null }),
    youtubeContext: async (env, id) => ({ destination: { id }, token: 'yt-token' }),
    thGet: async () => ({ data: [] }),
    igGet: async (path) => {
      calls.push(path);
      if (path.includes('fields=media_type')) return { media_type: 'VIDEO', media_product_type: 'STORY' };
      return { data: [{ name: 'views', values: [{ value: 10 }] }] };
    },
    ytGet: async () => ({ items: [] }),
    graphGet: async (url) => { calls.push(url); return { rows: [['ID', 100]], columnHeaders: [] }; },
    graphGetFallback: async (url) => {
      calls.push(url);
      return { data: [{ name: 'page_follows_country', values: [{ value: { ID: 10 } }] }] };
    },
    linkedinInsights: async () => ({}), pinterestInsights: async () => ({}),
  });
  const fbAudience = await provider.metrics(
    { id: 'fb1', platform: 'facebook', connection_id: 'c', chat_id: 'page1' }, { breakdown: 'country' });
  assert.equal(fbAudience.insights[0].name, 'page_follows_country');
  await assert.rejects(provider.metrics(
    { id: 'fb1', platform: 'facebook', connection_id: 'c', chat_id: 'page1' }, { breakdown: 'age' }),
    (e) => e.code === 'platform_unsupported');
  await provider.metrics({ id: 'fb1', platform: 'facebook', connection_id: 'c', chat_id: 'page1' });
  assert.ok(calls.some((u) => String(u).includes('page_media_view')));
  assert.ok(!calls.some((u) => String(u).includes('page_impressions')));
  await provider.metrics(
    { id: 'yt1', platform: 'youtube', connection_id: 'c', chat_id: 'ch1' }, { breakdown: 'country' });
  assert.ok(calls.some((u) => String(u).includes('dimensions=country')));
  await provider.metrics(
    { id: 'ig1', platform: 'instagram', connection_id: 'c', chat_id: 'iguser' }, { post: 'story1' });
  assert.ok(calls.some((u) => String(u).includes('metric=views%2Creach%2Creplies')));
});

test('otomasi Threads/YouTube balasan publik resmi', () => {
  const th = testAutomation({ platform: 'threads', destination_id: 'th1', keyword: 'MAU',
    dm_text: 'x', public_reply_text: 'cek bio', text: 'mau dong' });
  assert.equal(th.action, 'public_reply');
  assert.equal(th.dm_preview, null);
  assert.equal(th.public_reply_preview, 'cek bio');
  assert.throws(() => testAutomation({ platform: 'youtube', keyword: 'MAU', dm_text: 'x', text: 'mau' }),
    /wajib memilih|wajib public_reply_text/);
});

function engagementEnv() {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return { _b: [], bind(...a) { this._b = a; return this; },
        async run() { const i = db.prepare(sql).run(...this._b.map((v) => v ?? null)); return { meta: { changes: Number(i.changes) } }; },
        async first() { return db.prepare(sql).get(...this._b.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._b.map((v) => v ?? null)) }; } };
    },
  };
  return { DB, _db: db };
}

test('DM attachment terkirim lewat aksi platform dan reaksi tersimpan', async () => {
  const env = engagementEnv();
  await ensureEngagementSchema(env);
  const now = new Date().toISOString();
  env._db.prepare(`INSERT INTO engagement_conversations
    (id,user_id,destination_id,platform,platform_conversation_id,contact_platform_id,status,first_seen_at,last_seen_at,created_at,updated_at)
    VALUES ('conv1','u1','ig1','instagram','pc1','contact1','open',?,?,?,?)`).run(now, now, now, now);
  let seen = null;
  const sent = await sendDm(env, {
    userId: 'u1', workspaceIds: [], conversationId: 'conv1',
    body: { attachment: { type: 'image', url: 'https://cdn.example.com/a.jpg' } },
    action: async (conv, message, attachment) => { seen = { message, attachment }; return { message_id: 'mid1' }; },
  });
  assert.equal(seen.attachment.type, 'image');
  assert.equal(sent.data[0].attachments[0].url, 'https://cdn.example.com/a.jpg');
  const reacted = await setDmReaction(env,
    { userId: 'u1', workspaceIds: [], messageId: sent.data[0].id, reaction: 'love' });
  assert.equal(reacted.reaction, 'love');
  const got = await getDmMessage(env, { userId: 'u1', workspaceIds: [], messageId: sent.data[0].id });
  assert.equal(got.conv.contact_platform_id, 'contact1');
});

test('OpenAPI gelombang terdaftar', () => {
  const paths = API_OPERATIONS.map((o) => `${o.method} ${o.path}`);
  for (const expected of [
    'get /v1/accounts/{id}/publishing-limit', 'get /v1/accounts/{id}/stories',
    'get /v1/instagram/stories', 'get /v1/instagram/story-insights',
    'get /v1/facebook/posts', 'post /v1/facebook/reply',
  ]) assert.ok(paths.includes(expected), expected);
  assert.equal(API_OPERATIONS.length, 301);
});

const worker = (await import('../apps/api/src/index.js')).default;
const sha256 = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');

async function routeFixture(){
  const env = engagementEnv();
  const db = env._db;
  const now = new Date().toISOString();
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, name TEXT, provider TEXT, password_hash TEXT,
      email_verified_at TEXT, plan TEXT, plan_expires_at TEXT, trial_ends_at TEXT,
      is_admin INTEGER DEFAULT 0, status TEXT DEFAULT 'active', account_type TEXT,
      onboarded_at TEXT, mode TEXT, timezone TEXT, preferences_json TEXT, google_sub TEXT,
      google_email TEXT, google_connected_at TEXT, disabled_at TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, colour TEXT, timezone TEXT, is_default INTEGER, created_at TEXT);
    CREATE TABLE workspace_members (id TEXT PRIMARY KEY, workspace_id TEXT, user_id TEXT, email TEXT, role TEXT, created_at TEXT);
    CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, name TEXT, chat_id TEXT, username TEXT,
      user_id TEXT, workspace_id TEXT, connection_id TEXT, metadata TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT, destination_id TEXT, status TEXT,
      scheduled_at TEXT, attempts INTEGER DEFAULT 0, error TEXT, next_attempt_at TEXT,
      provider_message_id TEXT, provider_post_id TEXT, published_at TEXT, claim_token TEXT,
      claim_expires_at TEXT, reported_manually INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT);
    CREATE TABLE api_keys (id TEXT PRIMARY KEY, name TEXT, key_hash TEXT, user_id TEXT, scopes TEXT,
      expires_at TEXT, last_used_at TEXT, revoked_at TEXT, created_at TEXT);
    CREATE TABLE connections (id TEXT PRIMARY KEY, platform TEXT, open_id TEXT, access_token TEXT,
      refresh_token TEXT, scope TEXT, expires_at TEXT, user_id TEXT, workspace_id TEXT,
      created_at TEXT, updated_at TEXT);
  `);
  db.prepare("INSERT INTO users (id,email,plan,status,created_at,updated_at) VALUES ('u1','a@b.c','pro','active',?,?)").run(now, now);
  db.prepare('INSERT INTO api_keys (id,name,key_hash,user_id,scopes,created_at) VALUES (?,?,?,?,?,?)')
    .run('k1', 'tes', await sha256('bk_test_key'), 'u1', 'read,write', now);
  for (const [id, platform, token] of [['c-meta', 'meta', 'meta-token'], ['c-th', 'threads', 'th-token'], ['c-yt', 'youtube', 'yt-token']]) {
    db.prepare('INSERT INTO connections (id,platform,open_id,access_token,expires_at,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(id, platform, 'ext-' + id, token, new Date(Date.now() + 86400000).toISOString(), 'u1', now, now);
  }
  for (const [id, platform, chat, username, conn] of [
    ['ig1', 'instagram', 'iguser', 'brand', 'c-meta'],
    ['fb1', 'facebook', 'page1', 'brandpage', 'c-meta'],
    ['th1', 'threads', 'thuser', 'brand', 'c-th'],
    ['yt1', 'youtube', 'ch1', 'brand', 'c-yt'],
  ]) {
    db.prepare('INSERT INTO destinations (id,platform,name,chat_id,username,user_id,connection_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(id, platform, id, chat, username, 'u1', conn, now, now);
  }
  return env;
}

test('exact-path history/publishing-limit/stories/platform-posts empat platform', async () => {
  const env=await routeFixture(),db=env._db,now=new Date().toISOString();
  const originalFetch = globalThis.fetch;
  const jsonRes = (body, headers = {}) => new Response(JSON.stringify(body),
    { status: 200, headers: { 'content-type': 'application/json', ...headers } });
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/iguser/media?')) return jsonRes({ data: [{ id: 'm1', caption: 'ig', media_type: 'IMAGE',
      media_url: 'https://cdn.example.com/a.jpg', permalink: 'https://instagram.com/p/a',
      timestamp: now, username: 'brand', like_count: 3, comments_count: 1 }] });
    if (u.includes('/iguser/content_publishing_limit')) return jsonRes({ data: [{ quota_usage: 2, config: { quota_total: 100 } }] });
    if (u.includes('/iguser/stories')) return jsonRes({ data: [{ id: 's1', media_type: 'IMAGE', timestamp: now }] });
    if (u.includes('/page1?fields=access_token')) return jsonRes({ id: 'page1', access_token: 'page-token', name: 'Brand' });
    if (u.includes('/page1/published_posts')) return jsonRes({ data: [{ id: 'page1_9', message: 'fb',
      created_time: now, permalink_url: 'https://facebook.com/page1/posts/9',
      likes: { summary: { total_count: 4 } }, comments: { summary: { total_count: 1 } }, shares: { count: 0 } }] });
    if (u.includes('/page1?fields=id,name')) return jsonRes({ id: 'page1', name: 'Brand' },
      { 'x-app-usage': JSON.stringify({ call_count: 1 }) });
    if (u.includes('/thuser/threads_publishing_limit')) return jsonRes({ data: [{ quota_usage: 5, config: { quota_total: 250 } }] });
    if (u.includes('/thuser/threads?')) return jsonRes({ data: [{ id: 't1', username: 'brand', text: 'th',
      media_type: 'TEXT', permalink: 'https://threads.net/@brand/post/x', timestamp: now }] });
    if (u.includes('youtube/v3/channels')) return jsonRes({ items: [{ id: 'ch1',
      contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] });
    if (u.includes('youtube/v3/playlistItems')) return jsonRes({ items: [{ contentDetails: { videoId: 'y1' } }] });
    if (u.includes('youtube/v3/videos')) return jsonRes({ items: [{ id: 'y1',
      snippet: { title: 'YT', publishedAt: now, channelId: 'ch1' },
      statistics: { viewCount: '100', likeCount: '9', commentCount: '1' } }] });
    return jsonRes({ error: { message: 'mock tidak dikenal: ' + u } });
  };
  const call = async (path) => {
    const res = await worker.fetch(new Request('https://x.test' + path,
      { headers: { authorization: 'Bearer bk_test_key' } }), env);
    return { status: res.status, body: await res.json() };
  };
  try {
    const igHistory = await call('/v1/accounts/ig1/history');
    assert.equal(igHistory.status, 200, JSON.stringify(igHistory.body));
    assert.equal(igHistory.body.data[0].platform, 'instagram');
    const igLimit = await call('/v1/accounts/ig1/publishing-limit');
    assert.equal(igLimit.body.data.quota_usage, 2);
    const stories = await call('/v1/accounts/ig1/stories');
    assert.equal(stories.body.data[0].id, 's1');
    const thLimit = await call('/v1/accounts/th1/threads/publishing-limit');
    assert.equal(thLimit.body.data.quota_usage, 5);
    const ytLimit = await call('/v1/accounts/yt1/publishing-limit');
    assert.equal(ytLimit.body.data.remaining_available, false);
    const fbLimit = await call('/v1/accounts/fb1/publishing-limit');
    assert.equal(fbLimit.body.data.app_usage.call_count, 1);
    const all = await call('/v1/platform-posts?account_ids=ig1,fb1,th1,yt1');
    assert.equal(all.status, 200, JSON.stringify(all.body));
    assert.deepEqual([...new Set(all.body.data.map((p) => p.platform))].sort(),
      ['facebook', 'instagram', 'threads', 'youtube']);
    const best = await call('/v1/accounts/yt1/best-times?timezone=Asia/Jakarta');
    assert.equal(best.status, 200, JSON.stringify(best.body));
    assert.equal(best.body.data.platform, 'youtube');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

import { createHmac } from 'node:crypto';
import { permissionForRoute } from '../apps/api/src/route-permissions.js';
import { sessionStorageId } from '../apps/api/src/google-auth.js';

test('Meta comments and TikTok Business enforce actual destination role even with misleading workspace',async t=>{
  const env=await routeFixture(), db=env._db;
  db.exec(`ALTER TABLE users ADD COLUMN picture TEXT;
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT,created_at TEXT);
    INSERT INTO workspaces VALUES ('shared','owner','Shared','', 'UTC',0,'t'),('own','u1','Own','','UTC',1,'t');
    INSERT INTO workspace_members VALUES('m','shared','u1','a@b.c','member','t');
    INSERT INTO destinations(id,platform,name,chat_id) VALUES('tt','tiktok','TikTok','tt-remote');
    UPDATE destinations SET user_id='owner',workspace_id='shared';`);
  const session='a'.repeat(64);
  db.prepare("INSERT INTO sessions VALUES(?,'u1','2099-01-01','t')").run(await sessionStorageId(session));
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('unexpected provider request')});
  const call=(path,method='GET',cookie='')=>worker.fetch(new Request('https://x.test'+path,{
    method,headers:{authorization:'Bearer bk_test_key',cookie,'content-type':'application/json'},
    body:method==='POST'?'{}':undefined}),env);
  for(const [platform,id] of [['facebook','page1'],['instagram','ig1'],['threads','th1']]){
    for(const method of ['GET','POST']){
      const route='/v1/'+platform+'/'+(method==='POST'?'reply':platform==='threads'?'replies':'comments');
      assert.equal(permissionForRoute(method,route),method==='GET'?'inbox:read':'inbox:send');
      const res=await call(route+'?workspace_id=own&destination_id='+id,method);
      assert.equal(res.status,403,route+' '+await res.text());
    }
  }
  const {ensureShopeeSellerSchema}=await import('../apps/api/src/shopee-seller.js');
  await ensureShopeeSellerSchema(env);
  const shop=crypto.randomUUID();
  db.prepare("INSERT INTO shopee_seller_shops(id,user_id,workspace_id,shop_id,access_token,created_at,updated_at) VALUES(?,'owner','shared','555','fixture','t','t')").run(shop);
  for(const id of [shop,'555']){
    for(const [verb,op] of [['GET','/payment/escrow-list'],['POST','/refresh'],['DELETE',''],['POST','/chat/send']]){
      const result=await call('/v1/shopee-seller/shops/'+id+op+'?workspace_id=own',verb);
      assert.equal(result.status,403,verb+op+' '+await result.text());
    }
  }
  assert.equal(db.prepare('SELECT COUNT(*) n FROM shopee_seller_shops').get().n,1);
  const cookie='bk_session='+session;
  const state=crypto.randomUUID();
  for(const path of ['/auth/tiktok-business/start?destination_id=tt',
      '/auth/tiktok-business/callback?code=test&state='+state]){
    const res=await call(path,'GET',cookie+'; bk_ttb_dest=tt; bk_ttb_state='+state);
    assert.equal(res.status,403,path+' '+(await res.text()).slice(0,120));
  }
  assert.equal(calls,0);
});

test('signed Meta webhook refuses ambiguous legacy destination before routing',async()=>{
  const env=await routeFixture();
  env.META_APP_SECRET='fixture';
  env._db.exec("INSERT INTO destinations(id,platform,chat_id,user_id,workspace_id) VALUES('fb2','facebook','page1','other','other')");
  const body=JSON.stringify({object:'page',entry:[{id:'page1',messaging:[{message:{text:'fixture'}}]}]});
  const signature=createHmac('sha256',env.META_APP_SECRET).update(body).digest('hex');
  const res=await worker.fetch(new Request('https://x.test/webhooks/meta',{method:'POST',body,
    headers:{'x-hub-signature-256':'sha256='+signature}}),env);
  assert.equal(res.status,409,await res.text());
});
