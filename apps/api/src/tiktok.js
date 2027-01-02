// TikTok resmi lewat Content Posting + Display API.
// Modul ini tidak mengarang katalog musik, komentar, demografi, atau kuota:
// kemampuan yang tidak dibuka API resmi untuk scope kreator dilaporkan
// sebagai tidak tersedia beserta alasan izin/auditnya.

function fail(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

export async function tiktokApi(token, path, body) {
  let response;
  try {
    response = await fetch('https://open.tiktokapis.com' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        authorization: 'Bearer ' + token,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw fail(502, 'tiktok_unreachable', 'TikTok tidak terjangkau; hasil belum pasti, periksa status sebelum mengulang.');
  }
  const result = await response.json().catch(() => null);
  const code = result?.error?.code;
  if (response.status === 429 || code === 'rate_limit_exceeded') {
    throw fail(429, 'rate_limited', 'TikTok membatasi permintaan; coba lagi setelah jeda.');
  }
  if ([401, 403].includes(response.status) || ['access_token_invalid', 'scope_not_authorized'].includes(code)) {
    throw fail(401, 'needs_reauth', 'Izin TikTok belum cukup atau token kedaluwarsa; hubungkan ulang akun.');
  }
  if (!response.ok || (code && code !== 'ok')) {
    throw fail(response.status >= 400 && response.status < 600 ? response.status : 502,
      code || 'tiktok_failed', result?.error?.message || 'TikTok menolak permintaan.');
  }
  return result?.data || {};
}

export async function tiktokCreatorInfo(token) {
  const data = await tiktokApi(token, '/v2/post/publish/creator_info/query/', {});
  return {
    creator_avatar_url: data.creator_avatar_url || null,
    creator_username: data.creator_username || null,
    creator_nickname: data.creator_nickname || null,
    privacy_level_options: Array.isArray(data.privacy_level_options) ? data.privacy_level_options : [],
    comment_disabled: Boolean(data.comment_disabled),
    duet_disabled: Boolean(data.duet_disabled),
    stitch_disabled: Boolean(data.stitch_disabled),
    max_video_post_duration_sec: Number.isFinite(data.max_video_post_duration_sec)
      ? data.max_video_post_duration_sec : null,
  };
}

export async function tiktokPublishingLimit(token, env = {}) {
  const creator = await tiktokCreatorInfo(token);
  return {
    ...creator,
    effective_privacy_level: env.TIKTOK_PRIVACY_LEVEL || 'SELF_ONLY',
    audit_status: env.TIKTOK_PRIVACY_LEVEL === 'PUBLIC_TO_EVERYONE' ? 'configured_public' : 'sandbox_or_unaudited',
    quota: null,
    quota_note: 'TikTok Content Posting API tidak membuka sisa kuota harian lewat creator_info; batas durasi dan opsi privasi di atas adalah data resmi akun.',
  };
}

export function tiktokMusicCapability() {
  return {
    catalog_search_available: false,
    auto_add_music_supported: true,
    auto_add_music: { photo_direct_post: true, photo_draft: false, video: false },
    music_usage_confirmation_required: true,
    note: 'API resmi kreator tidak menyediakan pencarian katalog musik untuk dipilih; auto_add_music hanya dikirim untuk foto Direct Post, video memakai audio bawaan file.',
  };
}

const VIDEO_FIELDS = 'id,title,create_time,share_url,video_description,duration,like_count,comment_count,share_count,view_count,cover_image_url,embed_link';
export async function tiktokVideos(token, { cursor, limit = 20 } = {}) {
  const body = { max_count: Math.min(Math.max(Number(limit) || 20, 1), 20) };
  if (cursor) body.cursor = Number(cursor);
  const data = await tiktokApi(token, `/v2/video/list/?fields=${VIDEO_FIELDS}`, body);
  return {
    data: Array.isArray(data.videos) ? data.videos : [],
    cursor: data.cursor ?? null,
    has_more: Boolean(data.has_more),
  };
}
export async function tiktokVideo(token, videoId) {
  const data = await tiktokApi(token, `/v2/video/query/?fields=${VIDEO_FIELDS}`, {
    filters: { video_ids: [String(videoId)] },
  });
  const video = (data.videos || []).find((row) => String(row.id) === String(videoId));
  if (!video) throw fail(404, 'not_found', 'Video TikTok tidak ditemukan untuk akun ini.');
  return video;
}
export async function tiktokPublishStatus(token, publishId) {
  const data = await tiktokApi(token, '/v2/post/publish/status/fetch/', { publish_id: String(publishId) });
  const mapped = data.publicaly_available_post_id || data.publicly_available_post_id || data.post_id;
  return {
    publish_id: String(publishId),
    status: data.status || null,
    fail_reason: data.fail_reason || null,
    platform_post_id: Array.isArray(mapped) ? (mapped[0] || null) : (mapped || null),
    uploaded_bytes: data.uploaded_bytes ?? null,
    downloaded_bytes: data.downloaded_bytes ?? null,
    retry_safe: data.status === 'FAILED',
    note: data.status === 'FAILED'
      ? 'Status FAILED resmi; retry delivery yang gagal aman dilakukan sekali lewat retry post.'
      : 'Jangan retry sebelum status resmi FAILED; status proses/selesai/unknown dapat membuat duplikat.',
  };
}
export async function tiktokAudience(token, destination) {
  const fields = 'open_id,avatar_url,display_name,username,follower_count,following_count,likes_count,video_count';
  const data = await tiktokApi(token, `/v2/user/info/?fields=${fields}`);
  const user = data.user || {};
  if (destination?.chat_id && user.open_id && user.open_id !== destination.chat_id) {
    throw fail(403, 'account_mismatch', 'Token TikTok tidak cocok dengan akun tujuan.');
  }
  return {
    account: user,
    demographics_available: false,
    demographics_note: 'Display API scope kreator tidak membuka demografi audiens; hanya statistik akun resmi di atas.',
  };
}
export function tiktokCommentsUnavailable() {
  throw fail(422, 'official_api_unavailable',
    'Komentar TikTok tidak tersedia lewat scope kreator Content Posting/Display API; akses komentar memerlukan produk/izin riset TikTok terpisah dan tidak dikarang dari data lain.');
}

export function tiktokFileUploadPlan(size) {
  const bytes = Number(size);
  if (!Number.isSafeInteger(bytes) || bytes <= 0) throw fail(400, 'invalid_video_size', 'Ukuran video wajib bilangan positif.');
  const chunkSize = bytes < 5000000 ? bytes : 10000000;
  return { video_size: bytes, chunk_size: chunkSize, total_chunk_count: Math.floor(bytes / chunkSize) };
}

export async function uploadTikTokVideoFile(token, bytes, { contentType = 'video/mp4', postInfo = null, mode = 'DIRECT_POST' } = {}) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!['video/mp4', 'video/quicktime', 'video/webm'].includes(contentType)) {
    throw fail(415, 'unsupported_media_type', 'Video TikTok wajib MP4, MOV, atau WebM.');
  }
  const plan = tiktokFileUploadPlan(data.byteLength);
  const init = await tiktokApi(token, mode === 'MEDIA_UPLOAD'
    ? '/v2/post/publish/inbox/video/init/' : '/v2/post/publish/video/init/', {
    ...(mode === 'DIRECT_POST' ? { post_info: postInfo || {} } : {}),
    source_info: { source: 'FILE_UPLOAD', ...plan },
  });
  if (!init.publish_id || !init.upload_url) throw fail(502, 'tiktok_upload_init_failed', 'TikTok tidak mengembalikan sesi upload video.');
  let offset = 0;
  for (let index = 0; index < plan.total_chunk_count; index++) {
    const end = index === plan.total_chunk_count - 1 ? data.byteLength : offset + plan.chunk_size;
    const chunk = data.subarray(offset, end);
    let response;
    try {
      response = await fetch(init.upload_url, {
        method: 'PUT', redirect: 'error', signal: AbortSignal.timeout(60000),
        headers: { 'content-type': contentType, 'content-length': String(chunk.byteLength),
          'content-range': `bytes ${offset}-${end - 1}/${data.byteLength}` },
        body: chunk,
      });
    } catch {
      throw Object.assign(fail(502, 'tiktok_upload_unknown', 'Upload video TikTok terputus; periksa publish status sebelum mengulang.'),
        { publish_id: String(init.publish_id) });
    }
    if (![200, 201, 206].includes(response.status)) {
      throw Object.assign(fail(502, 'tiktok_upload_failed', `TikTok menolak chunk video (${response.status}); periksa publish status sebelum mengulang.`),
        { publish_id: String(init.publish_id) });
    }
    offset = end;
  }
  return { publish_id: String(init.publish_id), status: 'PROCESSING_UPLOAD', delivery_status: 'publishing',
    transfer: 'FILE_UPLOAD', bytes: data.byteLength, chunks: plan.total_chunk_count };
}
