// Gelombang LinkedIn/Pinterest: bug pinterestPins, boards:write opt-in,
// publishing-limit/audience jujur, history/best-times dari data resmi,
// video/article/link/visibility LinkedIn, komentar organisasi, video Pin
// + alt_text + link non-Shopee + validasi board Pinterest, OpenAPI hidup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { encryptTokenValue } from '../packages/shared/src/security.js';
import {
  linkedinPost, linkedinPublishingLimit, linkedinAudience,
  linkedinOrganizationComments, linkedinOrganizationComment, linkedinScopes,
} from '../apps/api/src/linkedin.js';
import {
  pinterestPost, pinterestPins, pinterestScopes, pinterestCreateBoard,
  pinterestPublishingLimit, pinterestAudience,
} from '../apps/api/src/pinterest.js';
import { normalizePlatformPost, platformBestTimes, mergePlatformPosts } from '../apps/api/src/platform-history.js';
import { normalizeTargetOptions, validatePostContentForDestinations } from '../apps/api/src/post-content.js';
import { API_OPERATIONS, buildOpenApi } from '../apps/api/src/openapi.js';
import { composeClient } from '../apps/web/src/dashboard-compose-client.js';

function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE connections (
    id TEXT PRIMARY KEY, platform TEXT, open_id TEXT, access_token TEXT,
    refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT,
    updated_at TEXT, user_id TEXT, workspace_id TEXT)`);
  const DB = {
    prepare(sql) {
      return { _b: [], bind(...a) { this._b = a; return this; },
        async run() { const i = db.prepare(sql).run(...this._b.map((v) => v ?? null)); return { success: true, meta: { changes: Number(i.changes) } }; },
        async first() { return db.prepare(sql).get(...this._b.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._b.map((v) => v ?? null)) }; } };
    },
  };
  return { DB, _db: db, TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    LINKEDIN_CLIENT_ID: 'li-id', LINKEDIN_CLIENT_SECRET: 'li-secret',
    PINTEREST_CLIENT_ID: 'pin-id', PINTEREST_CLIENT_SECRET: 'pin-secret', ...extra };
}
async function addConn(env, { id, platform, scope = '', token = 'tok' }) {
  env._db.prepare(`INSERT INTO connections (id,platform,access_token,refresh_token,scope,expires_at,created_at,updated_at,user_id)
    VALUES (?,?,?,'',?,?,?,?, 'user-a')`)
    .run(id, platform, await encryptTokenValue(env, token), scope,
      String(Date.now() + 3600_000), '2027-01-01', '2027-01-01');
}
function mockFetch(handler) {
  const calls = []; const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const call = { url: String(url), init }; calls.push(call);
    const out = await handler(call);
    if (out instanceof Response) return out;
    return new Response(out.body === undefined ? null : JSON.stringify(out.body), {
      status: out.status || 200, headers: out.headers || {},
    });
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}
const liDest = { id: 'li1', platform: 'linkedin', chat_id: 'urn:li:person:me', connection_id: 'li-c', user_id: 'user-a' };
const liOrg = { id: 'li2', platform: 'linkedin', chat_id: 'urn:li:organization:42', connection_id: 'li-c', user_id: 'user-a' };
const pinDest = { id: 'pin1', platform: 'pinterest', chat_id: '12345', connection_id: 'pin-c', user_id: 'user-a' };

test('pinterestPins tidak lagi ReferenceError dan membaca board destination', async () => {
  const env = makeEnv(); await addConn(env, { id: 'pin-c', platform: 'pinterest' });
  const mock = mockFetch(async () => ({ body: { items: [
    { id: '99', board_id: '12345', title: 'Pin', alt_text: 'alt', created_at: '2027-01-01T00:00:00Z',
      media: { media_type: 'image', images: { '600x': { url: 'https://img.example.test/a.jpg' } } } },
  ] } }));
  try {
    const pins = await pinterestPins(env, pinDest, 25, 'user-a');
    assert.equal(pins[0].id, '99'); assert.equal(pins[0].alt_text, 'alt');
    assert.match(mock.calls[0].url, /\/boards\/12345\/pins/);
  } finally { mock.restore(); }
});

test('boards:write hanya bila konfigurasi mengizinkan', () => {
  assert.doesNotMatch(pinterestScopes({}), /boards:write/);
  assert.equal(pinterestScopes({ PINTEREST_SCOPES: 'boards:write,boards:read,pins:write,user_accounts:read' }),
    'boards:read,pins:write,user_accounts:read');
  assert.match(pinterestScopes({ PINTEREST_ENABLE_BOARDS_WRITE: '1' }), /boards:write/);
  assert.match(pinterestScopes({ PINTEREST_ENABLE_BOARDS_WRITE: '1',
    PINTEREST_SCOPES: 'boards:write,boards:read,pins:write,user_accounts:read' }), /boards:write/);
});

test('create board ditolak jujur tanpa flag/grant, jalan dengan keduanya', async () => {
  const env = makeEnv(); await addConn(env, { id: 'pin-c', platform: 'pinterest', scope: 'boards:read pins:write' });
  const mock = mockFetch(async () => ({ status: 201, body: { id: '777', name: 'Baru', privacy: 'PUBLIC' } }));
  try {
    await assert.rejects(() => pinterestCreateBoard(env, pinDest, { name: 'Baru' }, 'user-a'),
      (e) => e.code === 'boards_write_not_enabled' && e.status === 403);
    assert.equal(mock.calls.length, 0);
    env.PINTEREST_ENABLE_BOARDS_WRITE = '1';
    await assert.rejects(() => pinterestCreateBoard(env, pinDest, { name: 'Baru' }, 'user-a'),
      (e) => e.code === 'needs_reauth');
    assert.equal(mock.calls.length, 0);
    env._db.prepare("UPDATE connections SET scope='boards:read boards:write pins:write' WHERE id='pin-c'").run();
    const board = await pinterestCreateBoard(env, pinDest, { name: 'Baru', privacy: 'SECRET' }, 'user-a');
    assert.equal(board.id, '777');
    assert.equal(JSON.parse(mock.calls[0].init.body).privacy, 'SECRET');
    await assert.rejects(() => pinterestCreateBoard(env, pinDest, { name: 'X', privacy: 'ANEH' }, 'user-a'), /privacy/);
  } finally { mock.restore(); }
});

test('publishing-limit jujur: scope diminta vs diberikan, kuota null', async () => {
  const env = makeEnv();
  await addConn(env, { id: 'li-c', platform: 'linkedin', scope: 'openid profile' });
  await addConn(env, { id: 'pin-c', platform: 'pinterest', scope: '' });
  const li = await linkedinPublishingLimit(env, liDest, 'user-a');
  assert.equal(li.text_limit, 3000); assert.equal(li.quota, null);
  assert.equal(li.publishing_access, 'reconnect'); // grant tercatat tanpa w_member_social
  assert.deepEqual(li.visibility_options, ['PUBLIC', 'CONNECTIONS']);
  const pin = await pinterestPublishingLimit(env, pinDest, 'user-a');
  assert.equal(pin.quota, null);
  assert.equal(pin.boards_write.config_enabled, false);
  assert.equal(pin.boards_write.granted, null); // grant tidak tercatat = unknown
  assert.equal(pin.access_tier, 'unknown');
});

test('LinkedIn menolak teks >3000 dan visibility Page non-PUBLIC sebelum API', async () => {
  const env = makeEnv(); await addConn(env, { id: 'li-c', platform: 'linkedin' });
  const mock = mockFetch(async () => ({ status: 201, headers: { 'x-restli-id': 'urn:li:share:1' } }));
  try {
    await assert.rejects(() => linkedinPost(env, liDest, {}, 'x'.repeat(3001)), /3000/);
    await assert.rejects(() => linkedinPost(env, liOrg, { options: { visibility: 'CONNECTIONS' } }, 'halo'), /PUBLIC/);
    assert.equal(mock.calls.length, 0);
    await linkedinPost(env, liDest, { options: { visibility: 'CONNECTIONS' } }, 'halo');
    assert.equal(JSON.parse(mock.calls[0].init.body).visibility, 'CONNECTIONS');
  } finally { mock.restore(); }
});

test('LinkedIn article/link dan video resmi', async () => {
  const env = makeEnv(); await addConn(env, { id: 'li-c', platform: 'linkedin' });
  const mock = mockFetch(async (call) => {
    if (call.url.includes('cdn.example.test/clip.mp4')) {
      return new Response(new Uint8Array([1, 2, 3, 4]), { headers: { 'content-type': 'video/mp4' } });
    }
    if (call.url.includes('rest/videos?action=initializeUpload')) return { body: { value: {
      video: 'urn:li:video:9', uploadToken: 'ut',
      uploadInstructions: [{ uploadUrl: 'https://upload.example.test/part', firstByte: 0, lastByte: 3 }] } } };
    if (call.url.includes('upload.example.test')) return new Response(null, { status: 201, headers: { etag: '"etag1"' } });
    if (call.url.includes('rest/videos?action=finalizeUpload')) return { body: {} };
    if (call.url.includes('rest/videos/')) return { body: { status: 'AVAILABLE' } };
    return { status: 201, headers: { 'x-restli-id': 'urn:li:share:2' } };
  });
  try {
    await linkedinPost(env, liDest,
      { options: { link_url: 'https://example.test/artikel', title: 'Judul', description: 'Ringkas' } }, 'Baca ini');
    let body = JSON.parse(mock.calls.at(-1).init.body);
    assert.equal(body.content.article.source, 'https://example.test/artikel');
    assert.equal(body.content.article.title, 'Judul');

    await linkedinPost(env, liDest, { media_url: 'https://cdn.example.test/clip.mp4', alt_text: 'video alt' }, 'Video');
    body = JSON.parse(mock.calls.at(-1).init.body);
    assert.equal(body.content.media.id, 'urn:li:video:9');
    const finalize = mock.calls.find((c) => c.url.includes('finalizeUpload'));
    assert.deepEqual(JSON.parse(finalize.init.body).finalizeUploadRequest.uploadedPartIds, ['etag1']);
  } finally { mock.restore(); }
});

test('komentar organisasi LinkedIn resmi; profil pribadi ditolak', async () => {
  const env = makeEnv(); await addConn(env, { id: 'li-c', platform: 'linkedin' });
  const mock = mockFetch(async (call) => call.init.method === 'POST'
    ? { status: 201, headers: { 'x-restli-id': 'urn:li:comment:1' }, body: {} }
    : { body: { elements: [{ id: 'c1', actor: 'urn:li:person:x', message: { text: 'Halo' } }] } });
  try {
    const list = await linkedinOrganizationComments(env, liOrg, 'urn:li:share:5', { ownerUserId: 'user-a' });
    assert.equal(list.data[0].text, 'Halo');
    assert.match(mock.calls[0].url, /socialActions\/urn%3Ali%3Ashare%3A5\/comments/);
    const made = await linkedinOrganizationComment(env, liOrg,
      { postId: 'urn:li:share:5', text: 'Terima kasih', ownerUserId: 'user-a' });
    assert.equal(made.comment_id, 'urn:li:comment:1');
    assert.equal(JSON.parse(mock.calls[1].init.body).actor, 'urn:li:organization:42');
    await assert.rejects(() => linkedinOrganizationComment(env, liDest,
      { postId: 'urn:li:share:5', text: 'x', ownerUserId: 'user-a' }), /organisasi/);
  } finally { mock.restore(); }
  assert.match(linkedinScopes({ LINKEDIN_ENABLE_ORG: '1' }), /w_organization_social_feed/);
  assert.doesNotMatch(linkedinScopes({}), /organization/);
});

test('audience LinkedIn Page resmi, profil pribadi tidak dikarang', async () => {
  const env = makeEnv(); await addConn(env, { id: 'li-c', platform: 'linkedin' });
  const personal = await linkedinAudience(env, liDest, 'user-a');
  assert.equal(personal.available, false); assert.equal(personal.follower_count, null);
  const mock = mockFetch(async (call) => call.url.includes('FollowerStatistics')
    ? { body: { elements: [{ totalFollowerCount: 123 }] } }
    : { body: { elements: [{ totalShareStatistics: { impressionCount: 10 } }] } });
  try {
    const org = await linkedinAudience(env, liOrg, 'user-a');
    assert.equal(org.follower_count, 123); assert.equal(org.demographics_available, false);
  } finally { mock.restore(); }
});

test('Pinterest link non-Shopee + alt_text; Shopee tetap disclosure; board asing ditolak', async () => {
  const env = makeEnv(); await addConn(env, { id: 'pin-c', platform: 'pinterest' });
  const mock = mockFetch(async () => ({ status: 201, body: { id: 'pin-1' } }));
  try {
    await pinterestPost(env, pinDest,
      { media_url: 'https://cdn.example.test/a.jpg', alt_text: 'deskripsi gambar',
        options: { link_url: 'https://example.test/produk', title: 'Judul' } }, 'Deskripsi biasa');
    let body = JSON.parse(mock.calls[0].init.body);
    assert.equal(body.link, 'https://example.test/produk');
    assert.equal(body.alt_text, 'deskripsi gambar');
    assert.doesNotMatch(body.description, /#affiliate/);

    await pinterestPost(env, pinDest,
      { media_url: 'https://cdn.example.test/a.jpg',
        options: { link_url: 'https://shopee.co.id/produk-i.1.2' } }, 'Produk bagus');
    body = JSON.parse(mock.calls[1].init.body);
    assert.match(body.description, /#affiliate/);

    await assert.rejects(() => pinterestPost(env, pinDest,
      { media_url: 'https://cdn.example.test/a.jpg', options: { board_id: '99999' } }, 'x'), /board/);
    await assert.rejects(() => pinterestPost(env, pinDest,
      { media_url: 'https://cdn.example.test/a.jpg', alt_text: 'x'.repeat(501) }, 'x'), /alt_text/);
  } finally { mock.restore(); }
});

test('Pinterest video Pin lewat register-upload-poll-create', async () => {
  const env = makeEnv(); await addConn(env, { id: 'pin-c', platform: 'pinterest' });
  const mock = mockFetch(async (call) => {
    if (call.url.includes('cdn.example.test/clip.mp4')) {
      return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'video/mp4' } });
    }
    if (call.url.endsWith('/v5/media')) return { body: { media_id: 'm1',
      upload_url: 'https://upload.example.test/s3', upload_parameters: { key: 'k', policy: 'p' } } };
    if (call.url.includes('upload.example.test')) return new Response(null, { status: 204 });
    if (call.url.includes('/v5/media/m1')) return { body: { status: 'succeeded' } };
    return { status: 201, body: { id: 'pin-video' } };
  });
  try {
    const out = await pinterestPost(env, pinDest,
      { media_url: 'https://cdn.example.test/clip.mp4', alt_text: 'alt video',
        options: { cover_image_url: 'https://cdn.example.test/cover.jpg' } }, 'Pin video');
    assert.equal(out.provider_message_id, 'pin-video');
    const body = JSON.parse(mock.calls.at(-1).init.body);
    assert.deepEqual(body.media_source, { source_type: 'video_id', media_id: 'm1',
      cover_image_url: 'https://cdn.example.test/cover.jpg' });
    const upload = mock.calls.find((c) => c.url.includes('upload.example.test'));
    assert.ok(upload.init.body instanceof FormData);
    assert.equal(upload.init.body.get('key'), 'k');
  } finally { mock.restore(); }
});

test('audience Pinterest dari profil + analytics resmi', async () => {
  const env = makeEnv(); await addConn(env, { id: 'pin-c', platform: 'pinterest' });
  const mock = mockFetch(async (call) => call.url.includes('/analytics')
    ? { body: { all: { IMPRESSION: 10 } } }
    : { body: { username: 'toko', account_type: 'BUSINESS', follower_count: 50, monthly_views: 900 } });
  try {
    const out = await pinterestAudience(env, pinDest, { ownerUserId: 'user-a' });
    assert.equal(out.follower_count, 50); assert.equal(out.monthly_views, 900);
    assert.equal(out.demographics_available, false);
  } finally { mock.restore(); }
});

test('history/best-times/platform-posts normalisasi tanpa metrik karangan', () => {
  const dest = { id: 'li1', workspace_id: 'w1' };
  const known = new Map([['urn:li:share:1', { post_id: 'p1', delivery_id: 'd1' }]]);
  const post = normalizePlatformPost('linkedin',
    { id: 'urn:li:share:1', text: 'Halo', created_at: '2027-01-01T03:00:00.000Z', media: { type: 'image', id: 'urn:li:image:1', url: null } },
    dest, known);
  assert.equal(post.external, false); assert.equal(post.metrics.engagements, null);
  assert.equal(post.media.original_media_available, false);
  const merged = mergePlatformPosts([{ data: [post] }, { data: [post] }]);
  assert.equal(merged.length, 1);
  const best = platformBestTimes([post], { now: Date.parse('2027-01-02T00:00:00Z'), platform: 'linkedin' });
  assert.equal(best.sample_posts, 1);
  assert.match(best.method, /density_only/);
  assert.equal(best.data[0].audience_share, null);
  assert.equal(best.data[0].confidence, 'low');
});

test('opsi target LinkedIn/Pinterest tervalidasi', () => {
  const opts = normalizeTargetOptions({ li1: { visibility: 'CONNECTIONS', link_url: 'https://example.test/a', media_type: 'article' },
    pin1: { alt_text: 'alt', cover_image_url: 'https://cdn.example.test/c.jpg', media_type: 'video', board_id: '12345' } });
  validatePostContentForDestinations({ mediaItems: [{ url: 'https://cdn.example.test/v.mp4' }], targetOptions: opts },
    [{ id: 'li1', platform: 'linkedin', chat_id: 'urn:li:person:me' },
     { id: 'pin1', platform: 'pinterest', chat_id: '12345' }]);
  assert.throws(() => normalizeTargetOptions({ li1: { visibility: 'PRIVATE' } }), /visibility/);
  assert.throws(() => validatePostContentForDestinations(
    { mediaItems: [{ url: 'https://cdn.example.test/a.jpg' }, { url: 'https://cdn.example.test/b.jpg' }] },
    [{ id: 'pin1', platform: 'pinterest', chat_id: '12345' }]), /satu media|satu|multi/);
  assert.throws(() => validatePostContentForDestinations(
    { mediaItems: [{ url: 'https://cdn.example.test/a.jpg' }], targetOptions: { pin1: { board_id: '999' } } },
    [{ id: 'pin1', platform: 'pinterest', chat_id: '12345' }]), /board_id/);
});

test('OpenAPI hanya route hidup LinkedIn/Pinterest dan compose hints jujur', () => {
  const paths = new Set(API_OPERATIONS.map((op) => `${op.method} ${op.path}`));
  for (const route of [
    'get /v1/accounts/{id}/boards', 'post /v1/accounts/{id}/boards',
    'get /v1/accounts/{id}/publishing-limit', 'get /v1/accounts/{id}/audience',
    'get /v1/accounts/{id}/history', 'get /v1/accounts/{id}/posts',
    'get /v1/accounts/{id}/posts/{postId}', 'get /v1/accounts/{id}/posts/{postId}/media',
    'get /v1/accounts/{id}/best-times', 'get /v1/platform-posts',
    'get /v1/linkedin/comments', 'post /v1/linkedin/comments',
    'get /v1/pinterest/boards', 'post /v1/pinterest/boards',
    'get /v1/pinterest/publishing-limit', 'get /v1/pinterest/audience',
  ]) assert.ok(paths.has(route), route);
  const spec = buildOpenApi('https://bereskonten.pages.dev');
  assert.ok(spec.paths['/v1/accounts/{id}/boards'].post);
  assert.match(composeClient, /3\.000 karakter \(lebih ditolak/);
  assert.match(composeClient, /Link boleh non-Shopee/);
  assert.match(composeClient, /satu video \(MP4\/MOV\)/);
});

const worker = (await import('../apps/api/src/index.js')).default;
const sha256 = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');

test('route exact LinkedIn/Pinterest hidup lewat worker', async () => {
  const env = makeEnv();
  const now = new Date().toISOString();
  env._db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, name TEXT, provider TEXT, password_hash TEXT,
      email_verified_at TEXT, plan TEXT, plan_expires_at TEXT, trial_ends_at TEXT,
      is_admin INTEGER DEFAULT 0, status TEXT DEFAULT 'active', account_type TEXT,
      onboarded_at TEXT, mode TEXT, timezone TEXT, preferences_json TEXT, google_sub TEXT,
      google_email TEXT, google_connected_at TEXT, disabled_at TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, colour TEXT, timezone TEXT, is_default INTEGER, created_at TEXT);
    CREATE TABLE workspace_members (id TEXT PRIMARY KEY, workspace_id TEXT, user_id TEXT, email TEXT, role TEXT, created_at TEXT);
    CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, name TEXT, chat_id TEXT, username TEXT,
      user_id TEXT, workspace_id TEXT, connection_id TEXT, metadata TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE posts (id TEXT PRIMARY KEY, text TEXT, title TEXT, media_url TEXT, link_url TEXT, alt_text TEXT,
      destination_ids TEXT, caption_variants TEXT, expires_at TEXT, scheduled_at TEXT, status TEXT,
      user_id TEXT, workspace_id TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT, destination_id TEXT, status TEXT,
      scheduled_at TEXT, attempts INTEGER DEFAULT 0, error TEXT, next_attempt_at TEXT,
      provider_message_id TEXT, provider_post_id TEXT, published_at TEXT, claim_token TEXT, claim_expires_at TEXT,
      reported_manually INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT);
    CREATE TABLE api_keys (id TEXT PRIMARY KEY, name TEXT, key_hash TEXT, user_id TEXT, scopes TEXT,
      expires_at TEXT, last_used_at TEXT, revoked_at TEXT, created_at TEXT);`);
  env._db.prepare("INSERT INTO users (id,email,plan,status,created_at,updated_at) VALUES ('user-a','a@b.c','pro','active',?,?)").run(now, now);
  env._db.prepare('INSERT INTO api_keys (id,name,key_hash,user_id,scopes,created_at) VALUES (?,?,?,?,?,?)')
    .run('k1', 'tes', await sha256('bk_test_key'), 'user-a', 'read,write', now);
  await addConn(env, { id: 'li-c', platform: 'linkedin', scope: 'openid profile w_member_social' });
  await addConn(env, { id: 'pin-c', platform: 'pinterest', scope: 'boards:read pins:read pins:write user_accounts:read' });
  env._db.prepare('INSERT INTO destinations (id,platform,name,chat_id,user_id,connection_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
    .run('li1', 'linkedin', 'LI', 'urn:li:person:me', 'user-a', 'li-c', now, now);
  env._db.prepare('INSERT INTO destinations (id,platform,name,chat_id,user_id,connection_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
    .run('pin1', 'pinterest', 'Pin', '12345', 'user-a', 'pin-c', now, now);

  const call = (method, path, body) => worker.fetch(new Request('https://x.test' + path, {
    method, headers: { authorization: 'Bearer bk_test_key', 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env);

  const mock = mockFetch(async (c) => {
    if (c.url.includes('api.linkedin.com/rest/posts')) return { body: { elements: [
      { id: 'urn:li:share:1', author: 'urn:li:person:me', commentary: 'Halo LI',
        createdAt: Date.parse('2027-01-01T03:00:00Z'), visibility: 'PUBLIC' }] } };
    if (c.url.includes('/v5/pins/99')) return { body:
      { id: '99', board_id: '12345', title: 'Pin satu', created_at: '2027-01-01T04:00:00Z',
        media: { images: { '600x': { url: 'https://img.example.test/a.jpg' } } } } };
    if (c.url.includes('/v5/boards/12345/pins')) return { body: { items: [
      { id: '99', board_id: '12345', title: 'Pin satu', created_at: '2027-01-01T04:00:00Z',
        media: { images: { '600x': { url: 'https://img.example.test/a.jpg' } } } }] } };
    if (c.url.includes('/v5/boards')) return { body: { items: [{ id: '12345', name: 'Board', privacy: 'PUBLIC' }] } };
    if (c.url.includes('/v5/user_account/analytics')) return { body: { all: { IMPRESSION: 5 } } };
    if (c.url.includes('/v5/user_account')) return { body: { username: 'toko', follower_count: 7, monthly_views: 70 } };
    return { status: 404, body: {} };
  });
  try {
    let res = await call('GET', '/v1/accounts/pin1/boards');
    assert.equal(res.status, 200);
    let data = await res.json();
    assert.equal(data.data[0].id, '12345');
    assert.equal(data.boards_write.config_enabled, false);

    res = await call('POST', '/v1/accounts/pin1/boards', { name: 'Baru' });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error.code, 'boards_write_not_enabled');

    res = await call('GET', '/v1/accounts/li1/publishing-limit');
    assert.equal(res.status, 200);
    assert.equal((await res.json()).data.text_limit, 3000);

    res = await call('GET', '/v1/accounts/li1/history');
    assert.equal(res.status, 200);
    data = await res.json();
    assert.equal(data.data[0].platform, 'linkedin');
    assert.equal(data.data[0].external, true);

    res = await call('GET', '/v1/accounts/pin1/posts/99/media');
    assert.equal(res.status, 200);
    data = await res.json();
    assert.equal(data.data.cover_image_url, 'https://img.example.test/a.jpg');

    res = await call('GET', '/v1/accounts/pin1/best-times?days=90');
    assert.equal(res.status, 200);
    assert.equal((await res.json()).data.sample_posts, 1);

    res = await call('GET', '/v1/accounts/pin1/audience');
    assert.equal(res.status, 200);
    data = await res.json();
    assert.equal(data.audience.follower_count, 7);
    assert.equal(data.demographics_available, false);
    res = await call('GET', '/v1/accounts/pin1/audience?breakdown=age');
    assert.equal(res.status, 422); // demografi eksplisit tidak dikarang

    res = await call('GET', '/v1/platform-posts?account_ids=li1,pin1');
    assert.equal(res.status, 200);
    data = await res.json();
    assert.equal(data.data.length, 2);
    assert.deepEqual(new Set(data.data.map((p) => p.platform)), new Set(['linkedin', 'pinterest']));

    res = await call('POST', '/v1/posts', { text: 'x'.repeat(3001), destination_ids: ['li1'] });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, 'linkedin_text_too_long');

    res = await call('POST', '/v1/posts', {
      text: 'Pin umum', destination_ids: ['pin1'],
      media_url: 'https://cdn.example.test/a.jpg', link_url: 'https://example.test/produk',
      alt_text: 'alt pin',
    });
    assert.equal(res.status, 201);
    data = await res.json();
    assert.equal(data.link_url, 'https://example.test/produk');
    assert.doesNotMatch(data.text, /#affiliate/);
  } finally { mock.restore(); }
});
