import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { accountMovePreview, moveAccount, activateAccount, listAccounts } from '../apps/api/src/accounts.js';
import { reconcileTikTokDeliveries } from '../apps/api/src/index.js';
import { normalizeTargetOptions } from '../apps/api/src/post-content.js';
import { API_OPERATIONS } from '../apps/api/src/openapi.js';

function makeEnv() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, plan TEXT, plan_expires_at TEXT,
      trial_ends_at TEXT, is_admin INTEGER DEFAULT 0, status TEXT DEFAULT 'active', created_at TEXT);
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, colour TEXT,
      timezone TEXT, is_default INTEGER, external_id TEXT, created_at TEXT);
    CREATE TABLE workspace_members (id TEXT PRIMARY KEY, workspace_id TEXT, user_id TEXT, email TEXT, role TEXT, created_at TEXT);
    CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, name TEXT, chat_id TEXT, username TEXT,
      metadata TEXT, user_id TEXT, workspace_id TEXT, connection_id TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE connections (id TEXT PRIMARY KEY, platform TEXT, open_id TEXT, external_id TEXT,
      access_token TEXT, refresh_token TEXT, scope TEXT, expires_at TEXT, user_id TEXT,
      workspace_id TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE posts (id TEXT PRIMARY KEY, status TEXT, updated_at TEXT);
    CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT, destination_id TEXT, status TEXT,
      provider_message_id TEXT, published_at TEXT, error TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE engagement_comments (id TEXT PRIMARY KEY, user_id TEXT, workspace_id TEXT, destination_id TEXT);
    CREATE TABLE engagement_conversations (id TEXT PRIMARY KEY, user_id TEXT, workspace_id TEXT, destination_id TEXT);
    CREATE TABLE automations (id TEXT PRIMARY KEY, user_id TEXT, workspace_id TEXT, destination_id TEXT);
  `);
  const DB = {
    prepare(sql) {
      return { _b: [], bind(...a) { this._b = a; return this; },
        async run() { const i = db.prepare(sql).run(...this._b.map((v) => v ?? null)); return { meta: { changes: Number(i.changes) } }; },
        async first() { return db.prepare(sql).get(...this._b.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._b.map((v) => v ?? null)) }; } };
    },
    async batch(sts) { const out = []; db.exec('BEGIN'); try { for (const s of sts) out.push(await s.run()); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } return out; },
  };
  return { DB, _db: db };
}

test('compose TikTok menampilkan creator-info dan pilihan resmi tanpa default', async () => {
  const [view, client] = await Promise.all([
    readFile(new URL('../apps/web/src/dashboard-compose.js', import.meta.url), 'utf8'),
    readFile(new URL('../apps/web/src/dashboard-compose-client.js', import.meta.url), 'utf8'),
  ]);
  assert.match(view, /Pengaturan TikTok/);
  assert.match(client, /dashboard\/tiktok\/creator-info/);
  assert.match(client, /Pilih privasi/);
  assert.match(client, /Music Usage Confirmation/);
  assert.match(client, /Izinkan Duet/);
  assert.match(client, /Konten berbayar/);
  assert.match(client, /Label konten buatan AI/);
  assert.match(client, /Kirim ke draf\/inbox TikTok/);
  assert.match(client, /target_options:tikTokOptions\(\)/);
  const opt = normalizeTargetOptions({ tt: { privacy_level: 'SELF_ONLY', music_usage_confirmed: true, photo_cover_index: 2 } });
  assert.equal(opt.tt.photo_cover_index, 2);
  assert.throws(() => normalizeTargetOptions({ tt: { music_usage_confirmed: 'yes' } }));
});

test('move-preview, move, dan activate akun antar-profile aman', async () => {
  const env = makeEnv();
  const now = '2027-01-02T00:00:00.000Z';
  env._db.prepare("INSERT INTO users VALUES ('u1','a@b.c','free',NULL,NULL,0,'active',?)").run(now);
  env._db.prepare("INSERT INTO workspaces VALUES ('w1','u1','Main','Default','Asia/Jakarta',1,NULL,?)").run(now);
  env._db.prepare("INSERT INTO workspaces VALUES ('w2','u1','Klien','Biru','Asia/Jakarta',0,'klien',?)").run(now);
  for (const [id, created] of [['a1','2027-01-01'],['a2','2027-01-02'],['a3','2027-01-03']]) {
    env._db.prepare('INSERT INTO destinations (id,platform,name,user_id,workspace_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
      .run(id, 'tiktok', id, 'u1', 'w1', created, created);
  }
  env._db.prepare("INSERT INTO engagement_comments VALUES ('c1','u1','w1','a1')").run();
  const preview = await accountMovePreview(env, 'u1', 'a1', 'klien');
  assert.equal(preview.comments, 1);
  assert.equal(preview.can_move, true);
  const moved = await moveAccount(env, 'u1', 'a1', 'klien');
  assert.equal(moved.moved, true);
  assert.equal(env._db.prepare("SELECT workspace_id FROM destinations WHERE id='a1'").get().workspace_id, 'w2');
  assert.equal(env._db.prepare("SELECT workspace_id FROM engagement_comments WHERE id='c1'").get().workspace_id, 'w2');

  let listed = await listAccounts(env, 'u1', { limit: 10 });
  assert.equal(listed.summary.suspended_accounts, 1);
  assert.equal(listed.data.find((a) => a.id === 'a3').plan_suspended, true);
  const activated = await activateAccount(env, 'u1', 'a3', 'a2');
  assert.equal(activated.activated, true);
  listed = await listAccounts(env, 'u1', { limit: 10 });
  assert.equal(listed.data.find((a) => a.id === 'a3').plan_suspended, false);
  assert.equal(listed.data.find((a) => a.id === 'a2').plan_suspended, true);
  await assert.rejects(() => moveAccount(env, 'u2', 'a1', 'w1'), (e) => e.status === 403);
});

test('rekonsiliasi publish TikTok menyelesaikan dan menggagalkan tanpa retry', async () => {
  const env = makeEnv();
  const now = new Date().toISOString();
  env._db.prepare("INSERT INTO users VALUES ('u1','a@b.c','pro',NULL,NULL,0,'active',?)").run(now);
  env._db.prepare("INSERT INTO connections (id,platform,access_token,user_id,created_at,updated_at) VALUES ('conn','tiktok','token','u1',?,?)").run(now, now);
  env._db.prepare("INSERT INTO destinations (id,platform,name,user_id,connection_id,created_at,updated_at) VALUES ('tt','tiktok','tt','u1','conn',?,?)").run(now, now);
  env._db.prepare("INSERT INTO posts VALUES ('p1','scheduled',?),('p2','scheduled',?)").run(now, now);
  env._db.prepare("INSERT INTO deliveries VALUES ('d1','p1','tt','publishing','pub1',NULL,NULL,?,?),('d2','p2','tt','publishing','pub2',NULL,NULL,?,?)")
    .run(now, now, now, now);
  const original = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    return Response.json({ data: body.publish_id === 'pub1'
      ? { status: 'PUBLISH_COMPLETE', publicaly_available_post_id: ['video1'] }
      : { status: 'FAILED', fail_reason: 'pull_failed' }, error: { code: 'ok' } });
  };
  try {
    assert.equal(await reconcileTikTokDeliveries(env), 2);
  } finally { globalThis.fetch = original; }
  const d1 = env._db.prepare("SELECT * FROM deliveries WHERE id='d1'").get();
  const d2 = env._db.prepare("SELECT * FROM deliveries WHERE id='d2'").get();
  assert.equal(d1.status, 'published');
  assert.equal(d1.provider_post_id, 'video1');
  assert.equal(d2.status, 'failed');
  assert.equal(env._db.prepare("SELECT status FROM posts WHERE id='p1'").get().status, 'published');
});

test('OpenAPI move dan activate terdaftar', () => {
  const paths = new Set(API_OPERATIONS.map((op) => `${op.method} ${op.path}`));
  assert.ok(paths.has('get /v1/accounts/{id}/move-preview'));
  assert.ok(paths.has('post /v1/accounts/{id}/move'));
  assert.ok(paths.has('post /v1/accounts/{id}/activate'));
});
