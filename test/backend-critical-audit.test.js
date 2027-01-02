// Regresi audit backend kritis: CSRF Google/OAuth, fallback token global,
// kepemilikan destination, scope admin, demo, host tepercaya, media, dan
// idempotency. Semua lewat worker fetch asli dengan D1 shim SQLite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { trustedHost, trustedOrigin, corsPreflight } from '../apps/api/src/http-security.js';

const worker = (await import('../apps/api/src/index.js')).default;
const NOW = new Date().toISOString();
const FUTURE = new Date(Date.now() + 30 * 86400_000).toISOString();
const SESSION_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const DEMO_CONN = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const sha256 = async (t) => [...new Uint8Array(
  await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');

let googleProfile = { sub: 'g-a', email: 'a@example.test', email_verified: true, name: 'A' };
const fetchCalls = [];
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  fetchCalls.push({ url: u, init });
  const body = u.includes('oauth2.googleapis.com/token') ? { access_token: 'g-token' }
    : u.includes('openidconnect.googleapis.com') ? googleProfile
    : u.includes('open.tiktokapis.com/v2/post/publish/content/init')
      ? { error: { code: 'ok' }, data: { publish_id: 'pub-1' } }
    : { error: { message: 'mock tidak dikenal: ' + u } };
  return {
    ok: true, status: 200,
    headers: { get: () => null },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
};

async function makeEnv() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, name TEXT, picture TEXT,
      provider TEXT, password_hash TEXT, email_verified_at TEXT, plan TEXT,
      plan_expires_at TEXT, trial_ends_at TEXT, is_admin INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active', account_type TEXT, onboarded_at TEXT,
      mode TEXT, timezone TEXT, preferences_json TEXT, google_sub TEXT,
      google_email TEXT, google_connected_at TEXT, disabled_at TEXT,
      created_at TEXT, updated_at TEXT);
    CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT, expires_at TEXT, created_at TEXT);
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, colour TEXT,
      timezone TEXT, is_default INTEGER, created_at TEXT);
    CREATE TABLE workspace_members (id TEXT PRIMARY KEY, workspace_id TEXT, user_id TEXT,
      email TEXT, role TEXT, created_at TEXT);
    CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, name TEXT, chat_id TEXT,
      username TEXT, user_id TEXT, workspace_id TEXT, connection_id TEXT, metadata TEXT,
      created_at TEXT, updated_at TEXT);
    CREATE TABLE connections (id TEXT PRIMARY KEY, platform TEXT, external_id TEXT, open_id TEXT,
      access_token TEXT, refresh_token TEXT, scope TEXT, expires_at TEXT, user_id TEXT,
      workspace_id TEXT, connect_link_id TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE posts (id TEXT PRIMARY KEY, text TEXT, title TEXT, media_url TEXT,
      link_url TEXT, alt_text TEXT, destination_ids TEXT, caption_variants TEXT,
      expires_at TEXT, scheduled_at TEXT, status TEXT, user_id TEXT, workspace_id TEXT,
      created_at TEXT, updated_at TEXT);
    CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT, destination_id TEXT,
      status TEXT, scheduled_at TEXT, attempts INTEGER DEFAULT 0, next_attempt_at TEXT,
      published_at TEXT, provider_message_id TEXT, reported_manually INTEGER DEFAULT 0,
      error TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE api_keys (id TEXT PRIMARY KEY, name TEXT, key_hash TEXT, user_id TEXT,
      scopes TEXT, expires_at TEXT, last_used_at TEXT, revoked_at TEXT, created_at TEXT);
  `);
  const user = db.prepare(`INSERT INTO users (id,email,name,provider,trial_ends_at,is_admin,status,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?)`);
  user.run('u-super', 'super@example.test', 'Super', 'google', FUTURE, 1, 'active', '2026-01-01T00:00:00Z', NOW);
  user.run('u-a', 'a@example.test', 'A', 'email', FUTURE, 0, 'active', '2026-02-01T00:00:00Z', NOW);
  user.run('u-b', 'b@example.test', 'B', 'email', FUTURE, 0, 'active', '2026-03-01T00:00:00Z', NOW);
  db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(SESSION_A, 'u-a', FUTURE, NOW);
  db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)')
    .run('w-a', 'u-a', 'A', 'Biru', 'Asia/Jakarta', 1, NOW);
  db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)')
    .run('w-b', 'u-b', 'B', 'Biru', 'Asia/Jakarta', 1, NOW);
  const dest = db.prepare('INSERT INTO destinations VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  dest.run('dest-tg-a', 'telegram', 'TG A', '@tga', null, 'u-a', 'w-a', null, '{}', NOW, NOW);
  dest.run('dest-threads-b', 'threads', 'Threads B', 'th-b', 'b', 'u-b', 'w-b', 'conn-threads-b', '{}', NOW, NOW);
  dest.run('dest-ig-b', 'instagram', 'IG B', 'ig-b', 'b', 'u-b', 'w-b', 'conn-meta-b', '{}', NOW, NOW);
  dest.run('dest-fb-b', 'facebook', 'FB B', 'fb-b', null, 'u-b', 'w-b', 'conn-meta-b', '{}', NOW, NOW);
  const conn = db.prepare('INSERT INTO connections VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
  conn.run('conn-threads-b', 'threads', null, 'th-b', 'token-threads-b', null, '', FUTURE, 'u-b', 'w-b', null, NOW, NOW);
  conn.run('conn-meta-b', 'meta', null, '', 'token-meta-b', null, '', FUTURE, 'u-b', 'w-b', null, NOW, NOW);
  conn.run('conn-tiktok-b', 'tiktok', null, 'tt-b', 'token-tiktok-b', null, '', FUTURE, 'u-b', 'w-b', null, NOW, NOW);
  conn.run(DEMO_CONN, 'tiktok', null, 'tt-a', 'token-demo-a', null, '', FUTURE, 'u-a', 'w-a', null, NOW, NOW);
  db.prepare(`INSERT INTO posts (id,text,destination_ids,caption_variants,status,user_id,workspace_id,created_at,updated_at)
    VALUES ('post-a','halo','["dest-tg-a"]','{}','draft','u-a','w-a',?,?)`).run(NOW, NOW);
  const key = db.prepare('INSERT INTO api_keys (id,name,key_hash,user_id,scopes,created_at) VALUES (?,?,?,?,?,?)');
  key.run('k-a', 'a', await sha256('key-a'), 'u-a', 'read,write', NOW);
  key.run('k-a-admin', 'a-admin', await sha256('key-a-admin'), 'u-a', 'admin', NOW);
  key.run('k-super-admin', 'super-admin', await sha256('key-super-admin'), 'u-super', 'admin', NOW);
  const DB = {
    prepare(sql) {
      return {
        _binds: [],
        bind(...args) { this._binds = args; return this; },
        async run() {
          const info = db.prepare(sql).run(...this._binds.map((v) => v ?? null));
          return { success: true, meta: { changes: Number(info.changes) } };
        },
        async first() { return db.prepare(sql).get(...this._binds.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._binds.map((v) => v ?? null)) }; },
      };
    },
    async batch(statements) {
      db.exec('BEGIN');
      try {
        const out = [];
        for (const st of statements) out.push(await st.run());
        db.exec('COMMIT');
        return out;
      } catch (err) { db.exec('ROLLBACK'); throw err; }
    },
  };
  return {
    DB, _db: db,
    GOOGLE_CLIENT_ID: 'g-id', GOOGLE_CLIENT_SECRET: 'g-secret',
    META_APP_ID: 'meta-id', META_APP_SECRET: 'meta-secret',
    THREADS_APP_ID: 'th-id', THREADS_APP_SECRET: 'th-secret',
    TIKTOK_CLIENT_KEY: 'tt-key', TIKTOK_CLIENT_SECRET: 'tt-secret',
    TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString('base64'),
    // Token global/env: tidak boleh dipakai untuk user biasa.
    META_ACCESS_TOKEN: 'global-meta', META_PAGE_ACCESS_TOKEN: 'global-page',
    INSTAGRAM_ACCESS_TOKEN: 'global-ig', THREADS_ACCESS_TOKEN: 'global-threads',
    TIKTOK_ACCESS_TOKEN: 'global-tiktok',
  };
}

const call = (env, path, { method = 'GET', key, cookie, body, headers = {}, form } = {}) =>
  worker.fetch(new Request('https://bereskonten.pages.dev' + path, {
    method,
    headers: {
      ...(key ? { authorization: 'Bearer ' + key } : {}),
      ...(cookie ? { cookie } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  }), env, { waitUntil() {} });

// 1. Google connect CSRF + email_verified
test('Google callback tanpa cookie state ditolak sebelum tukar kode', async () => {
  const env = await makeEnv();
  fetchCalls.length = 0;
  const res = await call(env, '/auth/google/callback?code=x&state=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  assert.equal(res.status, 400);
  assert.equal(fetchCalls.length, 0);
});

test('Google email belum terverifikasi tidak dicocokkan ke akun lama', async () => {
  const env = await makeEnv();
  googleProfile = { sub: 'g-baru', email: 'a@example.test', email_verified: false, name: 'Penyerang' };
  const state = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const res = await call(env, `/auth/google/callback?code=x&state=${state}`,
    { cookie: `bk_oauth_state=${state}` });
  assert.equal(res.status, 400);
  assert.equal(env._db.prepare('SELECT google_sub FROM users WHERE id = ?').get('u-a').google_sub, null);
  assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 1);
  googleProfile = { sub: 'g-a', email: 'a@example.test', email_verified: true, name: 'A' };
  const ok = await call(env, `/auth/google/callback?code=x&state=${state}`,
    { cookie: `bk_oauth_state=${state}` });
  assert.equal(ok.status, 302);
  assert.equal(env._db.prepare('SELECT google_sub FROM users WHERE id = ?').get('u-a').google_sub, 'g-a');
});

// 2. Fallback global
test('sync Threads/Meta user tanpa koneksi sendiri error, token global/orang lain tidak dipakai', async () => {
  const env = await makeEnv();
  fetchCalls.length = 0;
  for (const path of ['/v1/accounts/sync-threads', '/v1/accounts/sync-meta']) {
    const res = await call(env, path, { method: 'POST', key: 'key-a', body: {} });
    assert.equal(res.status, 401, path);
  }
  assert.equal(fetchCalls.length, 0);
  const profile = await call(env, '/v1/threads/profile', { key: 'key-a' });
  assert.equal(profile.status, 401);
  const igB = await call(env, '/v1/instagram/profile?destination_id=dest-ig-b', { key: 'key-a' });
  assert.equal(igB.status, 403);
  const fbB = await call(env, '/v1/comments?destination_id=dest-fb-b', { key: 'key-a' });
  assert.equal(fbB.status, 403);
  assert.equal(fetchCalls.length, 0);
});

test('POST destinations: workspace/connection orang lain ditolak, manual tidak memakai token global', async () => {
  const env = await makeEnv();
  const ws = await call(env, '/v1/destinations', {
    method: 'POST', key: 'key-a',
    body: { platform: 'instagram', name: 'IG', chat_id: 'ig-b', workspace_id: 'w-b' },
  });
  assert.equal(ws.status, 403);
  const conn = await call(env, '/v1/destinations', {
    method: 'POST', key: 'key-a',
    body: { platform: 'instagram', name: 'IG', chat_id: 'ig-b', connection_id: 'conn-meta-b' },
  });
  assert.equal(conn.status, 403);
  const manual = await call(env, '/v1/destinations', {
    method: 'POST', key: 'key-a',
    body: { platform: 'instagram', name: 'IG manual', chat_id: 'ig-manual' },
  });
  assert.equal(manual.status, 201);
  const manualBody = await manual.json();
  fetchCalls.length = 0;
  const testRes = await call(env, `/v1/destinations/${manualBody.id}/test`,
    { method: 'POST', key: 'key-a', body: {} });
  assert.equal(testRes.status, 502);
  assert.match((await testRes.json()).error.message, /belum disambungkan/);
  assert.equal(fetchCalls.length, 0);
});

// 3. PATCH posts
test('PATCH post destination_ids orang lain ditolak', async () => {
  const env = await makeEnv();
  const res = await call(env, '/v1/posts/post-a', {
    method: 'PATCH', key: 'key-a', body: { destination_ids: ['dest-ig-b'] },
  });
  assert.equal(res.status, 400);
  const ok = await call(env, '/v1/posts/post-a', {
    method: 'PATCH', key: 'key-a', body: { destination_ids: ['dest-tg-a'] },
  });
  assert.equal(ok.status, 200);
});

// 4. Scope admin + voucher/errors
test('user biasa tidak bisa buat API key admin (API + dashboard), super admin bisa', async () => {
  const env = await makeEnv();
  const api = await call(env, '/v1/api-keys', {
    method: 'POST', key: 'key-a', body: { name: 'x', scopes: ['admin'] },
  });
  assert.equal(api.status, 403);
  const form = new URLSearchParams({ name: 'x', scopes: 'admin' });
  const dash = await call(env, '/dashboard/api-key', {
    method: 'POST', cookie: `bk_session=${SESSION_A}`, form,
    headers: { origin: 'https://bereskonten.pages.dev' },
  });
  assert.equal(dash.status, 403);
  const superApi = await call(env, '/v1/api-keys', {
    method: 'POST', key: 'key-super-admin', body: { name: 'x', scopes: ['admin'] },
  });
  assert.equal(superApi.status, 201);
});

test('voucher dan errors hanya super admin / key admin milik super admin', async () => {
  const env = await makeEnv();
  for (const path of ['/v1/billing/vouchers', '/v1/errors', '/v1/errors/summary']) {
    const res = await call(env, path, { key: 'key-a-admin' });
    assert.equal(res.status, 403, path);
    const ok = await call(env, path, { key: 'key-super-admin' });
    assert.equal(ok.status, 200, path);
  }
  const dashVoucher = await call(env, '/v1/billing/vouchers', {
    cookie: `bk_session=${SESSION_A}`,
  });
  assert.equal(dashVoucher.status, 403);
});

// 5. Demo terikat cookie
test('demo publish memakai koneksi cookie demo, bukan global/terbaru', async () => {
  const env = await makeEnv();
  fetchCalls.length = 0;
  const form = new URLSearchParams({
    caption: 'demo', media_url: 'https://example.test/foto.jpg', mode: 'DIRECT_POST', privacy_level: 'SELF_ONLY', music_usage_confirmed: '1',
  });
  const res = await call(env, '/demo/publish', {
    method: 'POST', cookie: `bk_session=${SESSION_A}; bk_tiktok_conn=${DEMO_CONN}`, form,
    headers: { origin: 'https://bereskonten.pages.dev' },
  });
  assert.equal(res.status, 200);
  const publish = fetchCalls.find((c) => c.url.includes('post/publish/content/init'));
  assert.ok(publish);
  assert.equal(publish.init.headers.authorization, 'Bearer token-demo-a');
});

// 6. OAuth state + tanpa sesi
test('OAuth TikTok/Meta/Threads: start tanpa sesi ke login, state cookie wajib di callback', async () => {
  const env = await makeEnv();
  for (const platform of ['tiktok', 'meta', 'threads']) {
    const start = await call(env, `/auth/${platform}/start`);
    assert.equal(start.status, 302, platform);
    assert.equal(start.headers.get('location'), '/login', platform);
    const logged = await call(env, `/auth/${platform}/start`,
      { cookie: `bk_session=${SESSION_A}` });
    assert.equal(logged.status, 302, platform);
    assert.match(logged.headers.get('set-cookie') || '', /bk_(tt|meta|th)_state=/, platform);
    assert.match(logged.headers.get('location') || '', /state=/, platform);
  }
  fetchCalls.length = 0;
  const before = env._db.prepare('SELECT COUNT(*) AS n FROM connections').get().n;
  for (const platform of ['tiktok', 'meta', 'threads']) {
    const noCookie = await call(env, `/auth/${platform}/callback?code=x&state=abc`);
    assert.equal(noCookie.status, 400, platform);
    const cookieName = { tiktok: 'bk_tt_state', meta: 'bk_meta_state', threads: 'bk_th_state' }[platform];
    const noSession = await call(env, `/auth/${platform}/callback?code=x&state=abc`,
      { cookie: `${cookieName}=abc` });
    assert.equal(noSession.status, 302, platform);
    assert.equal(noSession.headers.get('location'), '/login', platform);
  }
  assert.equal(fetchCalls.length, 0);
  assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM connections').get().n, before);
});

// 7. CSRF/rate-limit + host tepercaya
test('CSRF dashboard jalan sebelum handler; x-forwarded-host asing tidak dipercaya', async () => {
  const env = await makeEnv();
  const form = new URLSearchParams({ name: 'jahat' });
  const evil = await call(env, '/dashboard/api-key', {
    method: 'POST', cookie: `bk_session=${SESSION_A}`, form,
    headers: { origin: 'https://evil.example' },
  });
  assert.equal(evil.status, 403);
  assert.equal(env._db.prepare("SELECT COUNT(*) AS n FROM api_keys WHERE name = 'jahat'").get().n, 0);

  const req = new Request('https://bereskonten-api.devnoca.workers.dev/auth/google/start',
    { headers: { 'x-forwarded-host': 'evil.example' } });
  assert.equal(trustedHost(req, new URL(req.url)), 'bereskonten-api.devnoca.workers.dev');
  const proxied = new Request('https://bereskonten-api.devnoca.workers.dev/auth/google/start',
    { headers: { 'x-forwarded-host': 'bereskonten.pages.dev' } });
  assert.equal(trustedOrigin(proxied, new URL(proxied.url)), 'https://bereskonten.pages.dev');
  const preflight = corsPreflight(new Request('https://bereskonten.pages.dev/v1/me', {
    method: 'OPTIONS',
    headers: { origin: 'https://evil.example', 'x-forwarded-host': 'evil.example' },
  }), {});
  assert.equal(preflight.status, 403);
  const googleStart = await worker.fetch(new Request(
    'https://bereskonten-api.devnoca.workers.dev/auth/google/start',
    { headers: { 'x-forwarded-host': 'evil.example' } }), env, { waitUntil() {} });
  assert.match(decodeURIComponent(googleStart.headers.get('location') || ''),
    /redirect_uri=https:\/\/bereskonten-api\.devnoca\.workers\.dev\/auth\/google\/callback/);
});

test('rate-limit login jalan sebelum handler auth', async () => {
  const env = await makeEnv();
  let last;
  for (let i = 0; i < 21; i++) {
    last = await call(env, '/login', {
      method: 'POST',
      form: new URLSearchParams({ email: 'tidakada@example.test', password: 'x' }),
      headers: { 'cf-connecting-ip': '203.0.113.9' },
    });
  }
  assert.equal(last.status, 429);
});

// 8. Media workspace
test('media from-url dan upload menolak workspace orang lain', async () => {
  const env = await makeEnv();
  const fromUrl = await call(env, '/v1/media/from-url', {
    method: 'POST', key: 'key-a',
    body: { url: 'https://cdn.example.test/foto.jpg', workspace_id: 'w-b' },
  });
  assert.equal(fromUrl.status, 403);
  const ok = await call(env, '/v1/media/from-url', {
    method: 'POST', key: 'key-a',
    body: { url: 'https://cdn.example.test/foto.jpg', workspace_id: 'w-a' },
  });
  assert.equal(ok.status, 201);
  const png = Uint8Array.from(atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII='),
  (c) => c.charCodeAt(0));
  const form = new FormData();
  form.set('workspace_id', 'w-b');
  form.set('file', new File([png], 'a.png', { type: 'image/png' }));
  const upload = await call(env, '/v1/media', { method: 'POST', key: 'key-a', form });
  assert.equal(upload.status, 403);
});

// 9. Idempotency
test('idempotency: validasi gagal melepas klaim, key sama bisa dipakai ulang', async () => {
  const env = await makeEnv();
  const headers = { 'idempotency-key': 'uji-1' };
  const bad = { text: 'halo', destination_ids: ['dest-ig-b'] };
  const first = await call(env, '/v1/posts', { method: 'POST', key: 'key-a', body: bad, headers });
  assert.equal(first.status, 400);
  const second = await call(env, '/v1/posts', { method: 'POST', key: 'key-a', body: bad, headers });
  assert.equal(second.status, 400);
  const fixed = await call(env, '/v1/posts', {
    method: 'POST', key: 'key-a', headers,
    body: { text: 'halo', destination_ids: ['dest-tg-a'] },
  });
  assert.equal(fixed.status, 201);
});
