// Riwayat/best-times LinkedIn & Pinterest dari bacaan API resmi saja.
// Tidak ada aktivitas audiens, kuota, atau metrik yang dikarang: bidang
// yang tidak diberikan platform tetap null dan disebut apa adanya.

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export function normalizePlatformPost(platform, raw, destination, known = new Map()) {
  const platformPostId = String(raw?.id || '');
  const delivery = known.get(platformPostId) || null;
  const likes = num(raw?.likes);
  const comments = num(raw?.comments);
  const shares = num(raw?.shares);
  const saves = num(raw?.saves);
  const views = num(raw?.views);
  const parts = [likes, comments, shares, saves].filter((v) => v !== null);
  const engagements = parts.length ? parts.reduce((a, b) => a + b, 0) : null;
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
    title: raw?.title || null,
    description: raw?.description || raw?.text || null,
    text: raw?.text || raw?.description || null,
    published_at: raw?.created_at || raw?.published_at || null,
    share_url: raw?.share_url || raw?.link || null,
    link: raw?.link || null,
    board_id: raw?.board_id || null,
    author: raw?.author || null,
    visibility: raw?.visibility || null,
    lifecycle_state: raw?.lifecycle_state || null,
    media: raw?.media ? { ...raw.media, url: raw.media.url ?? null,
      cover_image_url: raw.media.cover_image_url ?? raw.media.url ?? null,
      original_media_available: raw.media.original_media_available ?? Boolean(raw.media.url) } : {
      type: raw?.media_type || null,
      url: raw?.media_url || null,
      cover_image_url: raw?.media_url || null,
      // URL media asli hanya bila platform mengembalikannya.
      original_media_available: Boolean(raw?.media_url),
    },
    metrics: {
      views, likes, comments, shares, saves, engagements,
      engagement_rate: views > 0 && engagements !== null ? engagements / views : null,
    },
  };
}

export function mergePlatformPosts(pages) {
  const byId = new Map();
  for (const page of pages) {
    for (const post of page.data || []) {
      const prev = byId.get(post.id);
      if (!prev || String(post.published_at || '') > String(prev.published_at || '')) byId.set(post.id, post);
    }
  }
  return [...byId.values()].sort((a, b) =>
    String(b.published_at || '').localeCompare(String(a.published_at || '')) || b.id.localeCompare(a.id));
}

function localParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, weekday: 'short', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const days = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { day: days[get('weekday')], hour: Number(get('hour')) % 24 };
}

// Skor dari cap waktu + engagement resmi yang tersedia. Bila platform
// tidak memberi engagement per post (LinkedIn member, daftar Pin),
// skor hanya kepadatan riwayat dan confidence tetap rendah — disebut
// eksplisit di method/note, bukan rekomendasi audiens.
export function platformBestTimes(posts, { timezone = 'Asia/Jakarta', now = Date.now(), days = 90, platform = null } = {}) {
  try { new Intl.DateTimeFormat('id-ID', { timeZone: timezone }); }
  catch { throw Object.assign(new Error('Zona waktu tidak dikenal.'), { status: 400, code: 'invalid_timezone' }); }
  const windowDays = Math.min(Math.max(Number(days) || 90, 7), 365);
  const cutoff = now - windowDays * 86400000;
  const unique = [...new Map((posts || []).map((p, i) => [p?.platform_post_id || p?.id || `row:${i}`, p])).values()];
  const rows = unique.map((p) => {
    const at = Date.parse(p.published_at || p.created_at || '');
    const engagements = num(p.metrics?.engagements ?? p.engagements);
    const ageDays = Math.max(1, (now - at) / 86400000);
    return { at, engagements, perDay: engagements === null ? null : engagements / ageDays };
  }).filter((r) => Number.isFinite(r.at) && r.at >= cutoff && r.at <= now);
  const withEngagement = rows.filter((r) => r.perDay !== null);
  const maxPerDay = Math.max(1, ...withEngagement.map((r) => r.perDay));
  const buckets = new Map();
  for (const row of rows) {
    const { day, hour } = localParts(new Date(row.at), timezone);
    const start = Math.floor(hour / 2) * 2;
    const key = `${day}:${start}`;
    const bucket = buckets.get(key) || {
      day_of_week: day, start_hour: start, end_hour: start + 2,
      posts: 0, engagements: 0, engagement_posts: 0, score_total: 0,
    };
    bucket.posts += 1;
    if (row.engagements !== null) { bucket.engagements += row.engagements; bucket.engagement_posts += 1; }
    bucket.score_total += row.perDay === null ? 0.25
      : 0.25 + 0.75 * Math.log1p(row.perDay) / Math.log1p(maxPerDay);
    buckets.set(key, bucket);
  }
  const ranked = [...buckets.values()].map((b) => {
    const confidence = b.engagement_posts >= 8 ? 'high' : b.engagement_posts >= 4 ? 'medium' : 'low';
    return {
      day_of_week: b.day_of_week, start_hour: b.start_hour, end_hour: b.end_hour,
      time: `${String(b.start_hour).padStart(2, '0')}:00`,
      score: Math.round((b.score_total / b.posts) * 1000) / 10,
      posts: b.posts,
      average_engagements: b.engagement_posts ? Math.round(b.engagements / b.engagement_posts) : null,
      confidence, audience_share: null,
    };
  }).sort((a, b) => b.score - a.score || b.posts - a.posts).slice(0, 12);
  return {
    platform, timezone, window_days: windowDays,
    sample_posts: rows.length, engagement_sample_posts: withEngagement.length,
    method: withEngagement.length
      ? 'official_post_history_age_normalized_log_scaled_engagements_per_day'
      : 'official_post_history_density_only_no_per_post_engagement',
    audience_activity_available: false,
    note: rows.length
      ? (withEngagement.length
        ? 'Skor dari riwayat post resmi akun ini. Aktivitas follower tidak dibuka API ini, jadi audience_share tidak dikarang.'
        : 'Platform tidak memberi engagement per post pada bacaan ini; skor hanya kepadatan riwayat, confidence rendah, bukan aktivitas audiens.')
      : 'Belum ada post resmi dalam rentang ini. Tidak ada rekomendasi yang dikarang.',
    data: ranked,
  };
}
