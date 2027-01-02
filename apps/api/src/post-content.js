// Model konten post multi-media BeresKonten.
// Urutan media dipertahankan persis seperti masukan pengguna. Media per
// target dan opsi platform disimpan terpisah agar satu post dapat memakai
// carousel berbeda di tiap akun tanpa mengubah media bawaan post.
import { validatePublicHttpsUrl } from './http-security.js';

export const MAX_POST_MEDIA = 35;
export const MAX_NON_TIKTOK_MEDIA = 10;
export const MAX_THREAD_PARTS = 25;

const MULTI_MEDIA_PLATFORMS = new Set(['facebook', 'instagram', 'threads', 'tiktok', 'linkedin']);
const THREAD_PLATFORMS = new Set(['threads']);
const OPTION_PLATFORMS = {
  title: new Set(['youtube', 'pinterest', 'linkedin', 'tiktok']),
  link_url: new Set(['facebook', 'pinterest']),
  alt_text: new Set(['linkedin', 'instagram']),
  board_id: new Set(['pinterest']),
  privacy: new Set(['youtube']),
  made_for_kids: new Set(['youtube']),
  disable_duet: new Set(['tiktok']),
  disable_stitch: new Set(['tiktok']),
  disable_comment: new Set(['tiktok']),
  media_type: new Set(['tiktok']),
  auto_add_music: new Set(['tiktok']),
  brand_content_toggle: new Set(['tiktok']),
  brand_organic_toggle: new Set(['tiktok']),
  video_cover_timestamp_ms: new Set(['tiktok']),
  post_mode: new Set(['tiktok']),
  privacy_level: new Set(['tiktok']),
  is_aigc: new Set(['tiktok']),
  description: new Set(['tiktok']),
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
      return { text: text.slice(0, 500), media_items: [] };
    }
    if (!part || typeof part !== 'object' || Array.isArray(part)) throw fail('Thread part tidak valid.');
    const text = typeof part.text === 'string' ? part.text.trim() : '';
    const media = normalizeMediaItems(part.media_items || part.media_urls || []);
    if (!text && !media.length) throw fail('Thread part wajib berisi teks atau media.');
    return { text: text.slice(0, 500), media_items: media };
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
      if (key === 'link_url') clean[key] = cleanUrl(value);
      else if (key === 'made_for_kids' || key.startsWith('disable_') || ['auto_add_music','brand_content_toggle','brand_organic_toggle','is_aigc','music_usage_confirmed'].includes(key)) {
        if (typeof value !== 'boolean') throw fail(`Opsi ${key} wajib boolean.`);
        clean[key] = value;
      } else if (key === 'photo_cover_index') {
        if (!Number.isInteger(value) || value < 0 || value > 34) throw fail('photo_cover_index TikTok wajib bilangan 0-34.');
        clean[key] = value;
      } else if (key === 'video_cover_timestamp_ms') {
        if (!Number.isInteger(value) || value < 0 || value > 3600000) throw fail('video_cover_timestamp_ms tidak valid.');
        clean[key] = value;
      } else if (key === 'media_type') {
        if (!['photo', 'video'].includes(value)) throw fail('media_type TikTok harus photo atau video.');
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
        const max = key === 'alt_text' ? 1000 : key === 'description' ? 4000 : key === 'title' ? 2200 : 300;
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
    if (threadParts.length && !THREAD_PLATFORMS.has(platform)) {
      throw fail(`Thread parts saat ini hanya didukung Threads, bukan ${platform}.`);
    }
    for (const key of Object.keys(targetOptions[destination.id] || {})) {
      if (!OPTION_PLATFORMS[key]?.has(platform)) {
        throw fail(`Opsi ${key} belum didukung untuk platform ${platform}.`);
      }
    }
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
