import test from 'node:test';
import assert from 'node:assert/strict';
import { tiktokCreatorInfo, tiktokPublishingLimit, tiktokMusicCapability, tiktokVideos, tiktokPublishStatus, tiktokCommentsUnavailable } from '../apps/api/src/tiktok.js';
import { normalizePostInput } from '../apps/api/src/posts-api.js';
import { API_OPERATIONS } from '../apps/api/src/openapi.js';

test('creator-info dan publishing-limit memakai data resmi tanpa kuota karangan', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ data: {
    creator_username: 'caremoms', creator_nickname: 'Care Moms',
    privacy_level_options: ['SELF_ONLY'], comment_disabled: false,
    duet_disabled: true, stitch_disabled: false, max_video_post_duration_sec: 600,
  }, error: { code: 'ok' } });
  try {
    const creator = await tiktokCreatorInfo('token');
    assert.equal(creator.creator_username, 'caremoms');
    assert.equal(creator.max_video_post_duration_sec, 600);
    const limit = await tiktokPublishingLimit('token', {});
    assert.equal(limit.effective_privacy_level, 'SELF_ONLY');
    assert.equal(limit.quota, null);
    assert.match(limit.quota_note, /tidak membuka sisa kuota/);
  } finally { globalThis.fetch = original; }
});

test('musik, riwayat, status retry, dan komentar jujur', async () => {
  assert.equal(tiktokMusicCapability().catalog_search_available, false);
  assert.equal(tiktokMusicCapability().auto_add_music_supported, true);
  assert.throws(() => tiktokCommentsUnavailable(), (e) => e.status === 422);
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => String(url).includes('/video/list/')
    ? Response.json({ data: { videos: [{ id: 'v1', view_count: 10 }], cursor: 123, has_more: true }, error: { code: 'ok' } })
    : Response.json({ data: { status: 'FAILED', fail_reason: 'video_pull_failed' }, error: { code: 'ok' } });
  try {
    const videos = await tiktokVideos('token', { limit: 5 });
    assert.equal(videos.data[0].id, 'v1');
    assert.equal(videos.has_more, true);
    const status = await tiktokPublishStatus('token', 'p1');
    assert.equal(status.retry_safe, true);
  } finally { globalThis.fetch = original; }
});

test('opsi video TikTok aman dan OpenAPI terdaftar', () => {
  const out = normalizePostInput({
    content: 'video', targets: [{ account_id: 'tt1', media_urls: ['https://cdn.example.com/a.mp4'],
      options: { media_type: 'video', post_mode: 'MEDIA_UPLOAD', brand_organic_toggle: true, video_cover_timestamp_ms: 1000 } }],
  });
  assert.equal(out.target_options.tt1.media_type, 'video');
  assert.equal(out.target_options.tt1.post_mode, 'MEDIA_UPLOAD');
  const paths = new Set(API_OPERATIONS.map((op) => `${op.method} ${op.path}`));
  for (const path of [
    'get /v1/accounts/{id}/tiktok/creator-info',
    'get /v1/accounts/{id}/tiktok/publishing-limit',
    'get /v1/accounts/{id}/tiktok/music',
    'get /v1/accounts/{id}/tiktok/videos',
    'get /v1/accounts/{id}/tiktok/videos/{videoId}',
    'get /v1/accounts/{id}/tiktok/publish-status/{publishId}',
    'get /v1/accounts/{id}/tiktok/audience',
    'get /v1/accounts/{id}/tiktok/comments',
  ]) assert.ok(paths.has(path), path);
});

test('opsi privasi dan AI TikTok divalidasi', () => {
  const out = normalizePostInput({ content: 'x', targets: [{ account_id: 'tt1',
    options: { privacy_level: 'SELF_ONLY', is_aigc: true, description: 'caption panjang' } }] });
  assert.equal(out.target_options.tt1.privacy_level, 'SELF_ONLY');
  assert.equal(out.target_options.tt1.is_aigc, true);
  assert.throws(() => normalizePostInput({ targets: [{ account_id: 'tt1', options: { privacy_level: 'PUBLIC' } }] }));
});
