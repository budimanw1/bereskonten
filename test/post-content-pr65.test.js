import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { normalizePostInput } from '../apps/api/src/posts-api.js';
import { validatePostContentForDestinations, effectivePostContent } from '../apps/api/src/post-content.js';
import { API_OPERATIONS } from '../apps/api/src/openapi.js';
import { permissionForRoute } from '../apps/api/src/route-permissions.js';
import { getQueuedReply, getInstagramContact, resetEngagementSchemaForTest } from '../apps/api/src/engagement.js';

const worker = (await import('../apps/api/src/index.js')).default;
const NOW = new Date().toISOString();
const sha256 = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');

function makeEnv() {
  const db = new DatabaseSync(':memory:');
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
    CREATE TABLE posts (id TEXT PRIMARY KEY, text TEXT, title TEXT, media_url TEXT, link_url TEXT, alt_text TEXT,
      destination_ids TEXT, caption_variants TEXT, expires_at TEXT, scheduled_at TEXT, status TEXT,
      user_id TEXT, workspace_id TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT, destination_id TEXT, status TEXT,
      scheduled_at TEXT, attempts INTEGER DEFAULT 0, error TEXT, next_attempt_at TEXT,
      provider_message_id TEXT, published_at TEXT, claim_token TEXT, claim_expires_at TEXT,
      reported_manually INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT);
    CREATE TABLE api_keys (id TEXT PRIMARY KEY, name TEXT, key_hash TEXT, user_id TEXT, scopes TEXT,
      expires_at TEXT, last_used_at TEXT, revoked_at TEXT, created_at TEXT);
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
async function seed(env) {
  env._db.prepare("INSERT INTO users (id,email,plan,status,created_at,updated_at) VALUES ('u1','a@b.c','pro','active',?,?)").run(NOW, NOW);
  env._db.prepare('INSERT INTO api_keys (id,name,key_hash,user_id,scopes,created_at) VALUES (?,?,?,?,?,?)')
    .run('k1', 'tes', await sha256('bk_test_key'), 'u1', 'read,write', NOW);
  for (const [id, platform] of [['ig1', 'instagram'], ['th1', 'threads'], ['tg1', 'telegram']]) {
    env._db.prepare('INSERT INTO destinations (id,platform,name,chat_id,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
      .run(id, platform, id, id, 'u1', NOW, NOW);
  }
}
const call = (env, method, path, body) => worker.fetch(new Request('https://x.test' + path, {
  method, headers: { authorization: 'Bearer bk_test_key', 'content-type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
}), env);

test('normalize thread parts, media per target, dan opsi aman', () => {
  const out = normalizePostInput({
    content: 'utama',
    targets: [
      { account_id: 'ig1', media_urls: ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg'], options: { alt_text: 'foto produk' } },
      { account_id: 'th1', media_urls: ['https://cdn.example.com/3.jpg'] },
    ],
    thread_parts: [{ text: 'lanjutan', media_urls: ['https://cdn.example.com/4.jpg'] }],
  });
  assert.equal(out.target_media_urls.ig1.length, 2);
  assert.equal(out.target_options.ig1.alt_text, 'foto produk');
  assert.equal(out.thread_parts[0].media_items[0].url, 'https://cdn.example.com/4.jpg');
  assert.throws(() => normalizePostInput({ targets: [{ account_id: 'ig1', options: { first_comment: 'x' } }] }),
    (e) => e.code === 'unsupported_post_content');
});

test('validasi platform menolak multi-media/thread/opsi yang tidak didukung', () => {
  // Telegram kini mendukung album; batasnya 10 media.
  validatePostContentForDestinations(
    { mediaItems: [{ url: 'https://a.example.com/1.jpg' }, { url: 'https://a.example.com/2.jpg' }] },
    [{ id: 'tg1', platform: 'telegram' }]);
  assert.throws(() => validatePostContentForDestinations(
    { mediaItems: Array.from({ length: 11 }, (_, i) => ({ url: 'https://a.example.com/' + i + '.jpg' })) },
    [{ id: 'tg1', platform: 'telegram' }]), /maksimal 10/);
  assert.throws(() => validatePostContentForDestinations(
    { threadParts: [{ text: 'x', media_items: [] }] }, [{ id: 'ig1', platform: 'instagram' }]), /hanya didukung Threads, X, dan Discord/);
  assert.throws(() => validatePostContentForDestinations(
    { targetOptions: { ig1: { board_id: 'b1' } } }, [{ id: 'ig1', platform: 'instagram' }]), /belum didukung/);
  const effective = effectivePostContent({
    media_url: 'https://a.example.com/old.jpg',
    media_items: JSON.stringify([{ url: 'https://a.example.com/1.jpg' }]),
    target_media: JSON.stringify({ ig1: [{ url: 'https://a.example.com/2.jpg' }, { url: 'https://a.example.com/3.jpg' }] }),
    thread_parts: '[]', target_options: JSON.stringify({ ig1: { alt_text: 'alt' } }),
  }, 'ig1');
  assert.deepEqual(effective.media_items.map((m) => m.url), ['https://a.example.com/2.jpg', 'https://a.example.com/3.jpg']);
  assert.equal(effective.options.alt_text, 'alt');
});

test('REST menyimpan carousel per target dan menolak thread ke Instagram', async () => {
  const env = makeEnv(); await seed(env);
  let res = await call(env, 'POST', '/v1/posts', {
    content: 'carousel',
    targets: [
      { account_id: 'ig1', media_urls: ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg'] },
      { account_id: 'th1', media_urls: ['https://cdn.example.com/3.jpg', 'https://cdn.example.com/4.jpg'] },
    ],
    thread_parts: ['lanjutan threads'],
  });
  assert.equal(res.status, 422);
  res = await call(env, 'POST', '/v1/posts', {
    content: 'carousel',
    targets: [
      { account_id: 'ig1', media_urls: ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg'] },
      { account_id: 'th1', media_urls: ['https://cdn.example.com/3.jpg'] },
    ],
  });
  assert.equal(res.status, 201);
  const created = await res.json();
  assert.equal(created.targets[0].media_items.length, 2);
  assert.equal(created.targets[1].media_items[0].url, 'https://cdn.example.com/3.jpg');
  const row = env._db.prepare('SELECT media_items,target_media FROM posts WHERE id=?').get(created.id);
  assert.equal(JSON.parse(row.target_media).ig1.length, 2);
});

test('exact-path dan izin reply/kontak terdaftar', () => {
  const paths = new Set(API_OPERATIONS.map((op) => `${op.method} ${op.path}`));
  for (const path of [
    'get /v1/ideas/board', 'get /v1/ideas/{id}', 'get /v1/links/{id}',
    'get /v1/automations/{id}', 'get /v1/automations/{id}/runs',
    'get /v1/replies/{id}', 'get /v1/accounts/{id}/contacts/{platformId}',
  ]) assert.ok(paths.has(path), path);
  assert.equal(permissionForRoute('GET', '/v1/replies/r1'), 'inbox:read');
  assert.equal(permissionForRoute('GET', '/v1/accounts/ig1/contacts/c1'), 'inbox:read');
});

test('queued reply jujur dan kontak IG tanpa preview', async () => {
  const env = makeEnv(); await seed(env); resetEngagementSchemaForTest();
  const { ensureEngagementSchema } = await import('../apps/api/src/engagement.js');
  await ensureEngagementSchema(env);
  env._db.prepare(`INSERT INTO engagement_conversations
    (id,user_id,workspace_id,destination_id,platform,platform_conversation_id,contact_platform_id,
     contact_username,last_message_at,last_message_preview,first_seen_at,last_seen_at,created_at,updated_at)
    VALUES ('c1','u1',NULL,'ig1','instagram','conv1','contact1','bunda',?,'rahasia preview',?,?,?,?)`)
    .run(NOW, NOW, NOW, NOW, NOW);
  env._db.prepare(`INSERT INTO engagement_messages
    (id,conversation_id,user_id,workspace_id,destination_id,platform,direction,source,body,status,created_at,updated_at)
    VALUES ('r1','c1','u1',NULL,'ig1','instagram','out','manual','halo','pending',?,?)`).run(NOW, NOW);
  const reply = await getQueuedReply(env, { userId: 'u1', workspaceIds: [], id: 'r1' });
  assert.equal(reply.source, 'dm');
  assert.equal(reply.status, 'pending');
  const contact = await getInstagramContact(env, {
    userId: 'u1', workspaceIds: [], destinationId: 'ig1', contactPlatformId: 'contact1',
  });
  assert.equal(contact.username, 'bunda');
  assert.equal(contact.conversation_count, 1);
  assert.equal('last_message_preview' in contact, false);
  assert.equal(await getInstagramContact(env, {
    userId: 'u2', workspaceIds: [], destinationId: 'ig1', contactPlatformId: 'contact1',
  }), null);
});
