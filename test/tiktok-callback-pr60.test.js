// Regresi callback TikTok: kegagalan token exchange/simpan terklasifikasi,
// reconnect memperbarui koneksi lama, dan tidak ada akun setengah tersimpan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createSession } from '../apps/api/src/google-auth.js';

const worker = (await import('../apps/api/src/index.js')).default;
const NOW = new Date().toISOString();

function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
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
      const out = []; db.exec('BEGIN');
      try {
        for (const s of statements) out.push(await s.run());
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      return out;
    },
  };
  return {
    DB, _db: db,
    TIKTOK_SANDBOX_CLIENT_KEY: 'client-key-uji',
    TIKTOK_SANDBOX_CLIENT_SECRET: 'client-secret-uji',
    TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    ...extra,
  };
}

async function seedOwner(env) {
  env._db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, name TEXT, picture TEXT,
      provider TEXT, password_hash TEXT, email_verified_at TEXT, plan TEXT,
      plan_expires_at TEXT, trial_ends_at TEXT, is_admin INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active', account_type TEXT, onboarded_at TEXT,
      mode TEXT, timezone TEXT, preferences_json TEXT, google_sub TEXT,
      google_email TEXT, google_connected_at TEXT, disabled_at TEXT,
      reset_token_hash TEXT, reset_token_expires_at TEXT, reset_token_issued_at TEXT,
      created_at TEXT, updated_at TEXT);
    CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT, expires_at TEXT, created_at TEXT);
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, colour TEXT,
      timezone TEXT, is_default INTEGER, created_at TEXT);`);
  env._db.prepare('INSERT INTO users (id,email,name,provider,status,is_admin,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
    .run('u-owner', 'owner@example.test', 'Owner', 'google', 'active', 1, NOW, NOW);
  env._db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)')
    .run('w-owner', 'u-owner', 'Main', 'Biru', 'Asia/Jakarta', 1, NOW);
  return createSession(env, 'u-owner');
}

async function callback(env, session, fetchImpl) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try {
    return await worker.fetch(new Request(
      'https://bereskonten.pages.dev/auth/tiktok/callback?state=state-uji&code=code-uji',
      { headers: { cookie: `bk_session=${session}; bk_tt_state=state-uji` } }), env, {});
  } finally { globalThis.fetch = originalFetch; }
}

const okFetch = (access = 'access-uji') => async (url) => String(url).includes('/oauth/token/')
  ? Response.json({ access_token: access, refresh_token: 'refresh-uji', open_id: 'open-uji',
      scope: 'user.info.basic,video.publish', expires_in: 86400 })
  : Response.json({ data: { user: { open_id: 'open-uji', username: 'caremoms', display_name: 'Care' } } });

function count(env, table) {
  try { return env._db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n; }
  catch { return 0; }
}

test('callback TikTok sukses dan reconnect memperbarui koneksi yang sama', async () => {
  const env = makeEnv();
  const session = await seedOwner(env);
  const first = await callback(env, session, okFetch('access-pertama'));
  assert.equal(first.status, 302);
  const second = await callback(env, session, okFetch('access-kedua'));
  assert.equal(second.status, 302);
  assert.equal(count(env, 'connections'), 1);
  assert.equal(count(env, 'destinations'), 1);
  const conn = env._db.prepare('SELECT external_id, access_token FROM connections').get();
  assert.equal(conn.external_id, 'open-uji');
  assert.match(conn.access_token, /^enc:v1:/);
  assert.doesNotMatch(conn.access_token, /access-kedua/);
  const dest = env._db.prepare('SELECT platform, username, chat_id FROM destinations').get();
  assert.deepEqual({ ...dest }, { platform: 'tiktok', username: 'caremoms', chat_id: 'open-uji' });
});

test('token exchange tidak terjangkau memberi pesan spesifik dan tidak menyimpan akun', async () => {
  const env = makeEnv();
  const session = await seedOwner(env);
  const res = await callback(env, session, async () => { throw new TypeError('fetch failed'); });
  const html = await res.text();
  assert.equal(res.status, 502);
  assert.match(html, /tidak bisa dihubungi server BeresKonten/);
  assert.match(html, /akun belum tersimpan/);
  assert.doesNotMatch(html, /state-uji|code-uji/);
  assert.equal(count(env, 'connections'), 0);
  assert.equal(count(env, 'destinations'), 0);
});

test('enkripsi token tidak siap memberi pesan spesifik dan tidak menyimpan akun', async () => {
  const env = makeEnv({ TOKEN_ENCRYPTION_KEY: 'bukan-kunci-32-byte' });
  const session = await seedOwner(env);
  const res = await callback(env, session, okFetch());
  const html = await res.text();
  assert.equal(res.status, 502);
  assert.match(html, /penyimpanan aman token/);
  assert.match(html, /akun belum tersimpan/);
  assert.equal(count(env, 'connections'), 0);
  assert.equal(count(env, 'destinations'), 0);
});

test('constraint database saat simpan memberi pesan spesifik tanpa destination setengah jadi', async () => {
  const env = makeEnv();
  const session = await seedOwner(env);
  env._db.exec(`CREATE TABLE connections (
    id TEXT PRIMARY KEY, platform TEXT NOT NULL, external_id TEXT UNIQUE,
    access_token TEXT NOT NULL, refresh_token TEXT, scope TEXT, expires_at TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, user_id TEXT,
    workspace_id TEXT, connect_link_id TEXT, open_id TEXT);`);
  env._db.prepare(`INSERT INTO connections
    (id,platform,external_id,access_token,created_at,updated_at,user_id)
    VALUES ('conn-lain','tiktok','open-uji','enc:v1:lama',?,?,'u-lain')`).run(NOW, NOW);
  const res = await callback(env, session, okFetch());
  const html = await res.text();
  assert.equal(res.status, 502);
  assert.match(html, /koneksi akun gagal disimpan di database/);
  assert.match(html, /tidak dibiarkan setengah jadi/);
  assert.equal(count(env, 'connections'), 1);
  assert.equal(count(env, 'destinations'), 0);
});

test('start TikTok gagal lebih awal bila enkripsi token tidak siap', async () => {
  const env = makeEnv({ TOKEN_ENCRYPTION_KEY: 'salah-format' });
  const session = await seedOwner(env);
  const res = await worker.fetch(new Request('https://bereskonten.pages.dev/auth/tiktok/start',
    { headers: { cookie: `bk_session=${session}` } }), env, {});
  const html = await res.text();
  assert.equal(res.status, 503);
  assert.match(html, /penyimpanan aman token/);
  assert.equal(res.headers.get('location'), null);
});

test('kunci enkripsi format hex 64 karakter diterima', async () => {
  const env = makeEnv({ TOKEN_ENCRYPTION_KEY: '0123456789abcdef'.repeat(4) });
  const session = await seedOwner(env);
  const res = await callback(env, session, okFetch());
  assert.equal(res.status, 302);
  assert.equal(count(env, 'connections'), 1);
  assert.equal(count(env, 'destinations'), 1);
});

test('tabel connections warisan minimal ditambal sebelum simpan', async () => {
  const env = makeEnv();
  const session = await seedOwner(env);
  env._db.exec('CREATE TABLE connections (id TEXT PRIMARY KEY, access_token TEXT)');
  const res = await callback(env, session, okFetch());
  assert.equal(res.status, 302);
  assert.equal(count(env, 'connections'), 1);
  assert.equal(count(env, 'destinations'), 1);
});

test('penolakan token exchange tetap menjelaskan batas sandbox', async () => {
  const env = makeEnv();
  const session = await seedOwner(env);
  const res = await callback(env, session,
    async () => Response.json({ error: 'invalid_grant' }, { status: 400 }));
  const html = await res.text();
  assert.match(html, /TikTok menolak penukaran otorisasi/);
  assert.match(html, /hanya akun target yang terdaftar di sandbox/);
  assert.equal(count(env, 'connections'), 0);
  assert.equal(count(env, 'destinations'), 0);
});
