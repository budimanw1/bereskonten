import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTikTokPlatformPost, mergeTikTokPlatformPosts,
  tikTokBestTimes, tikTokCreatorLookupUnavailable,
} from '../apps/api/src/tiktok-superior.js';

const destination = { id: 'dest-1', workspace_id: 'ws-1' };
const video = {
  id: '123', title: 'Video', create_time: 1767225600, duration: 30,
  view_count: 1000, like_count: 80, comment_count: 10, share_count: 10,
  share_url: 'https://www.tiktok.com/@x/video/123', cover_image_url: 'https://example.com/c.jpg',
};

test('platform post marks external and BeresKonten origin without inventing media', () => {
  const external = normalizeTikTokPlatformPost(video, destination);
  assert.equal(external.external, true);
  assert.equal(external.metrics.engagement_rate, 0.1);
  assert.equal(external.media.original_media_available, false);
  const known = new Map([['123', { post_id: 'post-1', delivery_id: 'delivery-1' }]]);
  const ours = normalizeTikTokPlatformPost(video, destination, known);
  assert.equal(ours.source, 'bereskonten');
  assert.equal(ours.bereskonten_post_id, 'post-1');
});

test('platform posts dedupe and sort newest first', () => {
  const first = normalizeTikTokPlatformPost(video, destination);
  const second = normalizeTikTokPlatformPost({ ...video, id: '124', create_time: video.create_time + 60 }, destination);
  assert.deepEqual(mergeTikTokPlatformPosts([{ data: [first, second] }, { data: [first] }]).map((row) => row.platform_post_id), ['124', '123']);
});

test('best times use official history, confidence, and no invented audience share', () => {
  const now = Date.UTC(2027, 0, 2);
  const videos = Array.from({ length: 8 }, (_, index) => ({
    create_time: Math.floor((now - (index + 1) * 7 * 86400000) / 1000),
    view_count: 1000 + index, like_count: 100, comment_count: 10, share_count: 5,
  }));
  const result = tikTokBestTimes(videos, { timezone: 'Asia/Jakarta', now });
  assert.equal(result.sample_posts, 8);
  assert.equal(result.data[0].confidence, 'high');
  assert.equal(result.data[0].audience_share, null);
  assert.equal(result.audience_activity_available, false);
});

test('creator lookup stays honest until TikTok One access exists', () => {
  const result = tikTokCreatorLookupUnavailable({});
  assert.equal(result.available, false);
  assert.match(result.note, /TikTok One/);
  assert.match(result.prohibited_use, /ranking/);
});
