import * as accountsDB from '../../db/accounts.js';
import { platformError, graphCall } from './http.js';

export async function sendTikTok(env, post, text) {
  let token = env.TIKTOK_ACCESS_TOKEN;
  if (!token) {
    const conn = await accountsDB.latestTikTokToken(env.DB).catch(() => null);
    token = conn?.access_token;
  }
  if (!token) {
    const err = new Error('TikTok belum disambungkan, buka /auth/tiktok/start untuk otorisasi');
    err.code = 'needs_reauth';
    throw err;
  }
  if (!post.media_url) throw platformError('TikTok foto butuh media_url publik', 400);
  // Belum lolos audit TikTok: Direct Post terkunci SELF_ONLY. Setelah audit, set TIKTOK_PRIVACY_LEVEL=PUBLIC_TO_EVERYONE.
  const result = await graphCall('https://open.tiktokapis.com/v2/post/publish/content/init/', token, {
    post_info: {
      title: text.slice(0, 2200),
      privacy_level: env.TIKTOK_PRIVACY_LEVEL || 'SELF_ONLY',
      disable_comment: false,
      auto_add_music: true,
    },
    source_info: { source: 'PULL_FROM_URL', photo_cover_index: 0, photo_images: [post.media_url] },
    post_mode: post.post_mode || 'DIRECT_POST',
    media_type: 'PHOTO',
  });
  if (result.error?.code && result.error.code !== 'ok') throw platformError(result.error.message || 'TikTok menolak posting', 400);
  return { provider_message_id: String(result.data?.publish_id || '') };
}
