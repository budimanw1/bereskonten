// Model konten post multi-media BeresKonten.
// Urutan media dipertahankan persis seperti masukan pengguna. Media per
// target dan opsi platform disimpan terpisah agar satu post dapat memakai
// carousel berbeda di tiap akun tanpa mengubah media bawaan post.
import { validatePublicHttpsUrl } from './http-security.js';
import { validateWaveContent } from './meta-youtube-wave.js';

export const MAX_POST_MEDIA = 35;
export const MAX_NON_TIKTOK_MEDIA = 10;
export const MAX_THREAD_PARTS = 25;

const MULTI_MEDIA_PLATFORMS = new Set(['facebook', 'instagram', 'threads', 'tiktok', 'linkedin', 'x', 'telegram', 'discord']);
const THREAD_PLATFORMS = new Set(['threads', 'x', 'discord']);
// Batas media dan panjang teks resmi per platform gelombang X/Telegram/Discord.
// X: maksimal 4 media (1 video/GIF atau sampai 4 foto), teks standar 280.
// Telegram: album 2-10, pesan 4096, caption 1024. Discord: 10 attachment, 2000.
export const PLATFORM_MEDIA_LIMITS = { x: 4, telegram: 10, discord: 10 };
export const PLATFORM_TEXT_LIMITS = { x: 280, telegram: 4096, discord: 2000, threads: 500 };
const OPTION_PLATFORMS = {
  title: new Set(['youtube', 'pinterest', 'linkedin', 'tiktok', 'facebook']),
  link_url: new Set(['facebook', 'pinterest', 'threads', 'linkedin']),
  alt_text: new Set(['linkedin', 'instagram', 'threads', 'pinterest', 'x', 'discord']),
  format: new Set(['instagram', 'facebook']),
  share_to_feed: new Set(['instagram']),
  cover_url: new Set(['instagram']),
  thumb_offset_ms: new Set(['instagram']),
  poll_options: new Set(['threads']),
  reply_control: new Set(['threads']),
  topic_tag: new Set(['threads']),
  quote_post_id: new Set(['threads']),
  reply_to_id: new Set(['threads', 'x', 'telegram', 'discord']),
  is_made_with_ai: new Set(['threads']),
  parse_mode: new Set(['telegram']),
  disable_notification: new Set(['telegram']),
  protect_content: new Set(['telegram']),
  message_thread_id: new Set(['telegram']),
  embed_title: new Set(['discord']),
  embed_description: new Set(['discord']),
  embed_url: new Set(['discord']),
  embed_color: new Set(['discord']),
  embed_image_url: new Set(['discord']),
  thread_name: new Set(['discord']),
  applied_tags: new Set(['discord']),
  board_id: new Set(['pinterest']),
  visibility: new Set(['linkedin']),
  cover_image_url: new Set(['pinterest', 'linkedin']),
  privacy: new Set(['youtube']),
  made_for_kids: new Set(['youtube']),
  disable_duet: new Set(['tiktok']),
  disable_stitch: new Set(['tiktok']),
  disable_comment: new Set(['tiktok']),
  media_type: new Set(['tiktok', 'pinterest', 'linkedin']),
  auto_add_music: new Set(['tiktok']),
  brand_content_toggle: new Set(['tiktok']),
  brand_organic_toggle: new Set(['tiktok']),
  video_cover_timestamp_ms: new Set(['tiktok']),
  post_mode: new Set(['tiktok']),
  privacy_level: new Set(['tiktok']),
  is_aigc: new Set(['tiktok']),
  description: new Set(['tiktok', 'youtube', 'linkedin', 'pinterest']),
  music_usage_confirmed: new Set(['tiktok']),
  photo_cover_index: new Set(['tiktok']),
};

function fail(message) {
  return Object.assign(new Error(message), { status: 422, code: 'unsupported_post_content' });
}
function parseJson(value, fallback) {
  try {
    const parsed = JSON.parse(value || '');
    return parsed ?? fallback;
  } catch { return fallback; }
}
function cleanUrl(value) {
  if (typeof value !== 'string' || !value.trim()) throw fail('URL media wajib HTTPS publik yang valid.');
  try { return validatePublicHttpsUrl(value.trim()).toString(); }
  catch { throw fail('URL media wajib HTTPS publik yang valid.'); }
}
export function normalizeMediaItems(items) {
  if (items === undefined || items === null) return [];
  if (!Array.isArray(items) || items.length > MAX_POST_MEDIA) {
    throw fail(`Media maksimal ${MAX_POST_MEDIA} item per target.`);
  }
  return items.map((item) => {
    if (typeof item === 'string') return { url: cleanUrl(item) };
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw fail('Item media tidak valid.');
    const out = { url: cleanUrl(item.url) };
    if (item.id) out.id = String(item.id).slice(0, 128);
    if (item.type) out.type = String(item.type).slice(0, 32);
    if (item.alt_text) out.alt_text = String(item.alt_text).slice(0, 1000);
    return out;
  });
}
export function normalizeThreadParts(parts) {
  if (parts === undefined || parts === null) return [];
  if (!Array.isArray(parts) || parts.length > MAX_THREAD_PARTS) {
    throw fail(`Thread parts maksimal ${MAX_THREAD_PARTS} bagian.`);
  }
  return parts.map((part) => {
    if (typeof part === 'string') {
      const text = part.trim();
      if (!text) throw fail('Thread part tidak boleh kosong.');
      if (text.length > 2000) throw fail('Thread part maksimal 2000 karakter.');
      return { text, media_items: [] };
    }
    if (!part || typeof part !== 'object' || Array.isArray(part)) throw fail('Thread part tidak valid.');
    const text = typeof part.text === 'string' ? part.text.trim() : '';
    const media = normalizeMediaItems(part.media_items || part.media_urls || []);
    if (!text && !media.length) throw fail('Thread part wajib berisi teks atau media.');
    if (text.length > 2000) throw fail('Thread part maksimal 2000 karakter.');
    return { text, media_items: media };
  });
}
export function normalizeTargetOptions(options) {
  if (options === undefined || options === null) return {};
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw fail('Opsi platform tidak valid.');
  const out = {};
  for (const [destinationId, raw] of Object.entries(options)) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw fail('Opsi platform per target tidak valid.');
    const clean = {};
    for (const [key, value] of Object.entries(raw)) {
      if (!Object.hasOwn(OPTION_PLATFORMS, key)) throw fail(`Opsi platform ${key} belum didukung.`);
      if (key === 'link_url' || key === 'cover_url' || key === 'cover_image_url' || key === 'embed_url' || key === 'embed_image_url') clean[key] = cleanUrl(value);
      else if (key === 'visibility') {
        if (!['PUBLIC', 'CONNECTIONS'].includes(value)) throw fail('visibility LinkedIn harus PUBLIC atau CONNECTIONS.');
        clean[key] = value;
      } else if (key === 'poll_options') {
        if (!Array.isArray(value)) throw fail('poll_options Threads wajib array 2-4 opsi.');
        clean[key] = value.map((o) => String(o ?? '').trim());
      } else if (key === 'format') {
        if (!['feed', 'reels', 'story', 'video'].includes(value)) throw fail('format harus feed, reels, story, atau video.');
        clean[key] = value;
      } else if (key === 'reply_control') {
        if (!['everyone', 'accounts_you_follow', 'mentioned_only', 'parent_post_author_only', 'followers_only'].includes(value)) throw fail('reply_control Threads tidak valid.');
        clean[key] = value;
      } else if (key === 'topic_tag') {
        if (typeof value !== 'string' || !value.trim() || value.trim().length > 50 || /[.&]/.test(value)) throw fail('topic_tag Threads wajib 1-50 karakter tanpa titik dan &.');
        clean[key] = value.trim();
      } else if (key === 'thumb_offset_ms') {
        if (!Number.isInteger(value) || value < 0 || value > 3600000) throw fail('thumb_offset_ms tidak valid.');
        clean[key] = value;
      } else if (['disable_notification', 'protect_content'].includes(key)) {
        if (typeof value !== 'boolean') throw fail(`Opsi ${key} wajib boolean.`);
        clean[key] = value;
      } else if (key === 'parse_mode') {
        if (!['HTML', 'MarkdownV2'].includes(value)) throw fail('parse_mode Telegram harus HTML atau MarkdownV2.');
        clean[key] = value;
      } else if (key === 'message_thread_id') {
        if (!Number.isInteger(value) || value <= 0) throw fail('message_thread_id Telegram wajib bilangan positif.');
        clean[key] = value;
      } else if (key === 'embed_color') {
        if (!Number.isInteger(value) || value < 0 || value > 0xffffff) throw fail('embed_color Discord wajib bilangan 0-16777215.');
        clean[key] = value;
      } else if (key === 'applied_tags') {
        if (!Array.isArray(value) || value.length > 5 || value.some((v) => !/^\d{1,20}$/.test(String(v)))) {
          throw fail('applied_tags Discord wajib array maksimal 5 id tag numerik.');
        }
        clean[key] = value.map(String);
      } else if (key === 'reply_to_id') {
        if (!/^[-A-Za-z0-9_]{1,64}$/.test(String(value || ''))) throw fail('reply_to_id tidak valid.');
        clean[key] = String(value);
      } else if (key === 'made_for_kids' || key.startsWith('disable_') || ['auto_add_music','brand_content_toggle','brand_organic_toggle','is_aigc','music_usage_confirmed','share_to_feed','is_made_with_ai'].includes(key)) {
        if (typeof value !== 'boolean') throw fail(`Opsi ${key} wajib boolean.`);
        clean[key] = value;
      } else if (key === 'photo_cover_index') {
        if (!Number.isInteger(value) || value < 0 || value > 34) throw fail('photo_cover_index TikTok wajib bilangan 0-34.');
        clean[key] = value;
      } else if (key === 'video_cover_timestamp_ms') {
        if (!Number.isInteger(value) || value < 0 || value > 3600000) throw fail('video_cover_timestamp_ms tidak valid.');
        clean[key] = value;
      } else if (key === 'media_type') {
        if (!['photo', 'video', 'article', 'link'].includes(value)) throw fail('media_type harus photo, video, article, atau link.');
        clean[key] = value;
      } else if (key === 'post_mode') {
        if (!['DIRECT_POST', 'MEDIA_UPLOAD'].includes(value)) throw fail('post_mode TikTok tidak valid.');
        clean[key] = value;
      } else if (key === 'privacy_level') {
        if (!['PUBLIC_TO_EVERYONE','MUTUAL_FOLLOW_FRIENDS','FOLLOWER_OF_CREATOR','SELF_ONLY'].includes(value)) throw fail('privacy_level TikTok tidak valid.');
        clean[key] = value;
      } else if (key === 'privacy') {
        if (!['public', 'unlisted', 'private'].includes(value)) throw fail('Privasi YouTube tidak valid.');
        clean[key] = value;
      } else {
        if (typeof value !== 'string' || !value.trim()) throw fail(`Opsi ${key} wajib teks.`);
        const max = key === 'alt_text' ? 1000 : key === 'description' ? 5000 : key === 'title' ? 2200 : key === 'embed_title' ? 256 : key === 'embed_description' ? 4096 : key === 'thread_name' ? 100 : 300;
        if (value.trim().length > max) throw fail(`Opsi ${key} maksimal ${max} karakter.`);
        clean[key] = value.trim();
      }
    }
    if (Object.keys(clean).length) out[String(destinationId)] = clean;
  }
  return out;
}
export function normalizeTargetMedia(targetMedia) {
  if (targetMedia === undefined || targetMedia === null) return {};
  if (!targetMedia || typeof targetMedia !== 'object' || Array.isArray(targetMedia)) {
    throw fail('Media per target tidak valid.');
  }
  const out = {};
  for (const [destinationId, items] of Object.entries(targetMedia)) {
    const clean = normalizeMediaItems(items);
    if (clean.length) out[String(destinationId)] = clean;
  }
  return out;
}
export function validatePostContentForDestinations({ mediaItems = [], targetMedia = {}, threadParts = [], targetOptions = {} }, destinations = []) {
  for (const destination of destinations) {
    const platform = destination.platform;
    const media = targetMedia[destination.id] || mediaItems;
    if (platform !== 'tiktok' && media.length > MAX_NON_TIKTOK_MEDIA) {
      throw fail(`Platform ${platform} menerima maksimal ${MAX_NON_TIKTOK_MEDIA} media per target.`);
    }
    if (media.length > 1 && !MULTI_MEDIA_PLATFORMS.has(platform)) {
      throw fail(`Platform ${platform} belum mendukung multi-media; gunakan satu media untuk target itu.`);
    }
    const mediaLimit = PLATFORM_MEDIA_LIMITS[platform];
    if (mediaLimit && media.length > mediaLimit) {
      throw fail(`Platform ${platform} menerima maksimal ${mediaLimit} media per post.`);
    }
    if (threadParts.length && !THREAD_PLATFORMS.has(platform)) {
      throw fail(`Thread parts hanya didukung Threads, X, dan Discord, bukan ${platform}.`);
    }
    const textLimit = PLATFORM_TEXT_LIMITS[platform];
    if (textLimit) {
      for (const part of threadParts) {
        if ((part.text || '').length > textLimit) {
          throw fail(`Thread part untuk ${platform} maksimal ${textLimit} karakter.`);
        }
        if (mediaLimit && (part.media_items || []).length > mediaLimit) {
          throw fail(`Thread part untuk ${platform} menerima maksimal ${mediaLimit} media.`);
        }
      }
    }
    for (const key of Object.keys(targetOptions[destination.id] || {})) {
      if (!OPTION_PLATFORMS[key]?.has(platform)) {
        throw fail(`Opsi ${key} belum didukung untuk platform ${platform}.`);
      }
    }
    if (['instagram', 'facebook', 'threads', 'youtube'].includes(platform)) {
      const opts = targetOptions[destination.id] || {};
      if (media.length || opts.format || opts.poll_options || platform !== 'instagram') validateWaveContent(platform, media, opts);
    }
    const opts = targetOptions[destination.id] || {};
    if (platform === 'tiktok' && opts.media_type && !['photo', 'video'].includes(opts.media_type)) throw fail('media_type TikTok harus photo atau video.');
    if (platform === 'pinterest') {
      if (opts.media_type && !['photo', 'video'].includes(opts.media_type)) throw fail('media_type Pinterest harus photo atau video.');
      if (opts.alt_text && opts.alt_text.length > 500) throw fail('alt_text Pinterest maksimal 500 karakter.');
      if (media.length > 1) throw fail('Pin Pinterest memakai satu media per target.');
      if (opts.board_id && destination.chat_id && !String(destination.chat_id).startsWith('account:') && String(opts.board_id) !== String(destination.chat_id)) throw fail('board_id Pinterest wajib sama dengan board destination yang tersinkron.');
    }
    if (platform === 'linkedin' && opts.media_type && !['photo', 'video', 'article', 'link'].includes(opts.media_type)) throw fail('media_type LinkedIn harus photo, video, article, atau link.');
  }
}
export function storedPostContent(row) {
  const mediaItems = normalizeMediaItems(parseJson(row?.media_items, []));
  if (!mediaItems.length && row?.media_url) mediaItems.push({ url: row.media_url });
  return {
    media_items: mediaItems,
    target_media: normalizeTargetMedia(parseJson(row?.target_media, {})),
    thread_parts: normalizeThreadParts(parseJson(row?.thread_parts, [])),
    target_options: normalizeTargetOptions(parseJson(row?.target_options, {})),
  };
}
export function effectivePostContent(row, destinationId) {
  const content = storedPostContent(row);
  const media = content.target_media[destinationId] || content.media_items;
  return {
    ...content,
    media_items: media,
    media_url: media[0]?.url || null,
    options: content.target_options[destinationId] || {},
  };
}
