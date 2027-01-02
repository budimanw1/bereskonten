// Penyetaraan API post (PR #56): normalisasi bentuk Tebar
// (content/targets/media_ids/media_urls) ke model BeresKonten
// (text/destination_ids/caption_variants/media_url) dan operasi
// counts/cancel-scheduled/retry/remove yang aman. Modul ini tidak
// mengirim ke platform; pengiriman tetap lewat delivery di index.js
// agar klaim atomik dan karantina unknown tidak terlewati.

import { normalizeMediaItems, normalizeTargetMedia, normalizeTargetOptions, normalizeThreadParts } from './post-content.js';

const err = (message, code, status = 400, details) =>
  Object.assign(new Error(message), { code, status, ...(details ? { details } : {}) });

export const POST_STATUSES = [
  'draft', 'scheduled', 'publishing', 'published', 'partial', 'failed', 'canceled',
  // Status internal BeresKonten yang juga diterima sebagai filter.
  'cancelled', 'partially_published', 'action_required', 'expired',
];

// Status Tebar -> status internal. publishing tidak punya padanan induk
// tunggal (delivery sending); dipetakan ke scheduled + cek delivery di list.
export function mapPostStatusFilter(status) {
  if (!status) return null;
  if (!POST_STATUSES.includes(status)) {
    throw err(`status harus salah satu: ${POST_STATUSES.join(', ')}`, 'invalid_status');
  }
  if (status === 'canceled') return 'cancelled';
  if (status === 'partial') return 'partially_published';
  return status;
}

export function publicPostStatus(status) {
  if (status === 'cancelled') return 'canceled';
  if (status === 'partially_published') return 'partial';
  return status;
}

const asIdArray = (value, field, max = 50) => {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) throw err(`${field} wajib array`, `invalid_${field}`);
  const ids = [...new Set(value.map((v) => String(v ?? '').trim()).filter(Boolean))];
  if (ids.length > max) throw err(`${field} maksimal ${max} item`, `too_many_${field}`);
  return ids;
};

// Normalisasi body create/update. Mengembalikan field internal; media
// yang belum ter-resolve dikembalikan sebagai mediaIds/mediaUrls agar
// pemanggil memeriksa kepemilikan aset sebelum menyimpan.
export function normalizePostInput(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw err('body wajib objek JSON', 'invalid_body');
  }
  const out = {};
  const text = body.text ?? body.content;
  if (text !== undefined) {
    if (text !== null && typeof text !== 'string') throw err('text/content wajib teks', 'invalid_text');
    if (typeof text === 'string' && text.length > 5000) {
      throw err('text/content maksimal 5000 karakter', 'invalid_text');
    }
    out.text = text;
  }
  let destinationIds = asIdArray(body.destination_ids ?? body.account_ids, 'destination_ids');
  const variants = { ...(body.caption_variants || {}) };
  const targetMediaIds = {};
  const targetMediaUrls = {};
  const targetOptions = {};
  if (body.targets !== undefined) {
    if (!Array.isArray(body.targets) || !body.targets.length) {
      throw err('targets wajib array berisi minimal satu akun', 'invalid_targets');
    }
    if (body.targets.length > 50) throw err('targets maksimal 50 akun', 'too_many_targets');
    const ids = [];
    for (const target of body.targets) {
      if (!target || typeof target !== 'object') throw err('targets[] wajib objek', 'invalid_targets');
      const accountId = String(target.account_id ?? target.destination_id ?? target.id ?? '').trim();
      if (!accountId) throw err('targets[].account_id wajib diisi', 'invalid_targets');
      if (ids.includes(accountId)) throw err(`targets duplikat untuk akun ${accountId}`, 'duplicate_target');
      ids.push(accountId);
      if (target.content !== undefined && target.content !== null) {
        if (typeof target.content !== 'string' || target.content.length > 5000) {
          throw err('targets[].content wajib teks maksimal 5000 karakter', 'invalid_text');
        }
        variants[accountId] = target.content;
      }
      const mIds = asIdArray(target.media_ids, 'media_ids', 35);
      if (mIds?.length) targetMediaIds[accountId] = mIds;
      const mUrls = asIdArray(target.media_urls, 'media_urls', 35);
      if (mUrls?.length) targetMediaUrls[accountId] = mUrls;
      if (target.options !== undefined
          && (typeof target.options !== 'object' || target.options === null || Array.isArray(target.options))) {
        throw err('targets[].options wajib objek', 'invalid_options');
      }
      // Opsi per platform belum semua didukung adapter; yang tidak dikenal
      // ditolak jujur, bukan diabaikan diam-diam.
      if (target.options && Object.keys(target.options).length) targetOptions[accountId] = target.options;
      if (target.options?.title && !out.title) out.title = String(target.options.title);
      if (target.options?.link_url && !out.link_url) out.link_url = String(target.options.link_url);
      if (target.options?.alt_text && !out.alt_text) out.alt_text = String(target.options.alt_text);
    }
    if (destinationIds?.length
        && (destinationIds.length !== ids.length || ids.some((id) => !destinationIds.includes(id)))) {
      throw err('destination_ids dan targets tidak cocok; kirim salah satu saja', 'conflicting_targets');
    }
    destinationIds = ids;
  }
  if (destinationIds) out.destination_ids = destinationIds;
  if (Object.keys(variants).length) out.caption_variants = variants;
  const mediaIds = asIdArray(body.media_ids, 'media_ids', 35);
  if (mediaIds) out.media_ids = mediaIds;
  const mediaUrls = asIdArray(body.media_urls, 'media_urls', 35);
  if (mediaUrls) out.media_urls = mediaUrls;
  if (Object.keys(targetMediaIds).length) out.target_media_ids = targetMediaIds;
  if (Object.keys(targetMediaUrls).length) out.target_media_urls = targetMediaUrls;
  const directTargetMedia = normalizeTargetMedia(body.target_media);
  if (Object.keys(directTargetMedia).length) out.target_media = directTargetMedia;
  const mergedOptions = normalizeTargetOptions({ ...(body.target_options || {}), ...targetOptions });
  if (Object.keys(mergedOptions).length) out.target_options = mergedOptions;
  if (body.media_items !== undefined) out.media_items = normalizeMediaItems(body.media_items);
  const threadParts = normalizeThreadParts(body.thread_parts ?? body.parts);
  if (threadParts.length) out.thread_parts = threadParts;
  for (const field of ['title', 'media_url', 'link_url', 'alt_text', 'scheduled_at', 'expires_at']) {
    if (body[field] !== undefined && out[field] === undefined) out[field] = body[field];
  }
  if (body.idea_id !== undefined && body.idea_id !== null) {
    throw err('idea_id belum didukung pada create post; buat post dari ide lewat /v1/ideas/{id}/to-post', 'idea_id_not_supported', 422);
  }
  return out;
}

// Hitung post terjadwal: total sekali + per akun (post multi-akun
// dihitung di tiap akunnya), bentuk Counts Tebar.
export async function scheduledPostCounts(env, { userId, workspaceIds = [] } = {}) {
  const ws = [...new Set(workspaceIds.filter(Boolean))];
  const ph = ws.map(() => '?').join(',') || "''";
  const scope = `(user_id = ? OR workspace_id IN (${ph}))`;
  const { results } = await env.DB.prepare(
    `SELECT destination_ids FROM posts WHERE status = 'scheduled' AND ${scope}`,
  ).bind(userId, ...ws).all();
  const byAccount = new Map();
  for (const row of results || []) {
    let ids = [];
    try { ids = JSON.parse(row.destination_ids || '[]'); } catch { ids = []; }
    for (const id of new Set((Array.isArray(ids) ? ids : []).map(String))) {
      byAccount.set(id, (byAccount.get(id) || 0) + 1);
    }
  }
  const byStatus = await env.DB.prepare(
    `SELECT status, COUNT(*) c FROM posts WHERE ${scope} GROUP BY status`,
  ).bind(userId, ...ws).all();
  return {
    total: (results || []).length,
    by_account: [...byAccount.entries()]
      .map(([account_id, count]) => ({ account_id, count }))
      .sort((a, b) => b.count - a.count || a.account_id.localeCompare(b.account_id)),
    // Bentuk lama BeresKonten tetap tersedia untuk klien yang sudah ada.
    data: byStatus.results || [],
  };
}

// Keluarkan satu akun dari post terjadwalnya (maks 500 per panggilan).
// Delivery sending tidak disentuh dan dilaporkan skipped; delivery
// scheduled/retry_wait/action_required akun itu dibatalkan, akun lain
// tetap terjadwal. Post menjadi cancelled bila tidak ada delivery
// aktif tersisa. Mengembalikan {canceled, post_ids, skipped, has_more}.
export async function cancelScheduledForAccount(env, {
  userId, workspaceIds = [], accountId, from, to, nowIso,
} = {}) {
  if (!accountId) throw err('account_id wajib diisi', 'invalid_account_id');
  for (const [field, value] of [['from', from], ['to', to]]) {
    if (value && Number.isNaN(Date.parse(value))) {
      throw err(`${field} wajib tanggal ISO`, `invalid_${field}`);
    }
  }
  if (from && to && Date.parse(from) >= Date.parse(to)) {
    throw err('from wajib sebelum to', 'invalid_range');
  }
  const ws = [...new Set(workspaceIds.filter(Boolean))];
  const ph = ws.map(() => '?').join(',') || "''";
  const range = [];
  const rangeArgs = [];
  if (from) { range.push('COALESCE(scheduled_at, created_at) >= ?'); rangeArgs.push(new Date(from).toISOString()); }
  if (to) { range.push('COALESCE(scheduled_at, created_at) < ?'); rangeArgs.push(new Date(to).toISOString()); }
  const { results } = await env.DB.prepare(
    `SELECT id, destination_ids, scheduled_at, created_at FROM posts
      WHERE status = 'scheduled' AND (user_id = ? OR workspace_id IN (${ph}))
        ${range.length ? `AND ${range.join(' AND ')}` : ''}
      ORDER BY COALESCE(scheduled_at, created_at) ASC, id ASC LIMIT 501`,
  ).bind(userId, ...ws, ...rangeArgs).all();
  const matched = (results || []).filter((row) => {
    try {
      const ids = JSON.parse(row.destination_ids || '[]');
      return Array.isArray(ids) && ids.map(String).includes(String(accountId));
    } catch { return false; }
  });
  const page = matched.slice(0, 500);
  const postIds = [];
  const skipped = [];
  for (const post of page) {
    const sending = await env.DB.prepare(
      "SELECT COUNT(*) n FROM deliveries WHERE post_id = ? AND destination_id = ? AND status = 'sending'",
    ).bind(post.id, String(accountId)).first().catch(() => ({ n: 0 }));
    if (Number(sending?.n) > 0) {
      skipped.push({ post_id: post.id, error_code: 'post_not_editable' });
      continue;
    }
    const batch = await env.DB.batch([
      env.DB.prepare(
        `UPDATE deliveries SET status = 'cancelled', claim_token = NULL,
           claim_expires_at = NULL, updated_at = ?
          WHERE post_id = ? AND destination_id = ?
            AND status IN ('scheduled', 'retry_wait', 'action_required')
            AND NOT EXISTS (SELECT 1 FROM deliveries d2
              WHERE d2.post_id = ? AND d2.destination_id = ? AND d2.status = 'sending')`,
      ).bind(nowIso, post.id, String(accountId), post.id, String(accountId)),
      env.DB.prepare(
        `UPDATE posts SET status = 'cancelled', updated_at = ?
          WHERE id = ? AND status = 'scheduled'
            AND NOT EXISTS (SELECT 1 FROM deliveries
              WHERE post_id = ? AND status IN ('scheduled', 'retry_wait', 'sending', 'action_required', 'unknown'))`,
      ).bind(nowIso, post.id, post.id),
    ]);
    if ((batch?.[0]?.meta?.changes ?? 0) >= 1) postIds.push(post.id);
    else {
      // Tidak ada delivery aktif akun ini (mis. sudah published/gagal):
      // akun tidak dikeluarkan dari apa pun, jangan hitung sebagai batal.
      skipped.push({ post_id: post.id, error_code: 'account_not_waiting' });
    }
  }
  return {
    canceled: postIds.length,
    post_ids: postIds,
    skipped,
    has_more: matched.length > 500,
  };
}

// Status akhir yang boleh dihapus dari riwayat (remove). Post aktif,
// sending, dan unknown tidak boleh hilang sebelum hasilnya pasti.
export const REMOVABLE_POST_STATUSES = [
  'published', 'partially_published', 'failed', 'cancelled', 'expired',
];
