import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { normalizeMediaItems, validatePostContentForDestinations } from '../apps/api/src/post-content.js';
import { normalizePostInput } from '../apps/api/src/posts-api.js';
import { createAutomation, processComment, testAutomation } from '../apps/api/src/automations.js';
import { normalizeTikTokBusinessComments } from '../apps/api/src/tiktok-business.js';
import { tiktokFileUploadPlan, tiktokMusicCapability, uploadTikTokVideoFile } from '../apps/api/src/tiktok.js';
import {
  tikTokBestTimes, saveTikTokInsightSnapshot, tikTokInsightHistory,
  rotateTikTokInsightSnapshots,
} from '../apps/api/src/tiktok-superior.js';
import { API_OPERATIONS } from '../apps/api/src/openapi.js';

function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return { _b: [], bind(...a) { this._b = a; return this; },
        async run() { const i = db.prepare(sql).run(...this._b.map((v) => v ?? null)); return { success: true, meta: { changes: Number(i.changes) } }; },
        async first() { return db.prepare(sql).get(...this._b.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._b.map((v) => v ?? null)) }; } };
    },
    async batch(sts) { const out = []; for (const s of sts) out.push(await s.run()); return out; },
  };
  return { DB, _db: db, ...extra };
}

test('carousel TikTok 35 foto lolos, platform lain tetap maksimal 10', () => {
  const urls = Array.from({ length: 35 }, (_, i) => `https://cdn.example.com/${i}.jpg`);
  const mediaItems = normalizeMediaItems(urls);
  assert.equal(mediaItems.length, 35);
  validatePostContentForDestinations({ mediaItems }, [{ id: 'tt', platform: 'tiktok' }]);
  assert.throws(() => validatePostContentForDestinations({ mediaItems }, [{ id: 'ig', platform: 'instagram' }]), /maksimal 10/);
  assert.throws(() => normalizeMediaItems([...urls, 'https://cdn.example.com/36.jpg']), /maksimal 35/);
  assert.equal(normalizePostInput({ media_urls: urls }).media_urls.length, 35);
});

test('otomasi TikTok wajib akun dan balasan publik, DM tidak bocor jadi publik', async () => {
  assert.throws(() => testAutomation({ platform: 'tiktok', keyword: 'LINK', dm_text: 'rahasia', text: 'LINK' }), /satu akun/);
  assert.throws(() => testAutomation({ platform: 'tiktok', destination_id: 'tt1', keyword: 'LINK', dm_text: 'rahasia', text: 'LINK' }), /public_reply_text/);
  const preview = testAutomation({ platform: 'tiktok', destination_id: 'tt1', keyword: 'LINK',
    dm_text: 'rahasia', public_reply_text: 'Cek etalase ya', text: 'LINK dong' });
  assert.equal(preview.public_reply_preview, 'Cek etalase ya');

  const env = makeEnv();
  env._db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, status TEXT DEFAULT 'active');
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, colour TEXT, timezone TEXT, is_default INTEGER, created_at TEXT);
    CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, user_id TEXT, workspace_id TEXT);`);
  env._db.prepare("INSERT INTO users VALUES ('u1','u@example.test','active')").run();
  env._db.prepare("INSERT INTO workspaces VALUES ('w1','u1','W','Biru','Asia/Jakarta',1,?)").run(new Date().toISOString());
  env._db.prepare("INSERT INTO destinations VALUES ('tt1','tiktok','u1','w1')").run();
  const rule = await createAutomation(env, 'u1', { workspace_id: 'w1', platform: 'tiktok', destination_id: 'tt1',
    keyword: 'LINK', dm_text: 'JANGAN PUBLIK', link_url: 'https://example.com/rahasia', public_reply_text: 'Balasan publik aman' });
  assert.equal(rule.action, 'public_reply');
  let sentText = null;
  const outcomes = await processComment(env, { id: 'c1', platform: 'tiktok', destination_id: 'tt1', workspace_id: 'w1',
    post_id: 'v1', commenter_id: 'buyer', commenter_username: 'buyer', account_username: 'toko', text: 'LINK dong' },
  async (_rule, _comment, text) => { sentText = text; return { id: 'reply1' }; });
  assert.equal(outcomes[0].status, 'sent');
  assert.equal(sentText, 'Balasan publik aman');
  const own = await processComment(env, { id: 'c2', platform: 'tiktok', destination_id: 'tt1', workspace_id: 'w1',
    post_id: 'v1', commenter_id: 'owner', commenter_username: '@toko', account_username: 'toko', text: 'LINK' },
  async () => { throw new Error('tidak boleh kirim'); });
  assert.equal(own[0].status, 'skipped_own_comment');
});

test('komentar Business dinormalisasi termasuk balasan dan status', () => {
  const rows = normalizeTikTokBusinessComments([{ comment_id: 'c1', video_id: 'v1', text: 'Halo', likes: 3,
    replies: 1, username: 'ibu', status: 'HIDDEN', create_time: 1767225600,
    reply_list: [{ comment_id: 'c2', text: 'Balasan', owner: true, parent_comment_id: 'c1' }] }], 'v1');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].hidden, true);
  assert.equal(rows[1].has_own_reply, true);
});

test('FILE_UPLOAD memakai chunk resmi dan musik hanya foto Direct Post', async () => {
  assert.deepEqual(tiktokFileUploadPlan(4_999_999), { video_size: 4_999_999, chunk_size: 4_999_999, total_chunk_count: 1 });
  assert.deepEqual(tiktokFileUploadPlan(25_000_000), { video_size: 25_000_000, chunk_size: 10_000_000, total_chunk_count: 2 });
  assert.equal(tiktokMusicCapability().auto_add_music.photo_direct_post, true);
  assert.equal(tiktokMusicCapability().auto_add_music.video, false);

  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/v2/post/publish/video/init/')) {
      return Response.json({ data: { publish_id: 'pub1', upload_url: 'https://upload.example.test/video' }, error: { code: 'ok' } });
    }
    return new Response(null, { status: 206 });
  };
  try {
    const result = await uploadTikTokVideoFile('token', new Uint8Array(12_000_000), {
      postInfo: { title: 'Halo', privacy_level: 'SELF_ONLY' },
    });
    assert.equal(result.publish_id, 'pub1');
    assert.equal(result.chunks, 1);
    const init = JSON.parse(calls[0].init.body);
    assert.equal(init.source_info.source, 'FILE_UPLOAD');
    assert.equal(init.source_info.total_chunk_count, 1);
    assert.equal(calls[1].init.headers['content-range'], 'bytes 0-11999999/12000000');
  } finally { globalThis.fetch = original; }
});

test('best-times dedupe ID, normalisasi umur, dan snapshot harian satu per akun', async () => {
  const now = Date.UTC(2027, 0, 2);
  const videos = [
    { id: 'a', create_time: (now - 86400000) / 1000, view_count: 1000, like_count: 10, comment_count: 0, share_count: 0 },
    { id: 'a', create_time: (now - 86400000) / 1000, view_count: 1000, like_count: 10, comment_count: 0, share_count: 0 },
    { id: 'b', create_time: (now - 30 * 86400000) / 1000, view_count: 1000, like_count: 10, comment_count: 0, share_count: 0 },
  ];
  const best = tikTokBestTimes(videos, { now, timezone: 'Asia/Jakarta' });
  assert.equal(best.sample_posts, 2);
  assert.match(best.method, /age_normalized/);

  const env = makeEnv();
  env._db.exec(`CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, user_id TEXT, workspace_id TEXT, updated_at TEXT);
    INSERT INTO destinations VALUES ('tt1','tiktok','u1','w1','2027-01-01');`);
  await saveTikTokInsightSnapshot(env.DB, 'u1', 'tt1', { account: { follower_count: 10, likes_count: 20, video_count: 2 } }, '2027-01-01T01:00:00.000Z');
  await saveTikTokInsightSnapshot(env.DB, 'u1', 'tt1', { account: { follower_count: 12, likes_count: 25, video_count: 2 } }, '2027-01-01T12:00:00.000Z');
  await saveTikTokInsightSnapshot(env.DB, 'u1', 'tt1', { account: { follower_count: 15, likes_count: 30, video_count: 3 } }, '2027-01-02T01:00:00.000Z');
  const history = await tikTokInsightHistory(env.DB, 'u1', 'tt1', { from: '2027-01-01', to: '2027-01-02' });
  assert.equal(history.sample_snapshots, 2);
  assert.equal(history.delta.follower_count, 3);
  await assert.rejects(() => tikTokInsightHistory(env.DB, 'u1', 'tt1', { from: '2027-02-30' }), /tanggal/);
  const rotated = await rotateTikTokInsightSnapshots(env, async () => {}, new Date('2027-01-02T02:00:00Z'));
  assert.equal(rotated.attempted, 0);
});

test('OpenAPI memuat upload langsung dan riwayat insight TikTok', () => {
  const paths = API_OPERATIONS.map((op) => `${op.method} ${op.path}`);
  assert.ok(paths.includes('post /v1/accounts/{id}/tiktok/upload-video'));
  assert.ok(paths.includes('get /v1/accounts/{id}/tiktok/insight-history'));
});
