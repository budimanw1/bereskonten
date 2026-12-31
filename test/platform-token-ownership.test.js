// Regresi backend platform existing (LinkedIn + Pinterest):
// 1. Token LinkedIn disimpan terenkripsi oleh callback OAuth di index.js,
//    jadi modulnya wajib mendekripsi sebelum dipakai dan mengenkripsi
//    ulang hasil refresh (sebelumnya token enc:v1:... dikirim apa adanya
//    ke API LinkedIn dan hasil refresh tersimpan plaintext).
// 2. Lookup token tanpa connection_id tidak boleh fallback ke koneksi
//    terakhir global (token user lain); harus milik pemilik destination /
//    pemanggil, sejalan pola Pinterest/YouTube yang sudah ada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { encryptTokenValue, decryptToken } from '../packages/shared/src/security.js';
import {
  linkedinToken, linkedinPost, linkedinPosts, syncLinkedinDestinations,
} from '../apps/api/src/linkedin.js';
import { pinterestPost, pinterestPins } from '../apps/api/src/pinterest.js';

// Shim D1 minimal di atas SQLite bawaan Node (sejalan backend-hardening.test).
function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE connections (
    id TEXT PRIMARY KEY, platform TEXT, open_id TEXT, access_token TEXT,
    refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT,
    updated_at TEXT, user_id TEXT, workspace_id TEXT)`);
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
  };
  return {
    DB,
    _db: db,
    TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    LINKEDIN_CLIENT_ID: 'li-client',
    LINKEDIN_CLIENT_SECRET: 'li-secret',
    PINTEREST_CLIENT_ID: 'pin-client',
    PINTEREST_CLIENT_SECRET: 'pin-secret',
    ...extra,
  };
}

async function addConnection(env, {
  id, platform, userId, accessToken, refreshToken = '', expiresAt, createdAt,
}) {
  env._db.prepare(`INSERT INTO connections
    (id, platform, open_id, access_token, refresh_token, scope, expires_at, created_at, updated_at, user_id)
    VALUES (?, ?, '', ?, ?, '', ?, ?, ?, ?)`)
    .run(id, platform,
      accessToken ? await encryptTokenValue(env, accessToken) : '',
      refreshToken ? await encryptTokenValue(env, refreshToken) : '',
      String(expiresAt), createdAt, createdAt, userId);
}

const future = () => Date.now() + 3600_000;
const past = () => Date.now() - 3600_000;

// Mock fetch global (modul platform memakai fetch global, bukan fetchImpl).
function mockFetch(handler) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const call = { url: String(url), init };
    calls.push(call);
    const out = await handler(call);
    return {
      ok: out.status >= 200 && out.status < 300,
      status: out.status,
      headers: { get: (name) => (out.headers || {})[String(name).toLowerCase()] ?? null },
      json: async () => out.body ?? {},
    };
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

test('linkedinToken mendekripsi token tersimpan terenkripsi', async () => {
  const env = makeEnv();
  await addConnection(env, {
    id: 'li-a', platform: 'linkedin', userId: 'user-a',
    accessToken: 'li-token-a', expiresAt: future(), createdAt: '2026-12-01T00:00:00Z',
  });
  const stored = env._db.prepare('SELECT access_token FROM connections WHERE id = ?').get('li-a');
  assert.match(stored.access_token, /^enc:v1:/);
  assert.equal(await linkedinToken(env, 'li-a', 'user-a'), 'li-token-a');
});

test('linkedinToken refresh: kirim refresh plaintext, simpan hasil terenkripsi', async () => {
  const env = makeEnv();
  await addConnection(env, {
    id: 'li-a', platform: 'linkedin', userId: 'user-a',
    accessToken: 'li-old', refreshToken: 'li-refresh-a',
    expiresAt: past(), createdAt: '2026-12-01T00:00:00Z',
  });
  const mock = mockFetch(async () => ({
    status: 200,
    body: { access_token: 'li-new', refresh_token: 'li-refresh-new', expires_in: 3600 },
  }));
  try {
    assert.equal(await linkedinToken(env, 'li-a', 'user-a'), 'li-new');
  } finally { mock.restore(); }
  const sent = new URLSearchParams(mock.calls[0].init.body);
  assert.equal(sent.get('refresh_token'), 'li-refresh-a');
  const row = env._db.prepare('SELECT access_token, refresh_token FROM connections WHERE id = ?').get('li-a');
  assert.match(row.access_token, /^enc:v1:/);
  assert.match(row.refresh_token, /^enc:v1:/);
  assert.equal(await decryptToken(env, row.access_token), 'li-new');
  assert.equal(await decryptToken(env, row.refresh_token), 'li-refresh-new');
});

test('linkedinToken tanpa connection_id memakai koneksi pemilik, bukan terakhir global', async () => {
  const env = makeEnv();
  await addConnection(env, {
    id: 'li-a', platform: 'linkedin', userId: 'user-a',
    accessToken: 'li-token-a', expiresAt: future(), createdAt: '2026-12-01T00:00:00Z',
  });
  await addConnection(env, {
    id: 'li-b', platform: 'linkedin', userId: 'user-b',
    accessToken: 'li-token-b', expiresAt: future(), createdAt: '2026-12-02T00:00:00Z',
  });
  assert.equal(await linkedinToken(env, null, 'user-a'), 'li-token-a');
  await assert.rejects(
    () => linkedinToken(env, 'li-b', 'user-a'),
    (e) => e.code === 'needs_reauth' && e.status === 403);
});

test('syncLinkedinDestinations dengan ownerUserId tidak menyinkron profil user lain', async () => {
  const env = makeEnv();
  await addConnection(env, {
    id: 'li-a', platform: 'linkedin', userId: 'user-a',
    accessToken: 'li-token-a', expiresAt: future(), createdAt: '2026-12-01T00:00:00Z',
  });
  await addConnection(env, {
    id: 'li-b', platform: 'linkedin', userId: 'user-b',
    accessToken: 'li-token-b', expiresAt: future(), createdAt: '2026-12-02T00:00:00Z',
  });
  const mock = mockFetch(async () => ({
    status: 200, body: { sub: 'person-a', name: 'User A', email: 'a@example.test' },
  }));
  const upserted = [];
  try {
    const out = await syncLinkedinDestinations(env,
      async (e, item, opts) => { upserted.push({ item, opts }); return { id: 'dest-a', ...item }; },
      { ownerUserId: 'user-a' });
    assert.equal(out.profile.sub, 'person-a');
  } finally { mock.restore(); }
  assert.equal(mock.calls[0].init.headers.authorization, 'Bearer li-token-a');
  assert.equal(upserted[0].item.chat_id, 'urn:li:person:person-a');
  assert.equal(upserted[0].opts.ownerUserId, 'user-a');
});

test('linkedinPost tanpa connection_id memakai token pemilik destination', async () => {
  const env = makeEnv();
  await addConnection(env, {
    id: 'li-a', platform: 'linkedin', userId: 'user-a',
    accessToken: 'li-token-a', expiresAt: future(), createdAt: '2026-12-01T00:00:00Z',
  });
  await addConnection(env, {
    id: 'li-b', platform: 'linkedin', userId: 'user-b',
    accessToken: 'li-token-b', expiresAt: future(), createdAt: '2026-12-02T00:00:00Z',
  });
  const mock = mockFetch(async () => ({
    status: 201, body: {}, headers: { 'x-restli-id': 'urn:li:share:1' },
  }));
  try {
    const out = await linkedinPost(env,
      { platform: 'linkedin', chat_id: 'urn:li:person:person-a', connection_id: null, user_id: 'user-a' },
      {}, 'halo');
    assert.equal(out.provider_message_id, 'urn:li:share:1');
  } finally { mock.restore(); }
  assert.equal(mock.calls[0].init.headers.authorization, 'Bearer li-token-a');
});

test('linkedinPosts menolak destination milik user lain sebelum memanggil API', async () => {
  const env = makeEnv();
  const mock = mockFetch(async () => ({ status: 200, body: { elements: [] } }));
  try {
    await assert.rejects(
      () => linkedinPosts(env,
        { platform: 'linkedin', chat_id: 'urn:li:person:person-b', connection_id: 'li-b', user_id: 'user-b' },
        25, 'user-a'),
      (e) => e.code === 'forbidden' && e.status === 403);
  } finally { mock.restore(); }
  assert.equal(mock.calls.length, 0);
});

test('pinterestPost tanpa connection_id memakai token pemilik destination', async () => {
  const env = makeEnv();
  await addConnection(env, {
    id: 'pin-a', platform: 'pinterest', userId: 'user-a',
    accessToken: 'pin-token-a', expiresAt: future(), createdAt: '2026-12-01T00:00:00Z',
  });
  await addConnection(env, {
    id: 'pin-b', platform: 'pinterest', userId: 'user-b',
    accessToken: 'pin-token-b', expiresAt: future(), createdAt: '2026-12-02T00:00:00Z',
  });
  const mock = mockFetch(async () => ({ status: 201, body: { id: 'pin-1' } }));
  try {
    const out = await pinterestPost(env,
      { platform: 'pinterest', chat_id: 'board-a', connection_id: null, user_id: 'user-a' },
      { media_url: 'https://example.test/foto.jpg' }, 'judul pin');
    assert.equal(out.provider_message_id, 'pin-1');
  } finally { mock.restore(); }
  assert.equal(mock.calls[0].init.headers.authorization, 'Bearer pin-token-a');
});

test('pinterestPins menolak destination milik user lain sebelum memanggil API', async () => {
  const env = makeEnv();
  const mock = mockFetch(async () => ({ status: 200, body: { items: [] } }));
  try {
    await assert.rejects(
      () => pinterestPins(env,
        { platform: 'pinterest', chat_id: 'board-b', connection_id: 'pin-b', user_id: 'user-b' },
        25, 'user-a'),
      (e) => e.code === 'forbidden' && e.status === 403);
  } finally { mock.restore(); }
  assert.equal(mock.calls.length, 0);
});

test('token LinkedIn plaintext legacy tetap terbaca', async () => {
  const env = makeEnv({ TOKEN_ENCRYPTION_KEY: undefined });
  env._db.prepare(`INSERT INTO connections
    (id, platform, access_token, refresh_token, expires_at, created_at, user_id)
    VALUES ('li-legacy', 'linkedin', 'plain-token', '', ?, '2026-12-01T00:00:00Z', 'user-a')`)
    .run(String(future()));
  assert.equal(await linkedinToken(env, 'li-legacy', 'user-a'), 'plain-token');
});
