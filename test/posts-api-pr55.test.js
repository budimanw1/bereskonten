// Regresi tahap post penyetaraan API Tebar (PR #56).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  normalizePostInput, mapPostStatusFilter, scheduledPostCounts,
  cancelScheduledForAccount, REMOVABLE_POST_STATUSES,
} from '../apps/api/src/posts-api.js';
import { buildOpenApi, API_OPERATIONS } from '../apps/api/src/openapi.js';
import { permissionForRoute, RESOURCE_TABLES } from '../apps/api/src/route-permissions.js';

const worker = (await import('../apps/api/src/index.js')).default;
const NOW = new Date().toISOString();
const FUTURE = new Date(Date.now() + 86400_000).toISOString();
const sha256 = async (t) => [...new Uint8Array(
  await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');

function makeEnv() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, name TEXT, provider TEXT,
      password_hash TEXT, email_verified_at TEXT, plan TEXT, plan_expires_at TEXT,
      trial_ends_at TEXT, is_admin INTEGER DEFAULT 0, status TEXT DEFAULT 'active',
      account_type TEXT, onboarded_at TEXT, mode TEXT, timezone TEXT,
      preferences_json TEXT, google_sub TEXT, google_email TEXT,
      google_connected_at TEXT, disabled_at TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, colour TEXT,
      timezone TEXT, is_default INTEGER, created_at TEXT);
    CREATE TABLE workspace_members (id TEXT PRIMARY KEY, workspace_id TEXT, user_id TEXT,
      email TEXT, role TEXT, created_at TEXT);
    CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, name TEXT, chat_id TEXT,
      username TEXT, user_id TEXT, workspace_id TEXT, connection_id TEXT, metadata TEXT,
      created_at TEXT, updated_at TEXT);
    CREATE TABLE posts (id TEXT PRIMARY KEY, text TEXT, title TEXT, media_url TEXT,
      link_url TEXT, alt_text TEXT, destination_ids TEXT, caption_variants TEXT,
      expires_at TEXT, scheduled_at TEXT, status TEXT, user_id TEXT, workspace_id TEXT,
      created_at TEXT, updated_at TEXT);
    CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT, destination_id TEXT,
      status TEXT, scheduled_at TEXT, attempts INTEGER DEFAULT 0, error TEXT,
      next_attempt_at TEXT, provider_message_id TEXT, published_at TEXT,
      claim_token TEXT, claim_expires_at TEXT, reported_manually INTEGER DEFAULT 0,
      created_at TEXT, updated_at TEXT);
    CREATE TABLE api_keys (id TEXT PRIMARY KEY, name TEXT, key_hash TEXT, user_id TEXT,
      scopes TEXT, expires_at TEXT, last_used_at TEXT, revoked_at TEXT, created_at TEXT);
  `);
  const DB = {
    prepare(sql) {
      return {
        _b: [], bind(...a) { this._b = a; return this; },
        async run() {
          const i = db.prepare(sql).run(...this._b.map((v) => v ?? null));
          return { success: true, meta: { changes: Number(i.changes) } };
        },
        async first() { return db.prepare(sql).get(...this._b.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._b.map((v) => v ?? null)) }; },
      };
    },
    async batch(sts) {
      const out = []; db.exec('BEGIN');
      try { for (const s of sts) out.push(await s.run()); db.exec('COMMIT'); }
      catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
      return out;
    },
  };
  return { DB, _db: db };
}

async function seed(env) {
  env._db.prepare("INSERT INTO users (id,email,plan,status,created_at,updated_at) VALUES ('u1','a@b.c','pro','active',?,?)").run(NOW, NOW);
  env._db.prepare("INSERT INTO users (id,email,plan,status,created_at,updated_at) VALUES ('u2','x@y.z','pro','active',?,?)").run(NOW, NOW);
  env._db.prepare('INSERT INTO api_keys (id,name,key_hash,user_id,scopes,created_at) VALUES (?,?,?,?,?,?)')
    .run('k1', 'tes', await sha256('bk_test_key'), 'u1', 'read,write', NOW);
  for (const [id, user] of [['d1', 'u1'], ['d2', 'u1'], ['d9', 'u2']]) {
    env._db.prepare('INSERT INTO destinations (id,platform,name,chat_id,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
      .run(id, 'telegram', id, '@' + id, user, NOW, NOW);
  }
}
const call = (env, method, path, body, headers = {}) => worker.fetch(new Request('https://x.test' + path, {
  method,
  headers: { authorization: 'Bearer bk_test_key', 'content-type': 'application/json', ...headers },
  body: body === undefined ? undefined : JSON.stringify(body),
}), env);

function insertPost(env, { id, status = 'scheduled', dests = ['d1'], user = 'u1', scheduled = FUTURE, created = NOW }) {
  env._db.prepare(`INSERT INTO posts (id,text,destination_ids,caption_variants,scheduled_at,status,user_id,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(id, 'halo ' + id, JSON.stringify(dests), '{}', scheduled, status, user, created, created);
}
function insertDelivery(env, { id, post, dest = 'd1', status = 'scheduled' }) {
  env._db.prepare(`INSERT INTO deliveries (id,post_id,destination_id,status,scheduled_at,attempts,claim_token,created_at,updated_at)
    VALUES (?,?,?,?,?,0,'rahasia-klaim',?,?)`).run(id, post, dest, status, FUTURE, NOW, NOW);
}

test('normalize: targets/content/media dipetakan, options asing dan idea_id ditolak jujur', () => {
  const out = normalizePostInput({
    content: 'halo', media_urls: ['https://cdn.example.com/a.jpg'],
    targets: [{ account_id: 'd1', content: 'varian' }, { account_id: 'd2' }],
  });
  assert.equal(out.text, 'halo');
  assert.deepEqual(out.destination_ids, ['d1', 'd2']);
  assert.equal(out.caption_variants.d1, 'varian');
  assert.throws(() => normalizePostInput({ targets: [{ account_id: 'd1', options: { first_comment: 'x' } }] }),
    (e) => e.code === 'unsupported_post_content');
  assert.throws(() => normalizePostInput({ idea_id: 'i1', targets: [{ account_id: 'd1' }] }),
    (e) => e.code === 'idea_id_not_supported');
  assert.equal(mapPostStatusFilter('canceled'), 'cancelled');
  assert.equal(mapPostStatusFilter('partial'), 'partially_published');
  assert.throws(() => mapPostStatusFilter('ngawur'), (e) => e.code === 'invalid_status');
});

test('counts bentuk Tebar dan cancel-scheduled per akun', async () => {
  const env = makeEnv(); await seed(env);
  insertPost(env, { id: 'p1', dests: ['d1', 'd2'] });
  insertDelivery(env, { id: 'x1', post: 'p1', dest: 'd1' });
  insertDelivery(env, { id: 'x2', post: 'p1', dest: 'd2' });
  insertPost(env, { id: 'p2', dests: ['d1'] });
  insertDelivery(env, { id: 'x3', post: 'p2', dest: 'd1', status: 'sending' });
  insertPost(env, { id: 'p3', status: 'draft', dests: ['d1'] });

  const counts = await scheduledPostCounts(env, { userId: 'u1', workspaceIds: [] });
  assert.equal(counts.total, 2);
  assert.deepEqual(counts.by_account, [
    { account_id: 'd1', count: 2 }, { account_id: 'd2', count: 1 },
  ]);

  const res = await cancelScheduledForAccount(env, {
    userId: 'u1', workspaceIds: [], accountId: 'd1', nowIso: NOW,
  });
  assert.equal(res.canceled, 1);
  assert.deepEqual(res.post_ids, ['p1']);
  assert.deepEqual(res.skipped, [{ post_id: 'p2', error_code: 'post_not_editable' }]);
  assert.equal(res.has_more, false);
  // Akun lain di p1 tetap terjadwal, post tidak ikut cancelled.
  assert.equal(env._db.prepare("SELECT status FROM deliveries WHERE id='x2'").get().status, 'scheduled');
  assert.equal(env._db.prepare("SELECT status FROM posts WHERE id='p1'").get().status, 'scheduled');
  assert.equal(env._db.prepare("SELECT status FROM posts WHERE id='p3'").get().status, 'draft');
});

test('REST: create targets, list filter/cursor, counts, DELETE cancel, remove, retry unknown ditolak', async () => {
  const env = makeEnv(); await seed(env);
  let res = await call(env, 'POST', '/v1/posts', {
    content: 'halo dunia',
    targets: [{ account_id: 'd1', content: 'varian d1' }, { account_id: 'd2' }],
    scheduled_at: FUTURE,
  }, { 'idempotency-key': 'kunci-1' });
  assert.equal(res.status, 202);
  const created = await res.json();
  assert.equal(created.content, 'halo dunia');
  assert.equal(created.caption_variants.d1, 'varian d1');
  assert.equal(created.targets.length, 2);

  // Replay idempotency: 200 + header, bukan post baru.
  res = await call(env, 'POST', '/v1/posts', {
    content: 'halo dunia',
    targets: [{ account_id: 'd1', content: 'varian d1' }, { account_id: 'd2' }],
    scheduled_at: FUTURE,
  }, { 'idempotency-key': 'kunci-1' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('idempotent-replayed'), 'true');

  // Akun orang lain ditolak.
  res = await call(env, 'POST', '/v1/posts', { content: 'x', targets: [{ account_id: 'd9' }] });
  assert.equal(res.status, 400);

  res = await call(env, 'GET', '/v1/posts?status=scheduled&account_id=d1&limit=1');
  assert.equal(res.status, 200);
  const list = await res.json();
  assert.equal(list.data.length, 1);
  assert.equal(list.next_cursor, null);

  res = await call(env, 'GET', '/v1/posts/counts');
  const counts = await res.json();
  assert.equal(counts.total, 1);
  assert.equal(counts.by_account.length, 2);

  // GET satu post tidak membocorkan claim_token.
  res = await call(env, 'GET', `/v1/posts/${created.id}`);
  const got = await res.json();
  assert.ok(!JSON.stringify(got).includes('claim_token'));

  // DELETE account_ids parsial: d1 batal, d2 tetap.
  res = await call(env, 'DELETE', `/v1/posts/${created.id}?account_ids=d1`);
  assert.equal(res.status, 200);
  assert.equal(env._db.prepare(
    "SELECT status FROM deliveries WHERE post_id=? AND destination_id='d2'",
  ).get(created.id).status, 'scheduled');

  // Retry dengan unknown ditolak; remove post aktif ditolak.
  insertPost(env, { id: 'pu', status: 'action_required', dests: ['d1'] });
  insertDelivery(env, { id: 'xu', post: 'pu', status: 'unknown' });
  res = await call(env, 'POST', '/v1/posts/pu/retry', {});
  assert.equal(res.status, 409);
  res = await call(env, 'POST', '/v1/posts/pu/remove', {});
  assert.equal(res.status, 409);

  // Remove post selesai: 204 dan hilang dari riwayat.
  insertPost(env, { id: 'pdone', status: 'published', dests: ['d1'] });
  insertDelivery(env, { id: 'xd', post: 'pdone', status: 'published' });
  res = await call(env, 'POST', '/v1/posts/pdone/remove', {});
  assert.equal(res.status, 204);
  assert.equal(env._db.prepare("SELECT COUNT(*) n FROM posts WHERE id='pdone'").get().n, 0);

  // DELETE tanpa account_ids membatalkan draf (bukan hard-delete).
  insertPost(env, { id: 'pdraft', status: 'draft', dests: ['d1'] });
  res = await call(env, 'DELETE', '/v1/posts/pdraft');
  assert.equal(res.status, 200);
  assert.equal(env._db.prepare("SELECT status FROM posts WHERE id='pdraft'").get().status, 'cancelled');

  // PATCH post terjadwal mengubah teks tanpa mengubah jadwal.
  res = await call(env, 'PATCH', `/v1/posts/${created.id}`, { content: 'teks baru' });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).text, 'teks baru');
});

test('OpenAPI dan izin route tahap post', () => {
  const ids = API_OPERATIONS.map((o) => o.operationId);
  for (const id of ['cancelScheduledPosts', 'retryPost', 'removePost', 'countScheduledPosts']) {
    assert.ok(ids.includes(id), id);
  }
  const spec = buildOpenApi();
  assert.ok(spec.paths['/v1/posts/cancel-scheduled'].post);
  assert.ok(spec.paths['/v1/posts/{id}/retry'].post);
  assert.ok(spec.paths['/v1/posts/{id}/remove'].post);
  assert.equal(permissionForRoute('POST', '/v1/posts/cancel-scheduled'), 'posts:publish');
  assert.equal(permissionForRoute('POST', '/v1/posts/abc/retry'), 'posts:publish');
  assert.equal(permissionForRoute('POST', '/v1/posts/abc/remove'), 'posts:delete');
  const postPattern = RESOURCE_TABLES.find(([, t]) => t === 'posts')[0];
  assert.equal('/v1/posts/counts'.match(postPattern), null);
  assert.equal('/v1/posts/cancel-scheduled'.match(postPattern), null);
  assert.ok(REMOVABLE_POST_STATUSES.includes('published'));
  assert.ok(!REMOVABLE_POST_STATUSES.includes('scheduled'));
});
