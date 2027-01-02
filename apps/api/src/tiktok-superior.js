// TikTok enhancements built only from official Display API fields.
// No creator catalogue, audience activity, or quota is invented here.

const numberOrNull = (value) => Number.isFinite(Number(value)) ? Number(value) : null;
const isoFromSeconds = (value) => {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toISOString() : null;
};

export function normalizeTikTokPlatformPost(video, destination, known = new Map()) {
  const platformPostId = String(video?.id || '');
  const delivery = known.get(platformPostId) || null;
  const views = numberOrNull(video?.view_count);
  const likes = numberOrNull(video?.like_count);
  const comments = numberOrNull(video?.comment_count);
  const shares = numberOrNull(video?.share_count);
  const engagements = [likes, comments, shares].every((value) => value !== null)
    ? likes + comments + shares : null;
  return {
    id: `tiktok:${destination.id}:${platformPostId}`,
    platform: 'tiktok',
    account_id: destination.id,
    destination_id: destination.id,
    workspace_id: destination.workspace_id ?? null,
    platform_post_id: platformPostId,
    source: delivery ? 'bereskonten' : 'external',
    external: !delivery,
    bereskonten_post_id: delivery?.post_id || null,
    delivery_id: delivery?.delivery_id || null,
    title: video?.title || null,
    description: video?.video_description || null,
    published_at: isoFromSeconds(video?.create_time),
    create_time: numberOrNull(video?.create_time),
    duration_seconds: numberOrNull(video?.duration),
    share_url: video?.share_url || null,
    embed_link: video?.embed_link || null,
    media: {
      type: 'video',
      cover_image_url: video?.cover_image_url || null,
      // Display API does not return the original media file or carousel items.
      original_media_available: false,
    },
    metrics: {
      views, likes, comments, shares, engagements,
      engagement_rate: views > 0 && engagements !== null ? engagements / views : null,
    },
  };
}

export function mergeTikTokPlatformPosts(pages) {
  const byId = new Map();
  for (const page of pages) {
    for (const post of page.data || []) {
      const previous = byId.get(post.id);
      if (!previous || String(post.published_at || '') > String(previous.published_at || '')) byId.set(post.id, post);
    }
  }
  return [...byId.values()].sort((a, b) =>
    String(b.published_at || '').localeCompare(String(a.published_at || '')) || b.id.localeCompare(a.id));
}

function localParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, weekday: 'short', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value;
  const days = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { day: days[get('weekday')], hour: Number(get('hour')) % 24 };
}

export function tikTokBestTimes(videos, { timezone = 'Asia/Jakarta', now = Date.now(), days = 90 } = {}) {
  try { new Intl.DateTimeFormat('id-ID', { timeZone: timezone }); }
  catch {
    throw Object.assign(new Error('Zona waktu tidak dikenal.'), { status: 400, code: 'invalid_timezone' });
  }
  const windowDays = Math.min(Math.max(Number(days) || 90, 7), 365);
  const cutoff = now - windowDays * 86400000;
  const rows = (videos || []).map((video) => {
    const at = Number(video.create_time) * 1000;
    const views = numberOrNull(video.view_count);
    const engagements = [video.like_count, video.comment_count, video.share_count]
      .reduce((sum, value) => sum + (numberOrNull(value) || 0), 0);
    return { at, views, engagements };
  }).filter((row) => Number.isFinite(row.at) && row.at >= cutoff && row.at <= now && row.views !== null);
  const maxViews = Math.max(1, ...rows.map((row) => row.views));
  const maxEngagements = Math.max(1, ...rows.map((row) => row.engagements));
  const buckets = new Map();
  for (const row of rows) {
    const { day, hour } = localParts(new Date(row.at), timezone);
    const blockStart = Math.floor(hour / 2) * 2;
    const key = `${day}:${blockStart}`;
    const bucket = buckets.get(key) || {
      day_of_week: day, start_hour: blockStart, end_hour: blockStart + 2,
      posts: 0, views: 0, engagements: 0, score_total: 0,
    };
    bucket.posts += 1;
    bucket.views += row.views;
    bucket.engagements += row.engagements;
    // Log scaling stops one viral post from owning the recommendation.
    bucket.score_total += 0.65 * Math.log1p(row.views) / Math.log1p(maxViews)
      + 0.35 * Math.log1p(row.engagements) / Math.log1p(maxEngagements);
    buckets.set(key, bucket);
  }
  const ranked = [...buckets.values()].map((bucket) => {
    const averageScore = bucket.score_total / bucket.posts;
    const confidence = bucket.posts >= 8 ? 'high' : bucket.posts >= 4 ? 'medium' : 'low';
    return {
      day_of_week: bucket.day_of_week,
      start_hour: bucket.start_hour,
      end_hour: bucket.end_hour,
      time: `${String(bucket.start_hour).padStart(2, '0')}:00`,
      score: Math.round(averageScore * 1000) / 10,
      posts: bucket.posts,
      average_views: Math.round(bucket.views / bucket.posts),
      average_engagements: Math.round(bucket.engagements / bucket.posts),
      confidence,
      audience_share: null,
    };
  }).sort((a, b) => b.score - a.score || b.posts - a.posts).slice(0, 12);
  return {
    timezone,
    window_days: windowDays,
    sample_posts: rows.length,
    method: 'official_video_history_log_scaled_views_engagements',
    audience_activity_available: false,
    note: rows.length
      ? 'Skor berasal dari riwayat video resmi akun ini. Aktivitas follower tidak dibuka Display API, jadi audience_share tidak dikarang.'
      : 'Belum ada video resmi dalam rentang ini. Tidak ada rekomendasi yang dikarang.',
    data: ranked,
  };
}

export function tikTokCreatorLookupUnavailable(env = {}) {
  const configured = Boolean(env.TIKTOK_ONE_CLIENT_KEY && env.TIKTOK_ONE_CLIENT_SECRET);
  return {
    available: false,
    configured,
    access_required: 'TikTok One Creator Marketplace API',
    application_url: 'https://business-api.tiktok.com/portal/docs/accounts-api-overview/v1.3',
    note: configured
      ? 'Kredensial TikTok One terdeteksi, tetapi scope lookup kreator belum terverifikasi untuk aplikasi ini.'
      : 'Lookup kreator memerlukan persetujuan dan kredensial TikTok One terpisah. BeresKonten tidak mengarang data kreator dari Display API.',
    prohibited_use: 'Jangan memakai data akun untuk program affiliate, discovery, atau ranking kreator sendiri di luar TikTok One.',
  };
}
