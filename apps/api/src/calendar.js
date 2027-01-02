// Backend kalender & impor CSV BeresKonten.
// Kalender: rentang bulan/minggu dari posts + deliveries.
// Impor CSV: baris divalidasi satu-satu, laporan berhasil/gagal per baris.
// Isolasi: bila ownerUserId diberikan, posts/destinations di-scope ke
// pemilik itu + workspace yang bisa dia akses (legacy hanya user paling
// awal). Tanpa ownerUserId perilaku lama dipertahankan untuk pemanggil
// yang belum diperbarui.
import { ensureAccountSchema, legacyOwnerId, canAccessDestination } from './accounts.js';
import { accessibleWorkspaces } from './workspace-members.js';
import { validatePublicHttpsUrl } from './http-security.js';
import { reservePostQuota, releasePostQuota } from '../../../packages/shared/src/backend-hardening.js';

const nowIso = () => new Date().toISOString();

const parseDestinationIds = (value) => {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
};

function fail(status, code, message) {
  const err = new Error(message);
  err.status = status; err.code = code;
  return err;
}

async function addColumn(env, table, column, definition) {
  const { results } = await env.DB.prepare(`PRAGMA table_info(${table})`).all();
  if (!results.some((row) => row.name === column)) {
    await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run()
      .catch((err) => { if (!/duplicate column/i.test(err.message || '')) throw err; });
  }
}

export async function ensurePostSchema(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY, text TEXT, media_url TEXT, destination_ids TEXT,
    caption_variants TEXT, expires_at TEXT, scheduled_at TEXT, status TEXT,
    created_at TEXT, updated_at TEXT
  )`).run();
  await addColumn(env, 'posts', 'scheduled_at', 'TEXT');
  await addColumn(env, 'posts', 'user_id', 'TEXT');
  await addColumn(env, 'posts', 'workspace_id', 'TEXT');
  for (const col of ['media_items', 'target_media', 'thread_parts', 'target_options']) await addColumn(env, 'posts', col, 'TEXT');
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS deliveries (
    id TEXT PRIMARY KEY, post_id TEXT, destination_id TEXT, status TEXT,
    scheduled_at TEXT, created_at TEXT, updated_at TEXT
  )`).run();
  for (const [col, def] of [['attempts', 'INTEGER NOT NULL DEFAULT 0'], ['error', 'TEXT'],
    ['next_attempt_at', 'TEXT'], ['provider_message_id', 'TEXT'], ['published_at', 'TEXT'],
    ['claim_token', 'TEXT'], ['claim_expires_at', 'TEXT'],
    ['provider_status', 'TEXT'], ['provider_post_id', 'TEXT'], ['provider_checked_at', 'TEXT']]) {
    await addColumn(env, 'deliveries', col, def);
  }
  // Satu delivery aktif per post+destination. Gagal dibuat bila data lama
  // punya duplikat; jalur insert bersyarat tetap mencegah duplikat baru.
  await env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_deliveries_active_pair
    ON deliveries(post_id, destination_id) WHERE status != 'cancelled'`).run().catch(() => {});
}

// Offset zona waktu (menit) pada tanggal tertentu.
function tzOffsetMinutes(timeZone, date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date);
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return (asUtc - date.getTime()) / 60000;
}

// Tengah malam lokal (YYYY-MM-DD di zona waktu) sebagai ISO UTC.
function localMidnightUtc(dateStr, timeZone) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d));
  const offset = tzOffsetMinutes(timeZone, guess);
  return new Date(guess.getTime() - offset * 60000);
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function localDateStr(date, timeZone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

export function calendarRange({ view = 'month', date, from, to, timezone = 'Asia/Jakarta' } = {}) {
  try { new Intl.DateTimeFormat('id-ID', { timeZone: timezone }); }
  catch { throw fail(400, 'invalid_timezone', 'Zona waktu tidak dikenal'); }
  if (from && to) {
    if (Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to)) || Date.parse(from) >= Date.parse(to)) {
      throw fail(400, 'invalid_range', 'from/to wajib tanggal ISO dan from sebelum to');
    }
    if (Date.parse(to) - Date.parse(from) > 62 * 86400000) {
      throw fail(400, 'invalid_range', 'Rentang kalender maksimal 62 hari');
    }
    return { view: 'custom', timezone, from: new Date(from).toISOString(), to: new Date(to).toISOString() };
  }
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date)) {
    throw fail(400, 'invalid_date', 'date wajib tanggal kalender nyata YYYY-MM-DD');
  }
  const anchor = date || localDateStr(new Date(), timezone);
  let startDate; let endDate;
  if (view === 'week') {
    const [y, m, d] = anchor.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 Minggu
    startDate = addDays(anchor, -((dow + 6) % 7)); // Senin
    endDate = addDays(startDate, 7);
  } else if (view === 'month') {
    startDate = anchor.slice(0, 8) + '01';
    const [y, m] = anchor.split('-').map(Number);
    endDate = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  } else {
    throw fail(400, 'invalid_view', 'view harus month atau week');
  }
  return {
    view, timezone, start_date: startDate, end_date: addDays(endDate, -1),
    from: localMidnightUtc(startDate, timezone).toISOString(),
    to: localMidnightUtc(endDate, timezone).toISOString(),
  };
}

// params.ownerUserId (alias owner_user_id/user_id) opsional: scope kalender
// ke post milik user itu / workspace yang bisa dia akses. params.workspace_id
// (alias workspaceId, 'main' = workspace default) opsional: persempit ke satu
// workspace; workspace yang tidak bisa diakses ditolak 403.
export async function calendarPosts(env, params = {}) {
  await ensurePostSchema(env);
  const range = calendarRange(params);
  const ownerUserId = params.ownerUserId || params.owner_user_id || params.user_id || null;
  let accessibleWs = [];
  let wsIds = [];
  let legacyOwner = null;
  if (ownerUserId) {
    await ensureAccountSchema(env).catch(() => {});
    accessibleWs = await accessibleWorkspaces(env, { id: ownerUserId }).catch(() => []);
    wsIds = accessibleWs.map((w) => w.id);
    legacyOwner = await legacyOwnerId(env);
  }
  const requestedWs = params.workspaceId || params.workspace_id || null;
  if (ownerUserId && requestedWs && requestedWs !== 'main' && !wsIds.includes(requestedWs)) {
    throw fail(403, 'not_workspace_member', 'Kamu bukan anggota workspace ini');
  }
  const requestedWsId = requestedWs === 'main'
    ? (accessibleWs.find((w) => w.is_default)?.id || null)
    : requestedWs;
  const { results: allPosts } = await env.DB.prepare(
    `SELECT * FROM posts
      WHERE COALESCE(scheduled_at, created_at) >= ? AND COALESCE(scheduled_at, created_at) < ?
      ORDER BY COALESCE(scheduled_at, created_at)`
  ).bind(range.from, range.to).all();
  let posts = allPosts || [];
  if (ownerUserId) {
    posts = posts.filter((p) => canAccessDestination(p, ownerUserId, wsIds, legacyOwner));
    if (requestedWsId) {
      const isDefaultWs = !!accessibleWs.find((w) => w.id === requestedWsId)?.is_default;
      posts = posts.filter((p) => p.workspace_id === requestedWsId ||
        (isDefaultWs && !p.workspace_id && p.user_id === ownerUserId));
    }
  } else if (requestedWsId) {
    posts = posts.filter((p) => p.workspace_id === requestedWsId);
  }
  const ids = posts.map((p) => p.id);
  let deliveries = [];
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const marks = chunk.map(() => '?').join(',');
    const rows = await env.DB.prepare(
      `SELECT d.*, dest.platform, dest.name AS destination_name, dest.username
         FROM deliveries d LEFT JOIN destinations dest ON dest.id = d.destination_id
        WHERE d.post_id IN (${marks}) ORDER BY d.scheduled_at`
    ).bind(...chunk).all();
    deliveries.push(...(rows.results || []));
  }
  // Destination milik orang lain tidak ikut tampil (id maupun namanya),
  // walau post-nya sendiri milik user ini.
  let destAccess = null;
  if (ownerUserId) {
    const destIds = new Set();
    for (const p of posts) for (const id of parseDestinationIds(p.destination_ids)) destIds.add(id);
    for (const d of deliveries) if (d.destination_id) destIds.add(d.destination_id);
    destAccess = new Map();
    const destIdList = [...destIds];
    for (let i = 0; i < destIdList.length; i += 90) {
      const chunk = destIdList.slice(i, i + 90);
      const marks = chunk.map(() => '?').join(',');
      const { results: destRows } = await env.DB.prepare(
        `SELECT id, user_id, workspace_id FROM destinations WHERE id IN (${marks})`
      ).bind(...chunk).all();
      for (const row of destRows || []) {
        destAccess.set(row.id, canAccessDestination(row, ownerUserId, wsIds, legacyOwner));
      }
    }
  }
  const destVisible = (id) => !destAccess || destAccess.get(id) === true;
  const events = posts.map((p) => {
    const at = p.scheduled_at || p.created_at;
    return {
      id: p.id, text: p.text, media_url: p.media_url || null, status: p.status,
      scheduled_at: p.scheduled_at || null, created_at: p.created_at,
      date: localDateStr(new Date(at), range.timezone),
      destination_ids: parseDestinationIds(p.destination_ids).filter(destVisible),
      deliveries: deliveries.filter((d) => d.post_id === p.id).map((d) => {
        const visible = destVisible(d.destination_id);
        return {
          id: d.id, destination_id: d.destination_id,
          platform: visible ? (d.platform || null) : null,
          destination_name: visible ? (d.destination_name || null) : null,
          username: visible ? (d.username || null) : null,
          status: d.status, scheduled_at: d.scheduled_at,
        };
      }),
    };
  });
  const days = {};
  for (const e of events) (days[e.date] ||= []).push(e);
  return { ...range, total: events.length, days, data: events };
}

// --- Impor CSV -------------------------------------------------------------
// Header wajib: text,scheduled_at,destination_ids
// Opsional: media_url. destination_ids dipisah titik koma (;).
export function parseCsv(csv) {
  const rows = [];
  let row = []; let field = ''; let quoted = false;
  const text = String(csv || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

// Pemilik impor = options.ownerUserId bila diberikan, selain itu userId.
// Bila pemilik ada, destination milik orang lain ditolak per baris dan
// input.workspace_id wajib workspace yang bisa dia akses ('main' = default).
export async function importPostsCsv(env, userId, input = {}, options = {}) {
  await ensurePostSchema(env);
  const ownerUserId = options.ownerUserId || options.owner_user_id || userId || null;
  let wsIds = [];
  let legacyOwner = null;
  let workspaceId = (input && typeof input === 'object' && input.workspace_id) || null;
  if (ownerUserId) {
    await ensureAccountSchema(env).catch(() => {});
    const accessibleWs = await accessibleWorkspaces(env, { id: ownerUserId }).catch(() => []);
    wsIds = accessibleWs.map((w) => w.id);
    legacyOwner = await legacyOwnerId(env);
    if (workspaceId === 'main') {
      workspaceId = accessibleWs.find((w) => w.is_default)?.id || null;
    } else if (workspaceId && !wsIds.includes(workspaceId)) {
      throw fail(403, 'not_workspace_member', 'Kamu bukan anggota workspace ini');
    }
  }
  const csv = typeof input === 'string' ? input : input.csv;
  if (!csv || typeof csv !== 'string') {
    throw fail(400, 'invalid_csv', 'Isi CSV wajib dikirim sebagai field csv atau body text/csv');
  }
  const rows = parseCsv(csv);
  if (rows.length < 2) throw fail(400, 'invalid_csv', 'CSV wajib punya header dan minimal satu baris data');
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name) => header.indexOf(name);
  const textCol = col('text') >= 0 ? col('text') : col('caption');
  const schedCol = col('scheduled_at');
  const destCol = col('destination_ids');
  const mediaCol = col('media_url');
  if (textCol < 0 || schedCol < 0 || destCol < 0) {
    throw fail(400, 'invalid_csv_header', 'Header CSV wajib: text,scheduled_at,destination_ids (media_url opsional)');
  }
  const dataRows = rows.slice(1);
  if (dataRows.length > 500) throw fail(400, 'csv_too_large', 'Maksimal 500 baris per impor');

  const report = [];
  let created = 0;
  for (let i = 0; i < dataRows.length; i++) {
    const cells = dataRows[i];
    const rowNo = i + 2; // nomor baris di file, header = 1
    try {
      const text = String(cells[textCol] || '').trim();
      if (!text || text.length > 5000) throw new Error('text wajib 1-5000 karakter');
      const scheduledRaw = String(cells[schedCol] || '').trim();
      const scheduled = new Date(scheduledRaw);
      if (!scheduledRaw || Number.isNaN(scheduled.getTime())) {
        throw new Error('scheduled_at wajib tanggal ISO, mis. 2026-12-31T19:30:00+07:00');
      }
      if (scheduled.getTime() < Date.now() - 5 * 60000) {
        throw new Error('scheduled_at tidak boleh di masa lalu');
      }
      const destinationIds = [...new Set(String(cells[destCol] || '').split(';').map((s) => s.trim()).filter(Boolean))];
      if (!destinationIds.length) throw new Error('destination_ids wajib berisi minimal satu tujuan');
      if (destinationIds.length > 50) throw new Error('Maksimal 50 destination per baris');
      const mediaRaw = mediaCol >= 0 ? String(cells[mediaCol] || '').trim() || null : null;
      const mediaUrl = mediaRaw ? validatePublicHttpsUrl(mediaRaw, 'media_url').toString() : null;
      for (const id of destinationIds) {
        const dest = await env.DB.prepare(ownerUserId
          ? 'SELECT id, platform, user_id, workspace_id FROM destinations WHERE id = ?'
          : 'SELECT id, platform FROM destinations WHERE id = ?').bind(id).first()
          .catch(() => null);
        if (!dest) throw new Error(`Destination ${id} tidak ditemukan`);
        if (ownerUserId && !canAccessDestination(dest, ownerUserId, wsIds, legacyOwner)) {
          throw new Error(`Destination ${id} bukan milikmu`);
        }
        if (dest.platform === 'instagram' && !mediaUrl) {
          throw new Error('Instagram butuh media_url foto/video publik');
        }
      }
      await reservePostQuota(env, ownerUserId, 1);
      const postId = crypto.randomUUID();
      const ts = nowIso();
      try {
        await env.DB.prepare(
          'INSERT INTO posts (id, text, media_url, destination_ids, caption_variants, expires_at, scheduled_at, status, user_id, workspace_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)'
        ).bind(postId, text, mediaUrl, JSON.stringify(destinationIds), '{}',
          scheduled.toISOString(), 'scheduled', ownerUserId, workspaceId, ts, ts).run();
        for (const destinationId of destinationIds) {
          await env.DB.prepare(
            'INSERT INTO deliveries (id, post_id, destination_id, status, scheduled_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
          ).bind(crypto.randomUUID(), postId, destinationId, 'scheduled', scheduled.toISOString(), ts, ts).run();
        }
      } catch (e) {
        await env.DB.prepare('DELETE FROM deliveries WHERE post_id = ?').bind(postId).run().catch(() => {});
        await env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run().catch(() => {});
        await releasePostQuota(env, ownerUserId, 1);
        throw e;
      }
      created++;
      report.push({ row: rowNo, status: 'created', post_id: postId, scheduled_at: scheduled.toISOString() });
    } catch (err) {
      report.push({ row: rowNo, status: 'failed', error: err.message });
    }
  }
  return { total: dataRows.length, created, failed: dataRows.length - created, rows: report };
}
