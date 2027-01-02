// Regresi tahap media penyetaraan API Tebar (PR #54): usage, PATCH
// metadata/alt_text, bulk-delete aman cek post aktif, alias upload, dan
// kontrak presigned/chunked yang jujur belum aktif tanpa R2. Semua jalan
// tanpa binding MEDIA kecuali tes yang memasang mock R2 secara eksplisit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  registerMediaFromUrl, uploadMedia, mediaUsage, updateMedia, deleteMedia,
  bulkDeleteMedia, mediaPostUsage, assertChunkedUploadAvailable,
} from '../apps/api/src/media-storage.js';
import { buildOpenApi, API_OPERATIONS } from '../apps/api/src/openapi.js';
import { permissionForRoute, RESOURCE_TABLES } from '../apps/api/src/route-permissions.js';
import { requestBodyLimit } from '../apps/api/src/http-security.js';

const worker = (await import('../apps/api/src/index.js')).default;
const NOW = new Date().toISOString();
const FUTURE = new Date(Date.now() + 30 * 86400_000).toISOString();
const sha256 = async (t) => [...new Uint8Array(
  await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

function makeEnv(extra = {}) {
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
    CREATE TABLE posts (id TEXT PRIMARY KEY, text TEXT, title TEXT, media_url TEXT,
      link_url TEXT, alt_text TEXT, destination_ids TEXT, caption_variants TEXT,
      expires_at TEXT, scheduled_at TEXT, status TEXT, user_id TEXT, workspace_id TEXT,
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
  return { DB, _db: db, ...extra };
}

function mockR2() {
  const objects = new Map();
  return {
    objects,
    async put(key, value, options = {}) {
      const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
      objects.set(key, { bytes, httpMetadata: options.httpMetadata || {}, httpEtag: `"etag-${key}"` });
      return { key, httpEtag: `"etag-${key}"` };
    },
    async get(key) {
      const o = objects.get(key);
      return o ? { body: o.bytes, size: o.bytes.byteLength, httpEtag: o.httpEtag, httpMetadata: o.httpMetadata } : null;
    },
    async delete(key) { objects.delete(key); },
  };
}

function insertPost(env, { id, mediaUrl, status = 'draft', userId = 'u1', workspaceId = null, variants = '{}' }) {
  env._db.prepare(`INSERT INTO posts (id,text,media_url,destination_ids,caption_variants,status,user_id,workspace_id,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(id, 'halo', mediaUrl, '[]', variants, status, userId, workspaceId, NOW, NOW);
}

test('usage tanpa R2: external tidak memakan kuota, upload dihitung, scope workspace jujur', async () => {
  const env = makeEnv({ MEDIA: mockR2() });
  await registerMediaFromUrl(env, { userId: 'u1', url: 'https://cdn.example.com/a.jpg', sizeBytes: 9999 });
  await uploadMedia(env, { userId: 'u1', filename: 'b.png', contentType: 'image/png', body: PNG });
  await uploadMedia(env, {
    userId: 'u1', workspaceId: 'ws1', workspaceIds: ['ws1'],
    filename: 'c.png', contentType: 'image/png', body: PNG,
  });
  await registerMediaFromUrl(env, { userId: 'u2', url: 'https://cdn.example.com/lain.jpg' });

  const total = await mediaUsage(env, { userId: 'u1', plan: 'starter' });
  assert.equal(total.used_bytes, PNG.byteLength * 2);
  assert.equal(total.total_used_bytes, PNG.byteLength * 2);
  assert.equal(total.upload_asset_count, 2);
  assert.equal(total.external_asset_count, 1);
  assert.equal(total.total_asset_count, 3);
  assert.equal(total.quota_bytes, 5 * 1024 ** 3);
  assert.equal(total.remaining_bytes, total.quota_bytes - total.used_bytes);
  assert.equal(total.storage_configured, true);

  const scoped = await mediaUsage(env, {
    userId: 'u1', plan: 'starter', workspaceId: 'ws1', workspaceIds: ['ws1'],
  });
  assert.equal(scoped.workspace_id, 'ws1');
  assert.equal(scoped.used_bytes, PNG.byteLength);
  assert.equal(scoped.total_used_bytes, PNG.byteLength * 2);
  assert.equal(scoped.remaining_bytes, total.remaining_bytes);
  await assert.rejects(
    mediaUsage(env, { userId: 'u1', workspaceId: 'ws-lain', workspaceIds: ['ws1'] }),
    (e) => e.status === 403 && e.code === 'not_workspace_member',
  );
});

test('PATCH metadata: alt_text/filename/dimensi, field terlarang dan alt kepanjangan ditolak', async () => {
  const env = makeEnv(); // tanpa R2, aset external tetap bisa diubah
  const asset = await registerMediaFromUrl(env, {
    userId: 'u1', workspaceId: 'ws1', workspaceIds: ['ws1'],
    url: 'https://cdn.example.com/foto.jpg', altText: 'lama',
  });
  const updated = await updateMedia(env, {
    id: asset.id, userId: 'u2', workspaceIds: ['ws1'],
    patch: { alt_text: '  Foto produk baru  ', filename: '../nama baru.exe', width: 1080, height: null },
  });
  assert.equal(updated.alt_text, 'Foto produk baru');
  assert.equal(updated.filename, 'nama baru.jpg'); // ekstensi dari MIME, bukan kiriman
  assert.equal(updated.width, 1080);
  assert.equal(updated.height, null);
  assert.equal(updated.source_url, 'https://cdn.example.com/foto.jpg');

  assert.equal(await updateMedia(env, {
    id: asset.id, userId: 'penyusup', patch: { alt_text: 'x' },
  }), null);
  await assert.rejects(updateMedia(env, {
    id: asset.id, userId: 'u1', workspaceIds: ['ws1'], patch: { source_url: 'https://evil.example/x.jpg' },
  }), (e) => e.status === 400 && e.code === 'media_field_not_updatable');
  await assert.rejects(updateMedia(env, {
    id: asset.id, userId: 'u1', workspaceIds: ['ws1'], patch: { workspace_id: 'ws-lain' },
  }), (e) => e.code === 'media_field_not_updatable');
  await assert.rejects(updateMedia(env, {
    id: asset.id, userId: 'u1', workspaceIds: ['ws1'], patch: { user_id: 'penyusup', alt_text: 'x' },
  }), (e) => e.code === 'media_field_not_updatable');
  await assert.rejects(updateMedia(env, {
    id: asset.id, userId: 'u1', workspaceIds: ['ws1'], patch: { id: 'id-lain', alt_text: 'x' },
  }), (e) => e.code === 'invalid_media_id');
  await assert.rejects(updateMedia(env, {
    id: asset.id, userId: 'u1', workspaceIds: ['ws1'], patch: { alt_text: 'x'.repeat(501) },
  }), (e) => e.status === 400 && e.code === 'invalid_alt_text');
  await assert.rejects(updateMedia(env, {
    id: asset.id, userId: 'u1', workspaceIds: ['ws1'], patch: {},
  }), (e) => e.code === 'media_patch_empty');
  await assert.rejects(updateMedia(env, {
    id: asset.id, userId: 'u1', workspaceIds: ['ws1'], patch: { width: -3 },
  }), (e) => e.code === 'invalid_media_dimension');
  const cleared = await updateMedia(env, {
    id: asset.id, userId: 'u1', workspaceIds: ['ws1'], patch: { alt_text: null },
  });
  assert.equal(cleared.alt_text, null);
});

test('bulk-delete: post aktif memblokir, post terminal tidak, milik orang lain tidak bocor', async () => {
  const env = makeEnv();
  const dipakai = await registerMediaFromUrl(env, { userId: 'u1', url: 'https://cdn.example.com/dipakai.jpg' });
  const bebas = await registerMediaFromUrl(env, { userId: 'u1', url: 'https://cdn.example.com/bebas.jpg' });
  const historis = await registerMediaFromUrl(env, { userId: 'u1', url: 'https://cdn.example.com/lama.jpg' });
  const orangLain = await registerMediaFromUrl(env, { userId: 'u2', url: 'https://cdn.example.com/orang.jpg' });
  insertPost(env, { id: 'p-aktif', mediaUrl: `https://bereskonten.pages.dev/media/${dipakai.id}`, status: 'scheduled' });
  insertPost(env, { id: 'p-varian', mediaUrl: null, status: 'failed', variants: JSON.stringify({ ig: { media_url: dipakai.source_url } }) });
  insertPost(env, { id: 'p-terbit', mediaUrl: `/media/${historis.id}`, status: 'published' });
  insertPost(env, { id: 'p-tenant-lain', mediaUrl: `/media/${bebas.id}`, status: 'draft', userId: 'u2' });

  const usage = await mediaPostUsage(env, { id: dipakai.id, userId: 'u1' });
  assert.equal(usage.in_use, true);
  assert.equal(usage.active_post_count, 2);
  assert.deepEqual(usage.active_post_ids.sort(), ['p-aktif', 'p-varian']);
  assert.equal((await mediaPostUsage(env, { id: historis.id, userId: 'u1' })).historical_post_count, 1);
  assert.equal(await mediaPostUsage(env, { id: orangLain.id, userId: 'u1' }), null);

  await assert.rejects(deleteMedia(env, { id: dipakai.id, userId: 'u1' }),
    (e) => e.status === 409 && e.code === 'media_in_use' && e.details.post_count === 2);

  const out = await bulkDeleteMedia(env, {
    userId: 'u1', ids: [dipakai.id, bebas.id, bebas.id, historis.id, orangLain.id, 'tidak-ada'],
  });
  assert.equal(out.deleted_count, 2);
  assert.equal(out.failed_count, 3);
  const byId = Object.fromEntries(out.results.map((r) => [r.id, r]));
  assert.equal(byId[dipakai.id].code, 'media_in_use');
  assert.equal(byId[dipakai.id].post_count, 2);
  assert.equal(byId[bebas.id].deleted, true);
  assert.equal(byId[historis.id].deleted, true);
  assert.equal(byId[orangLain.id].code, 'not_found');
  assert.equal(byId['tidak-ada'].code, 'not_found');
  assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM media_assets').get().n, 2);

  await assert.rejects(bulkDeleteMedia(env, { userId: 'u1', ids: [] }),
    (e) => e.code === 'media_ids_required');
  await assert.rejects(bulkDeleteMedia(env, { userId: 'u1', ids: Array(101).fill('x') }),
    (e) => e.code === 'media_ids_too_many');
  await assert.rejects(bulkDeleteMedia(env, { userId: 'u1', ids: [123] }),
    (e) => e.code === 'invalid_media_id');
});

test('bulk-delete aset upload tanpa R2: gagal per aset, baris dipertahankan, external tetap terhapus', async () => {
  const env = makeEnv({ MEDIA: mockR2() });
  const unggahan = await uploadMedia(env, {
    userId: 'u1', filename: 'a.png', contentType: 'image/png', body: PNG,
  });
  const external = await registerMediaFromUrl(env, { userId: 'u1', url: 'https://cdn.example.com/x.jpg' });
  const out = await bulkDeleteMedia({ DB: env.DB }, { userId: 'u1', ids: [unggahan.id, external.id] });
  assert.equal(out.deleted_count, 1);
  assert.equal(out.results[0].code, 'media_storage_unavailable');
  assert.equal(out.results[1].deleted, true);
  assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM media_assets').get().n, 1);
});

test('kontrak chunked/presigned: validasi dulu, lalu 503 jujur tanpa sesi karangan', async () => {
  const env = makeEnv();
  assert.throws(() => assertChunkedUploadAvailable(env, { kind: 'uploads', contentType: 'image/png', sizeBytes: 10 }),
    (e) => e.status === 503 && e.code === 'media_storage_unavailable');
  assert.throws(() => assertChunkedUploadAvailable(env, { kind: 'uploads', contentType: 'image/svg+xml', sizeBytes: 10 }),
    (e) => e.status === 415);
  assert.throws(() => assertChunkedUploadAvailable(env, { kind: 'part', id: 'sesi-1', part: 0 }),
    (e) => e.status === 400 && e.code === 'invalid_media_part');
  assert.throws(() => assertChunkedUploadAvailable(env, { kind: 'complete', id: '' }),
    (e) => e.status === 400 && e.code === 'invalid_media_id');
  const withR2 = makeEnv({ MEDIA: mockR2() });
  assert.throws(() => assertChunkedUploadAvailable(withR2, { kind: 'uploads' }),
    (e) => e.status === 503 && e.code === 'chunked_upload_not_available' && /multipart/.test(e.message));
});

test('OpenAPI media lengkap 12 operasi Tebar dan skema jujur soal chunked', () => {
  const spec = buildOpenApi('https://bereskonten.pages.dev');
  const mediaOps = API_OPERATIONS.filter((o) => o.tag === 'Media')
    .map((o) => `${o.method.toUpperCase()} ${o.path}`).sort();
  assert.deepEqual(mediaOps, [
    'DELETE /v1/media/{id}',
    'GET /v1/media',
    'GET /v1/media/usage',
    'GET /v1/media/{id}',
    'PATCH /v1/media/{id}',
    'POST /v1/media',
    'POST /v1/media/bulk-delete',
    'POST /v1/media/from-url',
    'POST /v1/media/upload',
    'POST /v1/media/uploads',
    'POST /v1/media/{id}/complete',
    'PUT /v1/media/{id}/parts/{part}',
  ].sort());
  assert.ok(spec.paths['/v1/media'].post.requestBody.content['multipart/form-data']);
  assert.ok(spec.paths['/v1/media'].post.requestBody.content['application/json']);
  assert.ok(spec.paths['/v1/media/upload'].post.requestBody.content['multipart/form-data']);
  assert.equal(
    spec.paths['/v1/media/{id}'].patch.requestBody.content['application/json'].schema.$ref,
    '#/components/schemas/MediaUpdate',
  );
  assert.match(spec.paths['/v1/media/uploads'].post.summary, /belum aktif/);
  assert.ok(spec.paths['/v1/media/usage'].get.responses[503]);
  assert.equal(spec.info.version, '0.3.0');
});

test('gerbang role media dan batas body alias upload', () => {
  assert.equal(permissionForRoute('GET', '/v1/media/usage'), 'workspace:read');
  assert.equal(permissionForRoute('PATCH', '/v1/media/abc'), 'media:manage');
  assert.equal(permissionForRoute('POST', '/v1/media/bulk-delete'), 'media:manage');
  assert.equal(permissionForRoute('PUT', '/v1/media/abc/parts/1'), 'media:manage');
  const mediaPattern = RESOURCE_TABLES.find(([, table]) => table === 'media_assets')[0];
  assert.equal('/v1/media/usage'.match(mediaPattern), null);
  assert.equal('/v1/media/bulk-delete'.match(mediaPattern), null);
  assert.equal('/v1/media/abc-123/parts/2'.match(mediaPattern)[1], 'abc-123');
  const form = new Request('https://x.test/v1/media/upload', {
    method: 'POST', headers: { 'content-type': 'multipart/form-data; boundary=x' },
  });
  assert.equal(requestBodyLimit(form), 501 * 1024 * 1024);
});

async function restEnv() {
  const env = makeEnv();
  env._db.prepare(`INSERT INTO users (id,email,name,provider,trial_ends_at,is_admin,status,created_at,updated_at)
    VALUES ('u1','u1@example.test','U1','email',?,0,'active',?,?)`).run(FUTURE, NOW, NOW);
  env._db.prepare(`INSERT INTO users (id,email,name,provider,trial_ends_at,is_admin,status,created_at,updated_at)
    VALUES ('u2','u2@example.test','U2','email',?,0,'active',?,?)`).run(FUTURE, NOW, NOW);
  env._db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)')
    .run('ws1', 'u1', 'Satu', 'Biru', 'Asia/Jakarta', 1, NOW);
  const key = env._db.prepare('INSERT INTO api_keys (id,name,key_hash,user_id,scopes,created_at) VALUES (?,?,?,?,?,?)');
  key.run('k1', 'satu', await sha256('key-satu'), 'u1', 'read,write', NOW);
  key.run('k1-read', 'satu-read', await sha256('key-satu-read'), 'u1', 'read', NOW);
  key.run('k2', 'dua', await sha256('key-dua'), 'u2', 'read,write', NOW);
  return env;
}

const call = async (env, path, { method = 'GET', key = 'key-satu', body, form } = {}) => {
  const res = await worker.fetch(new Request(`https://bereskonten.pages.dev${path}`, {
    method,
    headers: {
      authorization: `Bearer ${key}`,
      ...(form ? {} : { 'content-type': 'application/json' }),
    },
    body: form || (body === undefined ? undefined : JSON.stringify(body)),
  }), env, {});
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

test('REST media tanpa R2: from-url, usage, PATCH, bulk-delete, chunked 503, scope dan isolasi', async () => {
  const env = await restEnv();
  const created = await call(env, '/v1/media', {
    method: 'POST',
    body: { url: 'https://cdn.example.com/produk.jpg', alt_text: 'awal', width: 800 },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.data.id;

  const usage = await call(env, '/v1/media/usage');
  assert.equal(usage.status, 200, JSON.stringify(usage.body));
  assert.equal(usage.body.data.external_asset_count, 1);
  assert.equal(usage.body.data.used_bytes, 0);
  assert.equal(usage.body.data.storage_configured, false);
  assert.ok(usage.body.data.quota_bytes > 0);

  const patched = await call(env, `/v1/media/${id}`, {
    method: 'PATCH', body: { alt_text: 'Foto produk', filename: 'produk utama.png' },
  });
  assert.equal(patched.status, 200, JSON.stringify(patched.body));
  assert.equal(patched.body.data.alt_text, 'Foto produk');
  assert.equal(patched.body.data.filename, 'produk utama.jpg');

  const readOnly = await call(env, `/v1/media/${id}`, {
    method: 'PATCH', key: 'key-satu-read', body: { alt_text: 'tidak boleh' },
  });
  assert.equal(readOnly.status, 403);
  const stranger = await call(env, `/v1/media/${id}`, { key: 'key-dua' });
  assert.equal(stranger.status, 404);

  const chunked = await call(env, '/v1/media/uploads', {
    method: 'POST', body: { filename: 'a.png', content_type: 'image/png', size_bytes: 10 },
  });
  assert.equal(chunked.status, 503);
  assert.equal(chunked.body.error.code, 'media_storage_unavailable');
  const part = await call(env, '/v1/media/sesi-1/parts/1', { method: 'PUT', body: { x: 1 } });
  assert.equal(part.status, 503);
  const complete = await call(env, '/v1/media/sesi-1/complete', { method: 'POST', body: { parts: [] } });
  assert.equal(complete.status, 503);
  assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM media_assets').get().n, 1);

  insertPost(env, { id: 'p-rest', mediaUrl: `/media/${id}`, status: 'draft' });
  const blocked = await call(env, `/v1/media/${id}`, { method: 'DELETE' });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.error.code, 'media_in_use');
  assert.deepEqual(blocked.body.error.details.post_ids, ['p-rest']);
  const bulk = await call(env, '/v1/media/bulk-delete', { method: 'POST', body: { ids: [id, 'tidak-ada'] } });
  assert.equal(bulk.status, 200);
  assert.equal(bulk.body.data.deleted_count, 0);
  assert.equal(bulk.body.data.failed_count, 2);

  env._db.prepare("UPDATE posts SET status = 'published' WHERE id = 'p-rest'").run();
  const bulk2 = await call(env, '/v1/media/bulk-delete', { method: 'POST', body: { ids: [id] } });
  assert.equal(bulk2.body.data.deleted_count, 1);
});

test('REST alias upload foto tanpa R2 masuk staging sementara dengan URL berekstensi', async () => {
  const env = await restEnv();
  const form = new FormData();
  form.set('file', new File([PNG], 'a.png', { type: 'image/png' }));
  const res = await call(env, '/v1/media/upload', { method: 'POST', form });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.data.source, 'staging');
  assert.match(res.body.data.public_path, /\.png$/);
  assert.ok(res.body.data.expires_at);
  const served = await worker.fetch(new Request('https://bereskonten.pages.dev' + res.body.data.public_path), env, {});
  assert.equal(served.status, 200);
  assert.deepEqual([...new Uint8Array(await served.arrayBuffer())], [...PNG]);
  const jsonUpload = await call(env, '/v1/media/upload', { method: 'POST', body: { url: 'https://cdn.example.com/a.jpg' } });
  assert.equal(jsonUpload.status, 400);
  assert.equal(jsonUpload.body.error.code, 'media_file_required');
});

test('MCP media_usage/update_media/bulk_delete_media terdaftar dan berfungsi', async () => {
  const env = await restEnv();
  const created = await call(env, '/v1/media/from-url', {
    method: 'POST', body: { url: 'https://cdn.example.com/mcp.jpg' },
  });
  const id = created.body.data.id;
  const rpc = async (method, params) => {
    const res = await worker.fetch(new Request('https://bereskonten.pages.dev/mcp', {
      method: 'POST',
      headers: { authorization: 'Bearer key-satu', 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }), env, {});
    return res.json();
  };
  const listed = await rpc('tools/list', {});
  const names = listed.result.tools.map((t) => t.name);
  for (const name of ['list_media', 'media_usage', 'update_media', 'bulk_delete_media', 'upload_media_url', 'delete_media']) {
    assert.ok(names.includes(name), name);
  }
  assert.equal(names.length, 213); // +22 tool X/Telegram/Discord
  for (const name of ['sync_x_account','x_cost_estimate','telegram_history','list_discord_channels']) {
    assert.ok(names.includes(name), name);
  }
  const updated = await rpc('tools/call', {
    name: 'update_media', arguments: { id, alt_text: 'dari MCP' },
  });
  assert.equal(updated.result.isError, false, JSON.stringify(updated));
  assert.match(updated.result.content[0].text, /dari MCP/);
  const usage = await rpc('tools/call', { name: 'media_usage', arguments: {} });
  assert.equal(usage.result.isError, false, JSON.stringify(usage));
  const bulk = await rpc('tools/call', { name: 'bulk_delete_media', arguments: { ids: [id] } });
  assert.equal(bulk.result.isError, false, JSON.stringify(bulk));
  assert.match(bulk.result.content[0].text, /"deleted_count":1/);
});
