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
  const uniqueVideos = [...new Map((videos || []).map((video, index) => [video?.id ? String(video.id) : `row:${index}`, video])).values()];
  const rows = uniqueVideos.map((video) => {
    const at = Number(video.create_time) * 1000;
    const views = numberOrNull(video.view_count);
    const engagements = [video.like_count, video.comment_count, video.share_count]
      .reduce((sum, value) => sum + (numberOrNull(value) || 0), 0);
    const ageDays = Math.max(1, (now - at) / 86400000);
    return { at, views, engagements, viewsPerDay: views === null ? null : views / ageDays,
      engagementsPerDay: engagements / ageDays };
  }).filter((row) => Number.isFinite(row.at) && row.at >= cutoff && row.at <= now && row.views !== null);
  const maxViews = Math.max(1, ...rows.map((row) => row.viewsPerDay));
  const maxEngagements = Math.max(1, ...rows.map((row) => row.engagementsPerDay));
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
    bucket.score_total += 0.65 * Math.log1p(row.viewsPerDay) / Math.log1p(maxViews)
      + 0.35 * Math.log1p(row.engagementsPerDay) / Math.log1p(maxEngagements);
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
    method: 'official_video_history_age_normalized_log_scaled_views_engagements_per_day',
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


export async function ensureTikTokInsightSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS tiktok_insight_snapshots (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, destination_id TEXT NOT NULL,
    captured_at TEXT NOT NULL, metrics TEXT NOT NULL)`).run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_tiktok_insight_destination_time
    ON tiktok_insight_snapshots(destination_id,captured_at DESC)`).run();
}

function snapshotMetrics(value) {
  const account = value?.account || value?.insights || value || {};
  const metrics = {};
  for (const key of ['follower_count','following_count','likes_count','video_count']) {
    if (Number.isFinite(Number(account[key]))) metrics[key] = Number(account[key]);
  }
  if (typeof value?.demographics_available === 'boolean') metrics.demographics_available = value.demographics_available;
  return metrics;
}

export async function saveTikTokInsightSnapshot(db, userId, destinationId, value, capturedAt = new Date().toISOString()) {
  await ensureTikTokInsightSchema(db);
  const metrics = snapshotMetrics(value);
  if (!Object.keys(metrics).some((key) => key.endsWith('_count'))) {
    throw Object.assign(new Error('Statistik TikTok resmi kosong; snapshot tidak disimpan.'), { status: 502, code: 'tiktok_insight_empty' });
  }
  await db.prepare(`DELETE FROM tiktok_insight_snapshots
    WHERE user_id=? AND destination_id=? AND substr(captured_at,1,10)=substr(?,1,10)`)
    .bind(userId, destinationId, capturedAt).run();
  const id = crypto.randomUUID();
  await db.prepare(`INSERT INTO tiktok_insight_snapshots(id,user_id,destination_id,captured_at,metrics)
    VALUES(?,?,?,?,?)`).bind(id, userId, destinationId, capturedAt, JSON.stringify(metrics)).run();
  await db.prepare(`DELETE FROM tiktok_insight_snapshots WHERE user_id=? AND destination_id=?
    AND captured_at < datetime(?, '-400 days')`).bind(userId, destinationId, capturedAt).run();
  return { id, captured_at: capturedAt, metrics };
}

export async function tikTokInsightHistory(db, userId, destinationId, query = {}) {
  await ensureTikTokInsightSchema(db);
  const limit = Math.min(Math.max(Number(query.limit) || 90, 1), 400);
  const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '')
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if ((query.from && !validDate(query.from)) || (query.to && !validDate(query.to))
      || (query.from && query.to && query.from > query.to)) {
    throw Object.assign(new Error('from dan to wajib tanggal YYYY-MM-DD yang valid.'), { status: 400, code: 'invalid_date_range' });
  }
  const from = query.from || '0000-01-01';
  const to = query.to ? `${query.to}T23:59:59.999Z` : '9999-12-31';
  const { results } = await db.prepare(`SELECT captured_at,metrics FROM tiktok_insight_snapshots
    WHERE user_id=? AND destination_id=? AND captured_at>=? AND captured_at<=?
    ORDER BY captured_at DESC LIMIT ?`).bind(userId, destinationId, from, to, limit).all();
  const snapshots = (results || []).map((row) => ({
    captured_at: row.captured_at, metrics: JSON.parse(row.metrics),
  })).reverse();
  const delta = {};
  const first = snapshots[0]?.metrics || {}; const last = snapshots.at(-1)?.metrics || {};
  for (const [key, value] of Object.entries(last)) {
    if (typeof value === 'number' && typeof first[key] === 'number') delta[key] = value - first[key];
  }
  return { snapshots, delta, sample_snapshots: snapshots.length, retention_days: 400,
    source: 'tiktok_display_api_daily_snapshot' };
}

export async function rotateTikTokInsightSnapshots(env, capture, now = new Date()) {
  await ensureTikTokInsightSchema(env.DB);
  const { results } = await env.DB.prepare(
    `SELECT d.id,d.user_id AS owner_user_id FROM destinations d
     WHERE d.platform='tiktok' AND d.user_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM tiktok_insight_snapshots s WHERE s.destination_id=d.id
       AND substr(s.captured_at,1,10)=substr(?,1,10))
     ORDER BY d.updated_at LIMIT 5`).bind(now.toISOString()).all().catch(() => ({ results: [] }));
  let captured = 0; const errors = [];
  for (const row of results || []) {
    try { await capture(row); captured++; }
    catch (error) { errors.push({ account_id: row.id, code: error?.code || 'capture_failed' }); }
  }
  return { captured, attempted: results?.length || 0, errors };
}
