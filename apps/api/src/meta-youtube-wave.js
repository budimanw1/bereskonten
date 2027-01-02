// Gelombang Instagram/Facebook/Threads/YouTube.
// Hanya bentuk payload/field API resmi platform. Tidak ada scraping,
// data karangan, atau klaim izin: pemanggil tetap memakai token akun
// terhubung dan platform yang menolak akan dilaporkan apa adanya.

export const WAVE_PLATFORMS = ['instagram', 'facebook', 'threads', 'youtube'];

const fail = (message) => Object.assign(new Error(message),
  { status: 422, code: 'unsupported_post_content' });

export function mediaKind(item) {
  const type = String(item?.type || '').toLowerCase();
  if (type.startsWith('video') || type === 'reels' || type === 'reel') return 'video';
  if (type.startsWith('image') || type === 'photo') return 'image';
  if (type.startsWith('audio')) return 'audio';
  const path = (() => {
    try { return new URL(String(item?.url || '')).pathname.toLowerCase(); }
    catch { return String(item?.url || '').toLowerCase().split('?')[0]; }
  })();
  if (/\.(mp4|mov|m4v|webm)$/.test(path)) return 'video';
  if (/\.(jpe?g|png|webp|gif)$/.test(path)) return 'image';
  if (/\.(mp3|m4a|aac|ogg|wav)$/.test(path)) return 'audio';
  return null;
}
// Media tanpa type/ekstensi yang dikenal diperlakukan sebagai foto pada
// format feed/carousel lama; format yang menuntut video menolaknya agar
// video tidak terkirim ke endpoint foto secara diam-diam.
const kindOrImage = (item) => mediaKind(item) || 'image';

export function validateWaveContent(platform, media = [], options = {}) {
  if (!WAVE_PLATFORMS.includes(platform)) return;
  const kinds = media.map(kindOrImage);
  const format = options.format || null;
  if (platform === 'youtube') {
    if (media.length > 1) throw fail('YouTube menerima satu video per post.');
    if (media.length && mediaKind(media[0]) === 'image') {
      throw fail('YouTube butuh file video, bukan foto.');
    }
    return;
  }
  if (kinds.includes('audio')) throw fail(`Platform ${platform} tidak menerima file audio sebagai media post.`);
  if (platform === 'instagram') {
    if (!media.length) throw fail('Instagram butuh minimal satu foto atau video.');
    if (format === 'story' && media.length !== 1) throw fail('Story Instagram menerima tepat satu foto atau video.');
    if (format === 'reels' && (media.length !== 1 || kinds[0] !== 'video')) {
      throw fail('Reels Instagram menerima tepat satu video.');
    }
    if (format === 'feed' && media.length === 1 && kinds[0] === 'video') {
      throw fail('Video tunggal Instagram terbit sebagai Reels; pilih format reels.');
    }
    if (options.share_to_feed !== undefined && format !== 'reels'
        && !(media.length === 1 && kinds[0] === 'video')) {
      throw fail('share_to_feed hanya untuk Reels Instagram.');
    }
    return;
  }
  if (platform === 'facebook') {
    if (format === 'story') throw fail('Story Fanspage tidak dibuka API resmi yang terhubung.');
    if ((format === 'reels' || format === 'video')
        && (media.length !== 1 || kinds[0] !== 'video')) {
      throw fail(`Format ${format} Facebook menerima tepat satu video.`);
    }
    if (media.length > 1 && kinds.includes('video')) {
      throw fail('Facebook tidak menerima carousel campuran foto/video lewat API resmi; kirim satu video atau beberapa foto.');
    }
    if (options.link_url && media.length) {
      throw fail('Post link Facebook tidak digabung media; pilih link saja atau media saja agar tidak ada yang terbuang diam-diam.');
    }
    return;
  }
  // threads
  if (format && format !== 'feed') throw fail(`Format ${format} tidak tersedia untuk Threads.`);
  const poll = options.poll_options;
  if (poll !== undefined) {
    if (!Array.isArray(poll) || poll.length < 2 || poll.length > 4
        || poll.some((o) => typeof o !== 'string' || !o.trim() || o.trim().length > 25)) {
      throw fail('Poll Threads wajib 2-4 opsi, masing-masing 1-25 karakter.');
    }
    if (media.length) throw fail('Poll Threads hanya untuk post teks tanpa media.');
    if (options.link_url) throw fail('Poll Threads tidak digabung link_attachment.');
  }
  if (options.link_url && media.length) throw fail('link_attachment Threads hanya untuk post teks tanpa media.');
  if (options.quote_post_id && options.reply_to_id) {
    throw fail('Threads tidak menerima quote_post_id dan reply_to_id bersamaan.');
  }
}

export function instagramPlan(media, text, options = {}) {
  validateWaveContent('instagram', media, options);
  const caption = text ? { caption: text } : {};
  if (options.format === 'story') {
    const item = media[0];
    return { childPayloads: [], parentPayload: {
      media_type: 'STORIES',
      ...(kindOrImage(item) === 'video' ? { video_url: item.url } : { image_url: item.url }),
    } };
  }
  if (media.length > 1) {
    return {
      childPayloads: media.map((item) => kindOrImage(item) === 'video'
        ? { media_type: 'VIDEO', video_url: item.url, is_carousel_item: true }
        : { image_url: item.url, is_carousel_item: true,
            ...(item.alt_text ? { alt_text: item.alt_text } : {}) }),
      parentPayload: { media_type: 'CAROUSEL', ...caption },
    };
  }
  const item = media[0];
  if (kindOrImage(item) === 'video') {
    return { childPayloads: [], parentPayload: {
      media_type: 'REELS', video_url: item.url, ...caption,
      ...(options.share_to_feed !== undefined ? { share_to_feed: options.share_to_feed } : {}),
      ...(options.cover_url ? { cover_url: options.cover_url } : {}),
      ...(options.thumb_offset_ms !== undefined && !options.cover_url
        ? { thumb_offset: options.thumb_offset_ms } : {}),
    } };
  }
  return { childPayloads: [], parentPayload: {
    image_url: item.url, ...caption,
    ...(options.alt_text || item.alt_text ? { alt_text: options.alt_text || item.alt_text } : {}),
  } };
}

export function facebookPlan(media, text, options = {}) {
  validateWaveContent('facebook', media, options);
  const link = options.link_url || null;
  if (!media.length) {
    return { kind: 'feed', payload: { message: text, ...(link ? { link } : {}) } };
  }
  if (media.length > 1) return { kind: 'photos', items: media, payload: { message: text } };
  const item = media[0];
  if (kindOrImage(item) === 'video') {
    return options.format === 'reels'
      ? { kind: 'reels', item, payload: { description: text,
          ...(options.title ? { title: options.title } : {}) } }
      : { kind: 'video', item, payload: { file_url: item.url, description: text,
          ...(options.title ? { title: options.title } : {}) } };
  }
  return { kind: 'photo', item, payload: { url: item.url, caption: text } };
}

export function threadsPlan(media, text, options = {}, replyToId = null) {
  validateWaveContent('threads', media, options);
  const root = {
    ...(text ? { text } : {}),
    ...(replyToId || options.reply_to_id ? { reply_to_id: replyToId || options.reply_to_id } : {}),
    ...(options.quote_post_id && !replyToId ? { quote_post_id: options.quote_post_id } : {}),
    ...(options.reply_control ? { reply_control: options.reply_control } : {}),
    ...(options.topic_tag ? { topic_tag: options.topic_tag } : {}),
    ...(options.is_made_with_ai !== undefined ? { is_made_with_ai: options.is_made_with_ai } : {}),
  };
  if (!media.length) {
    const poll = options.poll_options;
    return { childPayloads: [], parentPayload: {
      media_type: 'TEXT', ...root,
      ...(poll ? { poll_attachment: Object.fromEntries(
        poll.map((o, i) => [`option_${'abcd'[i]}`, o.trim()])) } : {}),
      ...(options.link_url ? { link_attachment: options.link_url } : {}),
    } };
  }
  const child = (item) => kindOrImage(item) === 'video'
    ? { media_type: 'VIDEO', video_url: item.url,
        ...(item.alt_text ? { alt_text: item.alt_text } : {}) }
    : { media_type: 'IMAGE', image_url: item.url,
        ...(item.alt_text ? { alt_text: item.alt_text } : {}) };
  if (media.length > 1) {
    return {
      childPayloads: media.map((item) => ({ ...child(item), is_carousel_item: true })),
      parentPayload: { media_type: 'CAROUSEL', ...root },
    };
  }
  return { childPayloads: [], parentPayload: {
    ...child(media[0]), ...root,
    ...(options.alt_text ? { alt_text: options.alt_text } : {}),
  } };
}

// ---- Normalisasi post platform (history/posts/platform-posts) ----
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v))
  ? null : Number(v));
const summaryCount = (v) => num(v?.summary?.total_count ?? v?.count ?? v);

export function normalizeWavePost(platform, row, destination, known = new Map()) {
  const platformPostId = String(row?.id || row?.video_id || '');
  const delivery = known.get(platformPostId) || null;
  let title = null; let description = null; let publishedAt = null;
  let shareUrl = null; let media = { type: null, url: null, thumbnail_url: null, children: [] };
  let views = null; let likes = null; let comments = null; let shares = null;
  if (platform === 'instagram') {
    description = row.caption ?? null;
    publishedAt = row.timestamp || null;
    shareUrl = row.permalink || null;
    likes = num(row.like_count); comments = num(row.comments_count);
    const children = (row.children?.data || []).map((c) => ({
      id: c.id || null, type: String(c.media_type || '').toLowerCase() || null,
      url: c.media_url || null, thumbnail_url: c.thumbnail_url || null,
    }));
    media = {
      type: String(row.media_product_type || row.media_type || '').toLowerCase() || null,
      url: row.media_url || null, thumbnail_url: row.thumbnail_url || null, children,
    };
  } else if (platform === 'facebook') {
    description = row.message ?? null;
    publishedAt = row.created_time || null;
    shareUrl = row.permalink_url || null;
    likes = summaryCount(row.likes); comments = summaryCount(row.comments);
    shares = summaryCount(row.shares);
    const att = row.attachments?.data?.[0];
    const insights = Object.fromEntries((row.insights?.data || [])
      .map((m) => [m.name, m.values?.[0]?.value]));
    views = num(insights.post_media_view);
    media = {
      type: att?.media_type ? String(att.media_type).toLowerCase() : null,
      url: att?.media?.source || null,
      thumbnail_url: row.full_picture || att?.media?.image?.src || null,
      children: (row.attachments?.data || []).flatMap((a) => a.subattachments?.data || [])
        .map((s) => ({ id: s.target?.id || null,
          type: s.media_type ? String(s.media_type).toLowerCase() : null,
          url: s.media?.source || null, thumbnail_url: s.media?.image?.src || null })),
    };
  } else if (platform === 'threads') {
    description = row.text ?? null;
    publishedAt = row.timestamp || null;
    shareUrl = row.permalink || null;
    media = {
      type: String(row.media_type || '').toLowerCase() || null,
      url: row.media_url || null, thumbnail_url: row.thumbnail_url || null,
      children: (row.children?.data || []).map((c) => ({
        id: c.id || null, type: String(c.media_type || '').toLowerCase() || null,
        url: c.media_url || null, thumbnail_url: c.thumbnail_url || null,
      })),
    };
  } else if (platform === 'youtube') {
    const snippet = row.snippet || {};
    title = snippet.title ?? row.title ?? null;
    description = snippet.description ?? null;
    publishedAt = snippet.publishedAt || row.published_at || null;
    shareUrl = platformPostId ? `https://www.youtube.com/watch?v=${platformPostId}` : null;
    views = num(row.statistics?.viewCount);
    likes = num(row.statistics?.likeCount);
    comments = num(row.statistics?.commentCount);
    media = {
      type: 'video', url: null,
      thumbnail_url: snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url
        || row.thumbnail_url || null,
      children: [],
      duration: row.contentDetails?.duration || null,
      privacy_status: row.status?.privacyStatus || null,
    };
  }
  const knownParts = [likes, comments, shares].filter((v) => v !== null);
  const engagements = knownParts.length ? knownParts.reduce((a, b) => a + b, 0) : null;
  return {
    id: `${platform}:${destination.id}:${platformPostId}`,
    platform,
    account_id: destination.id,
    destination_id: destination.id,
    workspace_id: destination.workspace_id ?? null,
    platform_post_id: platformPostId,
    source: delivery ? 'bereskonten' : 'external',
    external: !delivery,
    bereskonten_post_id: delivery?.post_id || null,
    delivery_id: delivery?.delivery_id || null,
    title, description,
    published_at: publishedAt && Number.isFinite(Date.parse(publishedAt))
      ? new Date(publishedAt).toISOString() : null,
    share_url: shareUrl,
    media: { ...media, original_media_available: Boolean(media.url) },
    metrics: {
      views, likes, comments, shares, engagements,
      engagement_rate: views > 0 && engagements !== null ? engagements / views : null,
    },
  };
}

export function mergeWavePosts(pages) {
  const byId = new Map();
  for (const page of pages) {
    for (const post of page.data || []) {
      if (!post?.id) continue;
      const prev = byId.get(post.id);
      if (!prev || String(post.published_at || '') > String(prev.published_at || '')) {
        byId.set(post.id, post);
      }
    }
  }
  return [...byId.values()].sort((a, b) =>
    String(b.published_at || '').localeCompare(String(a.published_at || ''))
    || b.id.localeCompare(a.id));
}

// Jam terbaik dari riwayat resmi akun sendiri; bukan aktivitas audiens.
export function bestTimesFromPosts(posts, { timezone = 'Asia/Jakarta', now = Date.now(), days = 90 } = {}) {
  try { new Intl.DateTimeFormat('id-ID', { timeZone: timezone }); }
  catch { throw Object.assign(new Error('Zona waktu tidak dikenal.'),
    { status: 400, code: 'invalid_timezone' }); }
  const windowDays = Math.min(Math.max(Number(days) || 90, 7), 365);
  const cutoff = now - windowDays * 86400000;
  const unique = [...new Map((posts || []).map((p, i) => [p?.id || `row:${i}`, p])).values()];
  const rows = unique.map((p) => {
    const at = Date.parse(p.published_at || '');
    const views = num(p.metrics?.views);
    const engagements = num(p.metrics?.engagements);
    const signal = views ?? engagements;
    const ageDays = Math.max(1, (now - at) / 86400000);
    return { at, views, engagements, perDay: signal === null ? null : signal / ageDays,
      signalKind: views !== null ? 'views' : 'engagements' };
  }).filter((r) => Number.isFinite(r.at) && r.at >= cutoff && r.at <= now && r.perDay !== null);
  const max = Math.max(1, ...rows.map((r) => r.perDay));
  const buckets = new Map();
  const fmt = new Intl.DateTimeFormat('en-US',
    { timeZone: timezone, weekday: 'short', hour: '2-digit', hourCycle: 'h23' });
  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  for (const row of rows) {
    const parts = Object.fromEntries(fmt.formatToParts(new Date(row.at))
      .map((p) => [p.type, p.value]));
    const day = dayMap[parts.weekday];
    const block = Math.floor((Number(parts.hour) % 24) / 2) * 2;
    const key = `${day}:${block}`;
    const bucket = buckets.get(key) || { day_of_week: day, start_hour: block,
      end_hour: block + 2, posts: 0, views: 0, engagements: 0, score_total: 0 };
    bucket.posts += 1;
    bucket.views += row.views || 0;
    bucket.engagements += row.engagements || 0;
    bucket.score_total += Math.log1p(row.perDay) / Math.log1p(max);
    buckets.set(key, bucket);
  }
  const data = [...buckets.values()].map((b) => ({
    day_of_week: b.day_of_week, start_hour: b.start_hour, end_hour: b.end_hour,
    time: `${String(b.start_hour).padStart(2, '0')}:00`,
    score: Math.round((b.score_total / b.posts) * 1000) / 10,
    posts: b.posts,
    average_views: Math.round(b.views / b.posts),
    average_engagements: Math.round(b.engagements / b.posts),
    confidence: b.posts >= 8 ? 'high' : b.posts >= 4 ? 'medium' : 'low',
    audience_share: null,
  })).sort((a, b) => b.score - a.score || b.posts - a.posts).slice(0, 12);
  return {
    timezone, window_days: windowDays, sample_posts: rows.length,
    signal: rows.some((r) => r.signalKind === 'views') ? 'views_per_day' : 'engagements_per_day',
    method: 'official_post_history_age_normalized_log_scaled_per_day',
    audience_activity_available: false,
    note: rows.length
      ? 'Skor dari riwayat post resmi akun ini; aktivitas audiens tidak dibuka API yang terhubung, audience_share tidak dikarang.'
      : 'Belum ada post resmi bermetrik dalam rentang ini. Tidak ada rekomendasi yang dikarang.',
    data,
  };
}

// YouTube tidak membuka sisa kuota; angka di bawah kuota bawaan proyek
// Google dan hitungan lokal berlabel, bukan sisa resmi.
export function youtubeQuotaInfo(localTodayUtc = null) {
  return {
    platform: 'youtube',
    remaining_available: false,
    note: 'YouTube tidak menyediakan API sisa kuota. Angka ini kuota bawaan proyek Google; pemakaian resmi hanya terlihat di Google Cloud Console > YouTube Data API v3 > Quotas.',
    default_buckets: {
      search_list_calls_per_day: 100,
      videos_insert_calls_per_day: 100,
      other_endpoints_units_per_day: 10000,
    },
    unit_costs: { 'videos.list': 1, 'channels.list': 1, 'playlistItems.list': 1,
      'commentThreads.list': 1, 'comments.insert': 50 },
    ...(localTodayUtc ? { local_today_utc: localTodayUtc,
      local_note: 'Hitungan delivery lokal BeresKonten hari ini UTC; bukan sisa kuota Google.' } : {}),
  };
}

export function publishingLimitShape(platform, raw, localTodayUtc = null) {
  const row = Array.isArray(raw) ? raw[0] : raw;
  return {
    platform,
    quota_usage: row?.quota_usage ?? null,
    config: row?.config ?? null,
    ...(localTodayUtc ? { local_today_utc: localTodayUtc,
      local_note: 'Hitungan delivery lokal BeresKonten hari ini UTC; bukan sisa kuota platform.' } : {}),
  };
}

// DM Meta resmi: teks atau satu lampiran URL publik. Reaksi memakai
// sender_action react/unreact dengan payload message_id.
export function dmMessagePayload({ text = null, attachment = null } = {}) {
  if (attachment) {
    const type = String(attachment.type || '').toLowerCase();
    if (!['image', 'video', 'audio', 'file'].includes(type) || !attachment.url) {
      throw fail('Lampiran DM wajib type image/video/audio/file dan url HTTPS publik.');
    }
    return { attachment: { type, payload: { url: attachment.url, is_reusable: false } } };
  }
  if (!text) throw fail('DM wajib berisi text atau attachment.');
  return { text };
}

export function dmReactionPayload(contactId, platformMessageId, reaction) {
  if (!contactId || !platformMessageId) throw fail('Reaksi DM butuh kontak dan id pesan platform.');
  return {
    recipient: { id: contactId },
    sender_action: reaction ? 'react' : 'unreact',
    payload: { message_id: platformMessageId, ...(reaction ? { reaction } : {}) },
  };
}
