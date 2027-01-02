import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MEDIA_SCHEMA_SQL, DEFAULT_PLAN_MEDIA_QUOTAS, quotaForPlan, validateMediaUpload,
  mediaStorageStatus, ensureMediaSchema, uploadMedia, registerMediaFromUrl,
  listMedia, getMedia, deleteMedia, mediaUsage, serveMedia,
} from '../apps/api/src/media-storage.js';

// Mock D1 sederhana: hanya memahami bentuk SQL yang dipakai media-storage.js.
function mockDb() {
  const rows = [];
  const chunks = [];
  const statements = [];
  const db = {
    rows, chunks, statements,
    prepare(sql) {
      statements.push(sql);
      let args = [];
      const stmt = {
        bind(...values) { args = values; return stmt; },
        async run() {
          let changes = 0;
          if (sql.startsWith('INSERT INTO media_staging_chunks')) {
            chunks.push({ asset_id: args[0], idx: args[1], bytes: args[2] }); changes = 1;
          } else if (sql.startsWith('DELETE FROM media_staging_chunks')) {
            for (let i = chunks.length - 1; i >= 0; i--) if (chunks[i].asset_id === args[0]) { chunks.splice(i, 1); changes++; }
          } else if (sql.startsWith('INSERT INTO media_assets')) {
            const columns = sql.match(/\(([^)]+)\)\s+(?:VALUES|SELECT)/)[1].split(',').map((c) => c.trim());
            const row = Object.fromEntries(columns.map((c, i) => [c, args[i]]));
            if (sql.includes('SELECT') && sql.includes('SUM(size_bytes)')) {
              // Reservasi kuota atomik: args ekor = userId, addBytes, quota.
              const used = rows.filter((r) => r.user_id === row.user_id && r.source === 'upload')
                .reduce((sum, r) => sum + (r.size_bytes || 0), 0);
              if (used + args[columns.length + 1] <= args[columns.length + 2]) {
                rows.push(row); changes = 1;
              }
            } else { rows.push(row); changes = 1; }
          } else if (sql.startsWith('UPDATE media_assets')) {
            const row = rows.find((r) => r.id === args[2]);
            if (row && row.status === 'uploading') { row.status = 'ready'; row.etag = args[0]; changes = 1; }
          } else if (sql.startsWith('DELETE FROM media_assets')) {
            const i = rows.findIndex((r) => r.id === args[0]);
            if (i >= 0) { rows.splice(i, 1); changes = 1; }
          }
          return { success: true, meta: { changes } };
        },
        async first() {
          if (sql.includes('SUM(size_bytes)')) {
            const mine = rows.filter((r) => r.user_id === args[0] && r.source === 'upload');
            return {
              used_bytes: mine.reduce((sum, r) => sum + (r.size_bytes || 0), 0),
              asset_count: mine.length,
            };
          }
          if (sql.includes('WHERE id = ?')) return rows.find((r) => r.id === args[0]) || null;
          return null;
        },
        async all() {
          if (sql.includes('FROM media_staging_chunks')) {
            return { results: chunks.filter((c) => c.asset_id === args[0]).sort((a, b) => a.idx - b.idx) };
          }
          if (!sql.includes('FROM media_assets WHERE')) return { results: [] };
          const [userId, ...rest] = args;
          const limit = rest[rest.length - 2];
          const offset = rest[rest.length - 1];
          let filterArgs = rest.slice(0, -2);
          let workspaceFilter = null;
          if (sql.includes('AND workspace_id = ?')) workspaceFilter = filterArgs.pop();
          const workspaceIds = filterArgs;
          const matched = rows
            .filter((r) => (!r.workspace_id && r.user_id === userId) || workspaceIds.includes(r.workspace_id))
            .filter((r) => !workspaceFilter || r.workspace_id === workspaceFilter)
            .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
          return { results: matched.slice(offset, offset + limit) };
        },
      };
      return stmt;
    },
  };
  return db;
}

// Mock R2 sederhana: Map key -> { bytes, httpMetadata, httpEtag }.
function mockR2() {
  const objects = new Map();
  return {
    objects,
    async put(key, value, options = {}) {
      const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
      const httpEtag = `"etag-${key}"`;
      objects.set(key, { bytes, httpMetadata: options.httpMetadata || {}, httpEtag });
      return { key, etag: httpEtag, httpEtag };
    },
    async get(key, options) {
      const object = objects.get(key);
      if (!object) return null;
      const body = options?.range
        ? object.bytes.subarray(options.range.offset, options.range.offset + options.range.length)
        : object.bytes;
      return { body, size: object.bytes.byteLength, httpEtag: object.httpEtag, httpMetadata: object.httpMetadata };
    },
    async head(key) {
      const object = objects.get(key);
      return object ? { size: object.bytes.byteLength, httpEtag: object.httpEtag, httpMetadata: object.httpMetadata } : null;
    },
    async delete(key) { objects.delete(key); },
  };
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const envWithR2 = () => ({ DB: mockDb(), MEDIA: mockR2() });

test('schema media_assets punya user/workspace dan index kepemilikan', async () => {
  const env = envWithR2();
  await ensureMediaSchema(env);
  assert.match(MEDIA_SCHEMA_SQL, /CREATE TABLE IF NOT EXISTS media_assets/);
  assert.match(MEDIA_SCHEMA_SQL, /user_id TEXT NOT NULL/);
  assert.match(MEDIA_SCHEMA_SQL, /workspace_id TEXT/);
  assert.ok(env.DB.statements.some((s) => s.includes('idx_media_assets_user')));
  assert.ok(env.DB.statements.some((s) => s.includes('idx_media_assets_workspace')));
});

test('validasi MIME dan ukuran: svg/exe ditolak, parameter content-type dibersihkan', () => {
  assert.throws(() => validateMediaUpload({ contentType: 'image/svg+xml', sizeBytes: 10 }),
    (e) => e.status === 415 && e.code === 'unsupported_media_type');
  assert.throws(() => validateMediaUpload({ contentType: 'application/x-msdownload', sizeBytes: 10 }), /tidak didukung/);
  assert.throws(() => validateMediaUpload({ contentType: 'image/png', sizeBytes: 0 }), /kosong/);
  assert.throws(() => validateMediaUpload({ contentType: 'image/png', sizeBytes: 21 * 1024 ** 2 }),
    (e) => e.status === 413 && e.code === 'media_too_large');
  const ok = validateMediaUpload({ contentType: 'Image/JPG; charset=binary', sizeBytes: 100 });
  assert.equal(ok.contentType, 'image/jpeg');
  assert.equal(ok.ext, 'jpg');
});

test('tanpa R2: foto masuk staging D1 sementara, video tetap 503 jujur', async () => {
  const env = { DB: mockDb() };
  assert.equal(mediaStorageStatus(env).configured, false);
  const asset = await uploadMedia(env, { userId: 'u1', filename: 'a.png', contentType: 'image/png', body: PNG });
  assert.equal(asset.source, 'staging');
  assert.match(asset.public_path, new RegExp(`^/media/${asset.id}\\.png$`));
  assert.ok(Date.parse(asset.expires_at) > Date.now());
  const served = await serveMedia(env, asset.id);
  assert.equal(served.status, 200);
  assert.deepEqual([...new Uint8Array(await served.arrayBuffer())], [...PNG]);
  await assert.rejects(
    uploadMedia(env, { userId: 'u1', filename: 'a.mp4', contentType: 'video/mp4',
      body: new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]) }),
    (e) => e.status === 503 && e.code === 'media_storage_unavailable',
  );
  assert.equal(env.DB.rows.length, 1);
});

test('upload sukses: byte masuk R2, metadata D1, ekstensi dari MIME', async () => {
  const env = envWithR2();
  const asset = await uploadMedia(env, {
    userId: 'u1', workspaceId: 'ws1', workspaceIds: ['ws1'], filename: '../foto produk.exe',
    contentType: 'image/png', body: PNG, altText: 'Foto produk',
  });
  assert.equal(asset.source, 'upload');
  assert.equal(asset.filename, 'foto produk.png');
  assert.equal(asset.size_bytes, PNG.byteLength);
  assert.equal(asset.public_path, `/media/${asset.id}`);
  assert.equal(asset.storage_key, undefined);
  assert.equal(env.MEDIA.objects.size, 1);
  const [stored] = [...env.MEDIA.objects.values()];
  assert.deepEqual([...stored.bytes], [...PNG]);
  assert.equal(stored.httpMetadata.contentType, 'image/png');
  assert.equal(env.DB.rows[0].user_id, 'u1');
  assert.equal(env.DB.rows[0].workspace_id, 'ws1');
  assert.ok(env.DB.rows[0].checksum);
});

test('isi file menyamar ditolak magic bytes', async () => {
  const env = envWithR2();
  await assert.rejects(
    uploadMedia(env, { userId: 'u1', filename: 'a.jpg', contentType: 'image/jpeg', body: PNG }),
    (e) => e.status === 415 && e.code === 'media_content_mismatch',
  );
  assert.equal(env.MEDIA.objects.size, 0);
});

test('kuota per plan: default mengikuti paket, parameter bisa menimpa', async () => {
  assert.equal(quotaForPlan('starter'), 5 * 1024 ** 3);
  assert.equal(quotaForPlan('pro_trial'), DEFAULT_PLAN_MEDIA_QUOTAS.pro);
  assert.equal(quotaForPlan('plan-aneh'), DEFAULT_PLAN_MEDIA_QUOTAS.free);
  assert.equal(quotaForPlan('free', { free: 123 }), 123);

  const env = envWithR2();
  await assert.rejects(
    uploadMedia(env, { userId: 'u1', filename: 'a.png', contentType: 'image/png', body: PNG, quotaBytes: 4 }),
    (e) => e.status === 413 && e.code === 'media_quota_exceeded' && e.details.quota_bytes === 4,
  );
  assert.equal(env.MEDIA.objects.size, 0);
  await uploadMedia(env, { userId: 'u1', filename: 'a.png', contentType: 'image/png', body: PNG, plan: 'free' });
  const usage = await mediaUsage(env, { userId: 'u1', plan: 'free' });
  assert.equal(usage.used_bytes, PNG.byteLength);
  assert.equal(usage.asset_count, 1);
  assert.equal(usage.remaining_bytes, usage.quota_bytes - PNG.byteLength);
});

test('register from-url: metadata saja tanpa R2, URL berbahaya ditolak', async () => {
  const env = { DB: mockDb() }; // tanpa MEDIA pun jalan
  const asset = await registerMediaFromUrl(env, {
    userId: 'u1', workspaceId: 'ws1', workspaceIds: ['ws1'], url: 'https://cdn.example.com/foto/produk.jpg',
  });
  assert.equal(asset.source, 'external');
  assert.equal(asset.content_type, 'image/jpeg');
  assert.equal(asset.filename, 'produk.jpg');
  assert.equal(asset.size_bytes, null);

  for (const url of [
    'http://cdn.example.com/a.jpg',
    'https://user:pass@cdn.example.com/a.jpg',
    'https://localhost/a.jpg',
    'https://192.168.1.10/a.jpg',
    'https://10.0.0.5/a.jpg',
    'https://[::1]/a.jpg',
    'https://server.local/a.jpg',
  ]) {
    await assert.rejects(registerMediaFromUrl(env, { userId: 'u1', url }),
      (e) => e.code === 'invalid_media_url', url);
  }
  await assert.rejects(
    registerMediaFromUrl(env, { userId: 'u1', url: 'https://cdn.example.com/file.xyz' }),
    (e) => e.status === 415,
  );
  const declared = await registerMediaFromUrl(env, {
    userId: 'u1', url: 'https://cdn.example.com/stream', contentType: 'video/mp4', sizeBytes: 1000,
  });
  assert.equal(declared.content_type, 'video/mp4');
  assert.equal(declared.size_bytes, 1000);
});

test('list/get/delete menghormati ownership user dan workspace', async () => {
  const env = envWithR2();
  const mine = await uploadMedia(env, {
    userId: 'u1', workspaceId: 'ws1', workspaceIds: ['ws1'], filename: 'a.png', contentType: 'image/png', body: PNG,
  });
  await uploadMedia(env, { userId: 'u2', filename: 'b.png', contentType: 'image/png', body: PNG });

  assert.equal((await listMedia(env, { userId: 'u1', workspaceIds: ['ws1'] })).items.length, 1);
  assert.equal((await listMedia(env, { userId: 'u1' })).items.length, 0); // ex-member: user_id kreator bukan bukti akses workspace
  assert.equal((await listMedia(env, { userId: 'u3', workspaceIds: ['ws1'] })).items.length, 1);
  assert.equal((await listMedia(env, { userId: 'u3' })).items.length, 0);
  assert.equal((await listMedia(env, { userId: 'u1', workspaceId: 'ws-lain' })).items.length, 0);

  assert.equal((await getMedia(env, { id: mine.id, userId: 'u1', workspaceIds: ['ws1'] })).id, mine.id);
  assert.equal((await getMedia(env, { id: mine.id, userId: 'u3', workspaceIds: ['ws1'] })).id, mine.id);
  assert.equal(await getMedia(env, { id: mine.id, userId: 'u2' }), null);

  assert.equal(await deleteMedia(env, { id: mine.id, userId: 'u2' }), null);
  assert.equal(env.MEDIA.objects.size, 2);
  assert.deepEqual(await deleteMedia(env, { id: mine.id, userId: 'u1', workspaceIds: ['ws1'] }), { deleted: true, id: mine.id });
  assert.equal(env.MEDIA.objects.size, 1);
  assert.equal(await getMedia(env, { id: mine.id, userId: 'u1' }), null);
});

test('delete upload tanpa binding: 503 dan baris dipertahankan', async () => {
  const env = envWithR2();
  const asset = await uploadMedia(env, {
    userId: 'u1', filename: 'a.png', contentType: 'image/png', body: PNG,
  });
  await assert.rejects(deleteMedia({ DB: env.DB }, { id: asset.id, userId: 'u1' }),
    (e) => e.status === 503 && e.code === 'media_storage_unavailable');
  assert.equal(env.DB.rows.length, 1);
});

test('serve: content-type/cache/etag, 304, range 206, external 302, 404 dan 503', async () => {
  const env = envWithR2();
  const asset = await uploadMedia(env, {
    userId: 'u1', filename: 'a.png', contentType: 'image/png', body: PNG,
  });

  const res = await serveMedia(env, asset.id);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.match(res.headers.get('cache-control'), /immutable/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('content-length'), String(PNG.byteLength));
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [...PNG]);

  const etag = res.headers.get('etag');
  assert.ok(etag);
  const notModified = await serveMedia(env, asset.id, {
    request: new Request('https://x/media/' + asset.id, { headers: { 'if-none-match': etag } }),
  });
  assert.equal(notModified.status, 304);

  const ranged = await serveMedia(env, asset.id, {
    request: new Request('https://x/media/' + asset.id, { headers: { range: 'bytes=2-5' } }),
  });
  assert.equal(ranged.status, 206);
  assert.equal(ranged.headers.get('content-range'), `bytes 2-5/${PNG.byteLength}`);
  assert.deepEqual([...new Uint8Array(await ranged.arrayBuffer())], [...PNG.subarray(2, 6)]);

  const external = await registerMediaFromUrl(env, {
    userId: 'u1', url: 'https://cdn.example.com/v.mp4',
  });
  const redirect = await serveMedia(env, external.id);
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get('location'), 'https://cdn.example.com/v.mp4');

  assert.equal((await serveMedia(env, 'tidak-ada')).status, 404);
  const noBinding = await serveMedia({ DB: env.DB }, asset.id);
  assert.equal(noBinding.status, 503);
  assert.equal((await noBinding.json()).code, 'media_storage_unavailable');

  const gated = await serveMedia(env, asset.id, { requireOwnership: true, userId: 'u2' });
  assert.equal(gated.status, 404);
});
