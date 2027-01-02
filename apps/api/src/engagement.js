// State engagement lokal BeresKonten: komentar, percakapan DM, pesan,
// saved replies, dan riwayat sinkronisasi. Data hanya berasal dari
// sinkronisasi platform resmi atau aksi pengguna lewat API ini; tidak ada
// baris karangan. Status lokal (reply_status, status percakapan, read)
// adalah milik BeresKonten dan tidak diklaim sebagai status platform.
import { contractError, parseLimit, decodeCursor, pageResult } from './api-contract.js';

const nowIso = () => new Date().toISOString();
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const REPLY_STATUSES = ['unreplied', 'replied', 'ignored'];
const CONV_STATUSES = ['open', 'done'];

const schemaReadyDbs = new WeakSet();
export async function ensureEngagementSchema(env) {
  if (schemaReadyDbs.has(env.DB)) return;
  const stmts = [
    `CREATE TABLE IF NOT EXISTS engagement_comments (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, workspace_id TEXT,
      destination_id TEXT NOT NULL, platform TEXT NOT NULL,
      platform_comment_id TEXT NOT NULL, platform_post_id TEXT, post_id TEXT,
      author_platform_id TEXT, author_name TEXT, author_username TEXT,
      body TEXT, permalink TEXT, like_count INTEGER, reply_count INTEGER,
      reply_status TEXT NOT NULL DEFAULT 'unreplied',
      hidden INTEGER, liked INTEGER,
      platform_created_at TEXT, first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL, replied_at TEXT, resolved_at TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_eng_comments_unique
      ON engagement_comments(destination_id, platform_comment_id)`,
    `CREATE INDEX IF NOT EXISTS idx_eng_comments_list
      ON engagement_comments(user_id, reply_status, platform_created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS engagement_conversations (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, workspace_id TEXT,
      destination_id TEXT NOT NULL, platform TEXT NOT NULL,
      platform_conversation_id TEXT NOT NULL,
      contact_platform_id TEXT, contact_name TEXT, contact_username TEXT,
      status TEXT NOT NULL DEFAULT 'open', read_at TEXT,
      last_message_at TEXT, last_message_preview TEXT,
      platform_updated_at TEXT, first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL, resolved_at TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_eng_conv_unique
      ON engagement_conversations(destination_id, platform_conversation_id)`,
    `CREATE INDEX IF NOT EXISTS idx_eng_conv_list
      ON engagement_conversations(user_id, status, last_message_at DESC)`,
    `CREATE TABLE IF NOT EXISTS engagement_messages (
      id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, user_id TEXT NOT NULL,
      workspace_id TEXT, destination_id TEXT, platform TEXT,
      platform_message_id TEXT, direction TEXT NOT NULL DEFAULT 'in',
      source TEXT NOT NULL DEFAULT 'customer',
      sender_platform_id TEXT, sender_name TEXT, sender_username TEXT,
      body TEXT, attachments_json TEXT,
      status TEXT NOT NULL DEFAULT 'received', error TEXT,
      idempotency_key TEXT, platform_created_at TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_eng_msg_platform
      ON engagement_messages(conversation_id, platform_message_id)
      WHERE platform_message_id IS NOT NULL`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_eng_msg_idem
      ON engagement_messages(user_id, idempotency_key)
      WHERE idempotency_key IS NOT NULL`,
    `CREATE INDEX IF NOT EXISTS idx_eng_msg_list
      ON engagement_messages(conversation_id, platform_created_at, created_at)`,
    `CREATE TABLE IF NOT EXISTS saved_replies (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL,
      body TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS idx_saved_replies_user
      ON saved_replies(user_id, created_at)`,
    `CREATE TABLE IF NOT EXISTS engagement_syncs (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running', started_at TEXT NOT NULL,
      finished_at TEXT, result_json TEXT, error TEXT)`,
    `CREATE INDEX IF NOT EXISTS idx_eng_syncs_user
      ON engagement_syncs(user_id, kind, started_at DESC)`,
  ];
  for (const sql of stmts) await env.DB.prepare(sql).run();
  const { results: cols } = await env.DB.prepare('PRAGMA table_info(engagement_messages)').all()
    .catch(() => ({ results: [] }));
  if (!cols.some((c) => c.name === 'reaction')) {
    await env.DB.prepare('ALTER TABLE engagement_messages ADD COLUMN reaction TEXT').run()
      .catch(() => {});
  }
  schemaReadyDbs.add(env.DB);
}
// Cache skema per DB; env tes baru otomatis membuat skema sendiri.
export function resetEngagementSchemaForTest() {}

function accessClause(userId, workspaceIds) {
  const ws = [...new Set((workspaceIds || []).filter(Boolean))];
  const ph = ws.map(() => '?').join(',');
  return {
    sql: ws.length ? `(user_id = ? OR workspace_id IN (${ph}))` : 'user_id = ?',
    binds: [userId, ...ws],
  };
}

export function publicComment(r) {
  if (!r) return null;
  return {
    id: r.id, profile_id: r.workspace_id || null, workspace_id: r.workspace_id || null,
    account_id: r.destination_id, destination_id: r.destination_id,
    platform: r.platform, platform_comment_id: r.platform_comment_id,
    platform_post_id: r.platform_post_id || null, post_id: r.post_id || null,
    author: {
      platform_id: r.author_platform_id || null,
      name: r.author_name || null, username: r.author_username || null,
    },
    text: r.body || null, permalink: r.permalink || null,
    like_count: r.like_count ?? null, reply_count: r.reply_count ?? null,
    reply_status: r.reply_status,
    hidden: r.hidden === null || r.hidden === undefined ? null : Boolean(r.hidden),
    liked: r.liked === null || r.liked === undefined ? null : Boolean(r.liked),
    platform_created_at: r.platform_created_at || null,
    first_seen_at: r.first_seen_at, last_seen_at: r.last_seen_at,
    replied_at: r.replied_at || null, resolved_at: r.resolved_at || null,
    created_at: r.created_at, updated_at: r.updated_at,
  };
}

export function publicConversation(r) {
  if (!r) return null;
  return {
    id: r.id, profile_id: r.workspace_id || null, workspace_id: r.workspace_id || null,
    account_id: r.destination_id, destination_id: r.destination_id,
    platform: r.platform, platform_conversation_id: r.platform_conversation_id,
    contact: {
      platform_id: r.contact_platform_id || null,
      name: r.contact_name || null, username: r.contact_username || null,
    },
    status: r.status, read: Boolean(r.read_at), read_at: r.read_at || null,
    last_message_at: r.last_message_at || null,
    last_message_preview: r.last_message_preview || null,
    platform_updated_at: r.platform_updated_at || null,
    first_seen_at: r.first_seen_at, last_seen_at: r.last_seen_at,
    resolved_at: r.resolved_at || null,
    created_at: r.created_at, updated_at: r.updated_at,
  };
}

export function publicMessage(r) {
  if (!r) return null;
  let attachments = [];
  try { attachments = JSON.parse(r.attachments_json || '[]'); } catch { attachments = []; }
  return {
    id: r.id, conversation_id: r.conversation_id,
    platform_message_id: r.platform_message_id || null,
    direction: r.direction, source: r.source,
    sender: {
      platform_id: r.sender_platform_id || null,
      name: r.sender_name || null, username: r.sender_username || null,
    },
    text: r.body || null,
    attachments: attachments.map((a, index) => ({
      index, type: a.type || null,
      ...(a.outgoing && a.url ? { url: a.url } : {}),
      download_path: a.url && !a.outgoing ? `/v1/inbox/messages/${r.id}/attachments/${index}` : null,
    })),
    reaction: r.reaction || null,
    status: r.status, error: r.error || null,
    platform_created_at: r.platform_created_at || null,
    created_at: r.created_at, updated_at: r.updated_at,
  };
}

const publicSavedReply = (r) => r && ({
  id: r.id, title: r.title, text: r.body,
  created_at: r.created_at, updated_at: r.updated_at,
});

// ---- Upsert dari sinkronisasi platform ------------------------------------
// rows ternormalisasi dari index.js; reply_status lokal tidak ditimpa sync,
// kecuali komentar yang sudah punya balasan dari akun sendiri di platform
// ditandai replied hanya bila statusnya masih unreplied.
export async function upsertComments(env, { userId, destination, rows }) {
  await ensureEngagementSchema(env);
  const stamp = nowIso();
  let inserted = 0, updated = 0;
  for (const row of rows || []) {
    if (!row?.platform_comment_id) continue;
    const existing = await env.DB.prepare(
      'SELECT id, reply_status FROM engagement_comments WHERE destination_id = ? AND platform_comment_id = ?'
    ).bind(destination.id, String(row.platform_comment_id)).first();
    const replied = row.has_own_reply ? 'replied' : null;
    if (!existing) {
      await env.DB.prepare(`INSERT INTO engagement_comments
        (id,user_id,workspace_id,destination_id,platform,platform_comment_id,
         platform_post_id,post_id,author_platform_id,author_name,author_username,
         body,permalink,like_count,reply_count,reply_status,hidden,liked,
         platform_created_at,first_seen_at,last_seen_at,replied_at,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
        crypto.randomUUID(), destination.user_id || userId, destination.workspace_id || null,
        destination.id, destination.platform, String(row.platform_comment_id),
        row.platform_post_id || null, row.post_id || null,
        row.author_platform_id || null, row.author_name || null, row.author_username || null,
        row.text ?? null, row.permalink || null, row.like_count ?? null, row.reply_count ?? null,
        replied || 'unreplied',
        row.hidden === undefined || row.hidden === null ? null : (row.hidden ? 1 : 0),
        row.liked === undefined || row.liked === null ? null : (row.liked ? 1 : 0),
        row.platform_created_at || null, stamp, stamp, replied ? stamp : null, stamp, stamp,
      ).run();
      inserted++;
    } else {
      await env.DB.prepare(`UPDATE engagement_comments SET
        platform_post_id = COALESCE(?, platform_post_id),
        author_platform_id = COALESCE(?, author_platform_id),
        author_name = COALESCE(?, author_name),
        author_username = COALESCE(?, author_username),
        body = COALESCE(?, body), permalink = COALESCE(?, permalink),
        like_count = COALESCE(?, like_count), reply_count = COALESCE(?, reply_count),
        hidden = COALESCE(?, hidden), liked = COALESCE(?, liked),
        platform_created_at = COALESCE(platform_created_at, ?),
        reply_status = CASE WHEN reply_status = 'unreplied' AND ? = 'replied'
          THEN 'replied' ELSE reply_status END,
        replied_at = CASE WHEN reply_status = 'unreplied' AND ? = 'replied'
          THEN COALESCE(replied_at, ?) ELSE replied_at END,
        last_seen_at = ?, updated_at = ?
        WHERE id = ?`).bind(
        row.platform_post_id || null, row.author_platform_id || null,
        row.author_name || null, row.author_username || null,
        row.text ?? null, row.permalink || null, row.like_count ?? null, row.reply_count ?? null,
        row.hidden === undefined || row.hidden === null ? null : (row.hidden ? 1 : 0),
        row.liked === undefined || row.liked === null ? null : (row.liked ? 1 : 0),
        row.platform_created_at || null, replied, replied, stamp, stamp, stamp, existing.id,
      ).run();
      updated++;
    }
  }
  return { inserted, updated };
}

export async function upsertConversations(env, { userId, destination, rows }) {
  await ensureEngagementSchema(env);
  const stamp = nowIso();
  let inserted = 0, updated = 0, messages = 0;
  for (const row of rows || []) {
    if (!row?.platform_conversation_id) continue;
    let conv = await env.DB.prepare(
      'SELECT * FROM engagement_conversations WHERE destination_id = ? AND platform_conversation_id = ?'
    ).bind(destination.id, String(row.platform_conversation_id)).first();
    const lastMsg = (row.messages || []).at(-1) || null;
    const lastAt = row.last_message_at || lastMsg?.platform_created_at || row.platform_updated_at || null;
    if (!conv) {
      const id = crypto.randomUUID();
      await env.DB.prepare(`INSERT INTO engagement_conversations
        (id,user_id,workspace_id,destination_id,platform,platform_conversation_id,
         contact_platform_id,contact_name,contact_username,status,read_at,
         last_message_at,last_message_preview,platform_updated_at,
         first_seen_at,last_seen_at,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,'open',NULL,?,?,?,?,?,?,?)`).bind(
        id, destination.user_id || userId, destination.workspace_id || null,
        destination.id, destination.platform, String(row.platform_conversation_id),
        row.contact_platform_id || null, row.contact_name || null, row.contact_username || null,
        lastAt, lastMsg?.text ? String(lastMsg.text).slice(0, 280) : null,
        row.platform_updated_at || null, stamp, stamp, stamp, stamp,
      ).run();
      conv = await env.DB.prepare('SELECT * FROM engagement_conversations WHERE id = ?').bind(id).first();
      inserted++;
    } else {
      // Pesan masuk yang lebih baru dari read_at membuka lagi percakapan
      // done dan menandainya belum dibaca; tanpa pesan baru status lokal
      // tidak disentuh sync.
      const reopen = lastAt && (!conv.last_message_at || lastAt > conv.last_message_at)
        && lastMsg?.direction === 'in';
      await env.DB.prepare(`UPDATE engagement_conversations SET
        contact_platform_id = COALESCE(?, contact_platform_id),
        contact_name = COALESCE(?, contact_name),
        contact_username = COALESCE(?, contact_username),
        status = CASE WHEN ? THEN 'open' ELSE status END,
        read_at = CASE WHEN ? THEN NULL ELSE read_at END,
        resolved_at = CASE WHEN ? THEN NULL ELSE resolved_at END,
        last_message_at = COALESCE(?, last_message_at),
        last_message_preview = COALESCE(?, last_message_preview),
        platform_updated_at = COALESCE(?, platform_updated_at),
        last_seen_at = ?, updated_at = ? WHERE id = ?`).bind(
        row.contact_platform_id || null, row.contact_name || null, row.contact_username || null,
        reopen ? 1 : 0, reopen ? 1 : 0, reopen ? 1 : 0,
        lastAt, lastMsg?.text ? String(lastMsg.text).slice(0, 280) : null,
        row.platform_updated_at || null, stamp, stamp, conv.id,
      ).run();
      updated++;
    }
    for (const msg of row.messages || []) {
      if (!msg?.platform_message_id) continue;
      const res = await env.DB.prepare(`INSERT OR IGNORE INTO engagement_messages
        (id,conversation_id,user_id,workspace_id,destination_id,platform,
         platform_message_id,direction,source,sender_platform_id,sender_name,
         sender_username,body,attachments_json,status,platform_created_at,
         created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
        crypto.randomUUID(), conv.id, conv.user_id, conv.workspace_id,
        destination.id, destination.platform, String(msg.platform_message_id),
        msg.direction === 'out' ? 'out' : 'in',
        msg.direction === 'out' ? (msg.source || 'platform_app') : 'customer',
        msg.sender_platform_id || null, msg.sender_name || null, msg.sender_username || null,
        msg.text ?? null,
        msg.attachments?.length ? JSON.stringify(msg.attachments.slice(0, 10)) : null,
        msg.direction === 'out' ? 'sent' : 'received',
        msg.platform_created_at || null, stamp, stamp,
      ).run();
      if (res?.meta?.changes) messages++;
    }
  }
  return { inserted, updated, messages };
}

// ---- Komentar --------------------------------------------------------------
export async function listComments(env, { userId, workspaceIds, query = {} }) {
  await ensureEngagementSchema(env);
  const limit = parseLimit(query.limit, { fallback: 20, max: 100 });
  const cursor = decodeCursor(query.cursor);
  const access = accessClause(userId, workspaceIds);
  const where = [access.sql];
  const binds = [...access.binds];
  const accountIds = [query.account_id, ...(query.account_ids ? String(query.account_ids).split(',') : [])]
    .map((v) => text(v, 128)).filter(Boolean).slice(0, 100);
  if (accountIds.length) {
    where.push(`destination_id IN (${accountIds.map(() => '?').join(',')})`);
    binds.push(...accountIds);
  }
  if (query.platform) { where.push('platform = ?'); binds.push(text(query.platform, 32)); }
  if (query.post_id) { where.push('post_id = ?'); binds.push(text(query.post_id, 128)); }
  if (query.platform_post_id) {
    where.push('platform_post_id = ?'); binds.push(text(query.platform_post_id, 256));
  }
  const status = query.reply_status || query.status;
  if (status) {
    if (!REPLY_STATUSES.includes(status)) {
      throw contractError('reply_status harus unreplied, replied, atau ignored', 'invalid_reply_status');
    }
    where.push('reply_status = ?'); binds.push(status);
  }
  const sortAsc = query.sort === 'oldest' || query.sort === 'asc';
  if (cursor) {
    where.push(sortAsc
      ? '(COALESCE(platform_created_at, created_at) > ? OR (COALESCE(platform_created_at, created_at) = ? AND id > ?))'
      : '(COALESCE(platform_created_at, created_at) < ? OR (COALESCE(platform_created_at, created_at) = ? AND id < ?))');
    binds.push(cursor.created_at, cursor.created_at, cursor.id);
  }
  const { results } = await env.DB.prepare(
    `SELECT *, COALESCE(platform_created_at, created_at) AS cursor_at
     FROM engagement_comments WHERE ${where.join(' AND ')}
     ORDER BY cursor_at ${sortAsc ? 'ASC' : 'DESC'}, id ${sortAsc ? 'ASC' : 'DESC'}
     LIMIT ?`
  ).bind(...binds, limit + 1).all();
  const page = pageResult(
    results.map((r) => ({ ...r, created_at: r.cursor_at })), limit,
    (r) => publicComment({ ...r, created_at: r.created_at }),
  );
  // pageResult memakai created_at untuk cursor; kembalikan created_at asli.
  const byId = new Map(results.map((r) => [r.id, r]));
  page.data = page.data.map((d) => ({ ...d, created_at: byId.get(d.id)?.created_at || d.created_at }));
  return page;
}

export async function commentCounts(env, { userId, workspaceIds }) {
  await ensureEngagementSchema(env);
  const access = accessClause(userId, workspaceIds);
  const { results } = await env.DB.prepare(
    `SELECT reply_status, platform, COUNT(*) AS n FROM engagement_comments
     WHERE ${access.sql} GROUP BY reply_status, platform`
  ).bind(...access.binds).all();
  const byStatus = { unreplied: 0, replied: 0, ignored: 0 };
  const byPlatform = {};
  let total = 0;
  for (const r of results) {
    byStatus[r.reply_status] = (byStatus[r.reply_status] || 0) + r.n;
    byPlatform[r.platform] = byPlatform[r.platform] || { unreplied: 0, total: 0 };
    byPlatform[r.platform].total += r.n;
    if (r.reply_status === 'unreplied') byPlatform[r.platform].unreplied += r.n;
    total += r.n;
  }
  const lastSync = await lastEngagementSync(env, { userId, kind: 'comments' });
  return {
    open: byStatus.unreplied, unreplied: byStatus.unreplied,
    replied: byStatus.replied, ignored: byStatus.ignored, total,
    by_platform: byPlatform,
    last_sync_at: lastSync?.finished_at || null,
    note: 'Hitungan dari state lokal hasil sinkronisasi terakhir, bukan hitungan live platform.',
  };
}

async function getCommentRow(env, { userId, workspaceIds, id }) {
  await ensureEngagementSchema(env);
  const access = accessClause(userId, workspaceIds);
  const row = await env.DB.prepare(
    `SELECT * FROM engagement_comments WHERE id = ? AND ${access.sql}`
  ).bind(id, ...access.binds).first();
  if (!row) throw contractError('Komentar tidak ditemukan', 'not_found', 404);
  return row;
}

export async function getComment(env, args) {
  return publicComment(await getCommentRow(env, args));
}

export async function updateComment(env, { userId, workspaceIds, id, body = {} }) {
  const row = await getCommentRow(env, { userId, workspaceIds, id });
  const status = body.reply_status || body.status;
  if (!REPLY_STATUSES.includes(status)) {
    throw contractError('reply_status harus unreplied, replied, atau ignored', 'invalid_reply_status');
  }
  const stamp = nowIso();
  await env.DB.prepare(`UPDATE engagement_comments SET reply_status = ?,
    replied_at = CASE WHEN ? = 'replied' THEN COALESCE(replied_at, ?) ELSE replied_at END,
    resolved_at = CASE WHEN ? IN ('replied','ignored') THEN COALESCE(resolved_at, ?) ELSE NULL END,
    updated_at = ? WHERE id = ?`)
    .bind(status, status, stamp, status, stamp, stamp, row.id).run();
  return getComment(env, { userId, workspaceIds, id: row.id });
}

export async function resolveComments(env, { userId, workspaceIds, body = {} }) {
  await ensureEngagementSchema(env);
  const ids = Array.isArray(body.comment_ids) ? body.comment_ids.map((v) => text(v, 128)).filter(Boolean) : [];
  if (!ids.length || ids.length > 100) {
    throw contractError('comment_ids wajib berisi 1-100 id', 'invalid_comment_ids');
  }
  const access = accessClause(userId, workspaceIds);
  const stamp = nowIso();
  const res = await env.DB.prepare(
    `UPDATE engagement_comments SET reply_status = 'ignored',
     resolved_at = COALESCE(resolved_at, ?), updated_at = ?
     WHERE id IN (${ids.map(() => '?').join(',')}) AND reply_status = 'unreplied'
       AND ${access.sql}`
  ).bind(stamp, stamp, ...ids, ...access.binds).run();
  return { resolved: Number(res?.meta?.changes || 0) };
}

export async function resolveAllComments(env, { userId, workspaceIds, body = {} }) {
  await ensureEngagementSchema(env);
  const access = accessClause(userId, workspaceIds);
  const where = [access.sql, "reply_status = 'unreplied'"];
  const binds = [...access.binds];
  const accountIds = Array.isArray(body.account_ids)
    ? body.account_ids.map((v) => text(v, 128)).filter(Boolean).slice(0, 100) : [];
  if (accountIds.length) {
    where.push(`destination_id IN (${accountIds.map(() => '?').join(',')})`);
    binds.push(...accountIds);
  }
  if (body.before) {
    if (Number.isNaN(Date.parse(body.before))) {
      throw contractError('before harus tanggal ISO', 'invalid_before');
    }
    where.push('COALESCE(platform_created_at, created_at) < ?');
    binds.push(new Date(body.before).toISOString());
  }
  const stamp = nowIso();
  const res = await env.DB.prepare(
    `UPDATE engagement_comments SET reply_status = 'ignored',
     resolved_at = COALESCE(resolved_at, ?), updated_at = ?
     WHERE ${where.join(' AND ')}`
  ).bind(stamp, stamp, ...binds).run();
  return { resolved: Number(res?.meta?.changes || 0) };
}

// Aksi platform (reply/hide/like) dijalankan callback dari index.js yang
// memegang token destination; state lokal hanya berubah setelah platform
// mengonfirmasi. Kegagalan platform diteruskan apa adanya.
export async function replyToComment(env, { userId, workspaceIds, id, body = {}, action }) {
  const row = await getCommentRow(env, { userId, workspaceIds, id });
  const message = text(body.text, 2200);
  if (!message) throw contractError('text wajib diisi (maks 2200 karakter)', 'invalid_text');
  if (body.media_ids !== undefined) {
    throw contractError('media_ids pada balasan komentar belum didukung', 'media_not_supported', 422);
  }
  const result = await action(row, message);
  const stamp = nowIso();
  await env.DB.prepare(`UPDATE engagement_comments SET reply_status = 'replied',
    replied_at = ?, resolved_at = COALESCE(resolved_at, ?), updated_at = ?
    WHERE id = ?`).bind(stamp, stamp, stamp, row.id).run();
  return {
    ok: true, platform: row.platform,
    reply_platform_id: result?.id || null,
    comment: await getComment(env, { userId, workspaceIds, id: row.id }),
  };
}

export async function moderateComment(env, { userId, workspaceIds, id, kind, value, action }) {
  const row = await getCommentRow(env, { userId, workspaceIds, id });
  const result = await action(row, value);
  const stamp = nowIso();
  const column = kind === 'hide' ? 'hidden' : 'liked';
  await env.DB.prepare(
    `UPDATE engagement_comments SET ${column} = ?, updated_at = ? WHERE id = ?`
  ).bind(value ? 1 : 0, stamp, row.id).run();
  return {
    ok: true, platform: row.platform, [column]: Boolean(value),
    platform_result_id: result?.id || null,
    comment: await getComment(env, { userId, workspaceIds, id: row.id }),
  };
}

// ---- Sinkronisasi ----------------------------------------------------------
export async function recordSyncStart(env, { userId, kind }) {
  await ensureEngagementSchema(env);
  const id = crypto.randomUUID();
  await env.DB.prepare(
    'INSERT INTO engagement_syncs (id,user_id,kind,status,started_at) VALUES (?,?,?,? ,?)'
  ).bind(id, userId, kind, 'running', nowIso()).run();
  return id;
}

export async function recordSyncFinish(env, { id, status, result, error }) {
  await env.DB.prepare(
    'UPDATE engagement_syncs SET status = ?, finished_at = ?, result_json = ?, error = ? WHERE id = ?'
  ).bind(status, nowIso(), result ? JSON.stringify(result).slice(0, 8000) : null,
    error ? String(error).slice(0, 500) : null, id).run().catch(() => {});
}

export async function lastEngagementSync(env, { userId, kind }) {
  await ensureEngagementSchema(env);
  const row = await env.DB.prepare(
    `SELECT * FROM engagement_syncs WHERE user_id = ? AND kind = ?
     ORDER BY started_at DESC LIMIT 1`
  ).bind(userId, kind).first().catch(() => null);
  if (!row) return { status: 'idle', started_at: null, finished_at: null, result: null };
  let result = null;
  try { result = row.result_json ? JSON.parse(row.result_json) : null; } catch { result = null; }
  return {
    status: row.status, started_at: row.started_at,
    finished_at: row.finished_at || null, result, error: row.error || null,
  };
}

// sources: [{ destination, load: async () => normalizedRows }]
export async function syncEngagement(env, { userId, kind, sources, upsert }) {
  const syncId = await recordSyncStart(env, { userId, kind });
  const totals = { destinations: 0, inserted: 0, updated: 0, messages: 0, errors: [] };
  try {
    for (const source of sources || []) {
      try {
        const rows = await source.load();
        const res = await upsert(env, { userId, destination: source.destination, rows });
        totals.destinations++;
        totals.inserted += res.inserted || 0;
        totals.updated += res.updated || 0;
        totals.messages += res.messages || 0;
      } catch (err) {
        totals.errors.push({
          destination_id: source.destination?.id || null,
          platform: source.destination?.platform || null,
          code: err.code || 'sync_failed',
          message: String(err.message || 'Sinkronisasi gagal').slice(0, 300),
        });
      }
    }
    const status = totals.errors.length && !totals.destinations ? 'failed' : 'done';
    await recordSyncFinish(env, { id: syncId, status, result: totals });
    return { status, ...totals };
  } catch (err) {
    await recordSyncFinish(env, { id: syncId, status: 'failed', error: err.message });
    throw err;
  }
}

// ---- Percakapan DM ---------------------------------------------------------
export async function listConversations(env, { userId, workspaceIds, query = {} }) {
  await ensureEngagementSchema(env);
  const limit = parseLimit(query.limit, { fallback: 20, max: 100 });
  const cursor = decodeCursor(query.cursor);
  const access = accessClause(userId, workspaceIds);
  const where = [access.sql];
  const binds = [...access.binds];
  const accountIds = [query.account_id, ...(query.account_ids ? String(query.account_ids).split(',') : [])]
    .map((v) => text(v, 128)).filter(Boolean).slice(0, 100);
  if (accountIds.length) {
    where.push(`destination_id IN (${accountIds.map(() => '?').join(',')})`);
    binds.push(...accountIds);
  }
  if (query.platform) { where.push('platform = ?'); binds.push(text(query.platform, 32)); }
  if (query.status) {
    if (!CONV_STATUSES.includes(query.status)) {
      throw contractError('status harus open atau done', 'invalid_status');
    }
    where.push('status = ?'); binds.push(query.status);
  }
  if (query.q) {
    where.push('(contact_name LIKE ? OR contact_username LIKE ? OR last_message_preview LIKE ?)');
    const like = `%${text(query.q, 100).replace(/[%_]/g, '')}%`;
    binds.push(like, like, like);
  }
  if (cursor) {
    where.push('(COALESCE(last_message_at, created_at) < ? OR (COALESCE(last_message_at, created_at) = ? AND id < ?))');
    binds.push(cursor.created_at, cursor.created_at, cursor.id);
  }
  const { results } = await env.DB.prepare(
    `SELECT *, COALESCE(last_message_at, created_at) AS cursor_at
     FROM engagement_conversations WHERE ${where.join(' AND ')}
     ORDER BY cursor_at DESC, id DESC LIMIT ?`
  ).bind(...binds, limit + 1).all();
  const page = pageResult(
    results.map((r) => ({ ...r, created_at: r.cursor_at })), limit,
    (r) => publicConversation(r),
  );
  const byId = new Map(results.map((r) => [r.id, r]));
  page.data = page.data.map((d) => ({ ...d, created_at: byId.get(d.id)?.created_at || d.created_at }));
  const counts = await env.DB.prepare(
    `SELECT status, COUNT(*) AS n, SUM(CASE WHEN read_at IS NULL THEN 1 ELSE 0 END) AS unread
     FROM engagement_conversations WHERE ${access.sql} GROUP BY status`
  ).bind(...access.binds).all();
  page.counts = { open: 0, done: 0, unread: 0 };
  for (const r of counts.results) {
    page.counts[r.status] = r.n;
    page.counts.unread += Number(r.unread || 0);
  }
  return page;
}

async function getConversationRow(env, { userId, workspaceIds, id }) {
  await ensureEngagementSchema(env);
  const access = accessClause(userId, workspaceIds);
  const row = await env.DB.prepare(
    `SELECT * FROM engagement_conversations WHERE id = ? AND ${access.sql}`
  ).bind(id, ...access.binds).first();
  if (!row) throw contractError('Percakapan tidak ditemukan', 'not_found', 404);
  return row;
}

export async function getConversation(env, args) {
  return publicConversation(await getConversationRow(env, args));
}

export async function updateConversation(env, { userId, workspaceIds, id, body = {} }) {
  const row = await getConversationRow(env, { userId, workspaceIds, id });
  if (body.status !== undefined && !CONV_STATUSES.includes(body.status)) {
    throw contractError('status harus open atau done', 'invalid_status');
  }
  if (body.read !== undefined && body.read !== true) {
    throw contractError('read hanya bisa true (tandai sudah dibaca)', 'invalid_read');
  }
  if (body.status === undefined && body.read === undefined) {
    throw contractError('Isi status dan/atau read', 'invalid_body');
  }
  const stamp = nowIso();
  await env.DB.prepare(`UPDATE engagement_conversations SET
    status = COALESCE(?, status),
    resolved_at = CASE WHEN ? = 'done' THEN COALESCE(resolved_at, ?)
      WHEN ? = 'open' THEN NULL ELSE resolved_at END,
    read_at = CASE WHEN ? THEN COALESCE(read_at, ?) ELSE read_at END,
    updated_at = ? WHERE id = ?`).bind(
    body.status || null, body.status || null, stamp, body.status || null,
    body.read === true ? 1 : 0, stamp, stamp, row.id,
  ).run();
  return getConversation(env, { userId, workspaceIds, id: row.id });
}

export async function resolveConversations(env, { userId, workspaceIds, body = {} }) {
  await ensureEngagementSchema(env);
  const ids = Array.isArray(body.conversation_ids)
    ? body.conversation_ids.map((v) => text(v, 128)).filter(Boolean) : [];
  if (!ids.length || ids.length > 100) {
    throw contractError('conversation_ids wajib berisi 1-100 id', 'invalid_conversation_ids');
  }
  const access = accessClause(userId, workspaceIds);
  const stamp = nowIso();
  const res = await env.DB.prepare(
    `UPDATE engagement_conversations SET status = 'done',
     resolved_at = COALESCE(resolved_at, ?), updated_at = ?
     WHERE id IN (${ids.map(() => '?').join(',')}) AND status = 'open'
       AND ${access.sql}`
  ).bind(stamp, stamp, ...ids, ...access.binds).run();
  return { resolved: Number(res?.meta?.changes || 0) };
}

export async function listMessages(env, { userId, workspaceIds, conversationId, query = {} }) {
  const conv = await getConversationRow(env, { userId, workspaceIds, id: conversationId });
  const limit = parseLimit(query.limit, { fallback: 50, max: 100 });
  const cursor = decodeCursor(query.cursor);
  const where = ['conversation_id = ?'];
  const binds = [conv.id];
  if (cursor) {
    where.push('(COALESCE(platform_created_at, created_at) > ? OR (COALESCE(platform_created_at, created_at) = ? AND id > ?))');
    binds.push(cursor.created_at, cursor.created_at, cursor.id);
  }
  const { results } = await env.DB.prepare(
    `SELECT *, COALESCE(platform_created_at, created_at) AS cursor_at
     FROM engagement_messages WHERE ${where.join(' AND ')}
     ORDER BY cursor_at ASC, id ASC LIMIT ?`
  ).bind(...binds, limit + 1).all();
  const page = pageResult(
    results.map((r) => ({ ...r, created_at: r.cursor_at })), limit,
    (r) => publicMessage(r),
  );
  const byId = new Map(results.map((r) => [r.id, r]));
  page.data = page.data.map((d) => ({ ...d, created_at: byId.get(d.id)?.created_at || d.created_at }));
  page.conversation = publicConversation(conv);
  return page;
}

// Kirim DM: baris lokal dibuat pending dulu dengan idempotency key, lalu
// aksi platform dijalankan. Sukses -> sent; gagal jelas -> failed (bisa
// retry); hasil tidak jelas (timeout/unknown dari callback) -> unknown dan
// tidak boleh di-retry membabi buta.
export async function sendDm(env, { userId, workspaceIds, conversationId, body = {}, idempotencyKey, action }) {
  const conv = await getConversationRow(env, { userId, workspaceIds, id: conversationId });
  const message = text(body.text, 1000);
  let attachment = null;
  if (body.attachment !== undefined && body.attachment !== null) {
    const type = String(body.attachment?.type || '').toLowerCase();
    const url = typeof body.attachment?.url === 'string' ? body.attachment.url.trim() : '';
    let parsed = null;
    try { parsed = new URL(url); } catch {}
    if (!['image', 'video', 'audio', 'file'].includes(type) || parsed?.protocol !== 'https:') {
      throw contractError('attachment DM wajib type image/video/audio/file dan url HTTPS publik',
        'invalid_attachment', 422);
    }
    attachment = { type, url: parsed.toString() };
  }
  if (!message && !attachment) {
    throw contractError('text atau attachment wajib diisi (text maks 1000 karakter)', 'invalid_text');
  }
  if (message && attachment) {
    throw contractError('DM Meta mengirim teks atau satu lampiran per pesan; kirim dua pesan terpisah',
      'dm_options_not_supported', 422);
  }
  if (body.media_ids !== undefined || body.buttons !== undefined || body.quick_replies !== undefined) {
    throw contractError('media_ids/buttons/quick_replies DM belum didukung; pakai attachment {type,url}',
      'dm_options_not_supported', 422);
  }
  await ensureEngagementSchema(env);
  const key = text(idempotencyKey, 128) || null;
  if (key) {
    const existing = await env.DB.prepare(
      'SELECT * FROM engagement_messages WHERE user_id = ? AND idempotency_key = ?'
    ).bind(userId, key).first();
    if (existing) {
      const existingAtt = (() => { try { return JSON.parse(existing.attachments_json || '[]')[0] || null; } catch { return null; } })();
      if (existing.conversation_id !== conv.id || (existing.body || '') !== message
          || (existingAtt?.url || null) !== (attachment?.url || null)
          || (existingAtt?.type || null) !== (attachment?.type || null)) {
        throw contractError('Idempotency-Key sudah dipakai untuk pesan lain', 'idempotency_conflict', 409);
      }
      return { data: [publicMessage(existing)], idempotent_replay: true };
    }
  }
  const stamp = nowIso();
  const id = crypto.randomUUID();
  await env.DB.prepare(`INSERT INTO engagement_messages
    (id,conversation_id,user_id,workspace_id,destination_id,platform,direction,
     source,body,attachments_json,status,idempotency_key,created_at,updated_at)
    VALUES (?,?,?,?,?,?,'out','api',?,?,'pending',?,?,?)`).bind(
    id, conv.id, conv.user_id, conv.workspace_id, conv.destination_id, conv.platform,
    message || null, attachment ? JSON.stringify([{ ...attachment, outgoing: true }]) : null,
    key, stamp, stamp,
  ).run();
  return deliverDm(env, { conv, messageId: id, message, attachment, action });
}

async function deliverDm(env, { conv, messageId, message, attachment = null, action }) {
  const stamp = nowIso();
  try {
    const result = await action(conv, message, attachment);
    try {
      await env.DB.prepare(`UPDATE engagement_messages SET status = 'sent',
        platform_message_id = COALESCE(?, platform_message_id), error = NULL,
        platform_created_at = COALESCE(platform_created_at, ?), updated_at = ?
        WHERE id = ?`).bind(result?.message_id || null, stamp, stamp, messageId).run();
    } catch {
      // Id pesan platform sudah tercatat baris lain (mis. hasil sync);
      // pengiriman tetap terkonfirmasi, jangan gagalkan statusnya.
      await env.DB.prepare(`UPDATE engagement_messages SET status = 'sent',
        error = NULL, platform_created_at = COALESCE(platform_created_at, ?),
        updated_at = ? WHERE id = ?`).bind(stamp, stamp, messageId).run();
    }
    await env.DB.prepare(`UPDATE engagement_conversations SET
      last_message_at = ?, last_message_preview = ?, read_at = COALESCE(read_at, ?),
      updated_at = ? WHERE id = ?`)
      .bind(stamp, (message || `[${attachment?.type || 'lampiran'}]`).slice(0, 280), stamp, stamp, conv.id).run();
  } catch (err) {
    const unknown = err?.code === 'unknown' || err?.ambiguous === true;
    await env.DB.prepare(`UPDATE engagement_messages SET status = ?, error = ?,
      updated_at = ? WHERE id = ?`).bind(
      unknown ? 'unknown' : 'failed',
      String(err?.message || 'Kirim DM gagal').slice(0, 500), stamp, messageId,
    ).run();
    const row = await env.DB.prepare('SELECT * FROM engagement_messages WHERE id = ?')
      .bind(messageId).first();
    const wrapped = contractError(
      unknown
        ? 'Hasil kirim DM tidak jelas; pesan ditandai unknown dan tidak dikirim ulang otomatis'
        : (err?.message || 'Kirim DM gagal'),
      err?.code || 'dm_send_failed', err?.status || 502,
    );
    wrapped.message_row = publicMessage(row);
    throw wrapped;
  }
  const row = await env.DB.prepare('SELECT * FROM engagement_messages WHERE id = ?')
    .bind(messageId).first();
  return { data: [publicMessage(row)] };
}

export async function retryDm(env, { userId, workspaceIds, messageId, action }) {
  await ensureEngagementSchema(env);
  const access = accessClause(userId, workspaceIds);
  const row = await env.DB.prepare(
    `SELECT * FROM engagement_messages WHERE id = ? AND ${access.sql}`
  ).bind(messageId, ...access.binds).first();
  if (!row) throw contractError('Pesan tidak ditemukan', 'not_found', 404);
  if (row.direction !== 'out' || row.status !== 'failed') {
    throw contractError(
      row.status === 'unknown'
        ? 'Pesan unknown tidak boleh di-retry; periksa dulu di aplikasi platform'
        : 'Hanya DM keluar berstatus failed yang bisa di-retry',
      'dm_not_retryable', 409,
    );
  }
  const conv = await getConversationRow(env, { userId, workspaceIds, id: row.conversation_id });
  const stamp = nowIso();
  const retryAttachment = (() => {
    try {
      const att = JSON.parse(row.attachments_json || '[]')[0];
      return att?.outgoing && att.url ? { type: att.type, url: att.url } : null;
    } catch { return null; }
  })();
  const claimed = await env.DB.prepare(
    `UPDATE engagement_messages SET status = 'pending', error = NULL, updated_at = ?
     WHERE id = ? AND status = 'failed'`
  ).bind(stamp, row.id).run();
  if (!claimed?.meta?.changes) {
    throw contractError('Pesan sedang diproses percobaan lain', 'dm_not_retryable', 409);
  }
  return deliverDm(env, { conv, messageId: row.id, message: row.body || '', attachment: retryAttachment, action });
}

export async function getDmMessage(env, { userId, workspaceIds, messageId }) {
  await ensureEngagementSchema(env);
  const access = accessClause(userId, workspaceIds);
  const row = await env.DB.prepare(
    `SELECT * FROM engagement_messages WHERE id = ? AND ${access.sql}`
  ).bind(messageId, ...access.binds).first();
  if (!row) throw contractError('Pesan tidak ditemukan', 'not_found', 404);
  const conv = await getConversationRow(env, { userId, workspaceIds, id: row.conversation_id });
  return { message: publicMessage(row), row, conversation: publicConversation(conv), conv };
}

export async function setDmReaction(env, { userId, workspaceIds, messageId, reaction }) {
  const { row } = await getDmMessage(env, { userId, workspaceIds, messageId });
  await env.DB.prepare('UPDATE engagement_messages SET reaction = ?, updated_at = ? WHERE id = ?')
    .bind(reaction || null, nowIso(), row.id).run();
  const fresh = await env.DB.prepare('SELECT * FROM engagement_messages WHERE id = ?')
    .bind(row.id).first();
  return publicMessage(fresh);
}

export async function getDmAttachment(env, { userId, workspaceIds, messageId, index }) {
  await ensureEngagementSchema(env);
  const access = accessClause(userId, workspaceIds);
  const row = await env.DB.prepare(
    `SELECT * FROM engagement_messages WHERE id = ? AND ${access.sql}`
  ).bind(messageId, ...access.binds).first();
  if (!row) throw contractError('Pesan tidak ditemukan', 'not_found', 404);
  let attachments = [];
  try { attachments = JSON.parse(row.attachments_json || '[]'); } catch { attachments = []; }
  const att = attachments[Number(index)];
  if (!att?.url) throw contractError('Lampiran tidak ditemukan', 'not_found', 404);
  let url;
  try { url = new URL(att.url); } catch { throw contractError('URL lampiran tidak valid', 'invalid_attachment', 502); }
  const hostOk = /(^|\.)(fbcdn\.net|cdninstagram\.com)$/.test(url.hostname);
  if (url.protocol !== 'https:' || !hostOk) {
    throw contractError('Lampiran bukan dari CDN platform yang dikenal', 'invalid_attachment', 502);
  }
  return { url: url.toString(), type: att.type || null };
}

// ---- Saved replies (milik pemilik API key) ---------------------------------
export async function listSavedReplies(env, { userId }) {
  await ensureEngagementSchema(env);
  const { results } = await env.DB.prepare(
    'SELECT * FROM saved_replies WHERE user_id = ? ORDER BY created_at, id LIMIT 200'
  ).bind(userId).all();
  return { data: results.map(publicSavedReply) };
}

function validateSavedReply(body = {}) {
  const title = text(body.title, 100);
  const message = text(body.text, 4000);
  if (!title) throw contractError('title wajib diisi (maks 100 karakter)', 'invalid_title');
  if (!message) throw contractError('text wajib diisi (maks 4000 karakter)', 'invalid_text');
  return { title, message };
}

export async function createSavedReply(env, { userId, body = {} }) {
  await ensureEngagementSchema(env);
  const { title, message } = validateSavedReply(body);
  const count = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM saved_replies WHERE user_id = ?'
  ).bind(userId).first();
  if (Number(count?.n || 0) >= 200) {
    throw contractError('Saved replies maksimal 200 per pengguna', 'saved_reply_limit', 409);
  }
  const stamp = nowIso();
  const id = crypto.randomUUID();
  await env.DB.prepare(
    'INSERT INTO saved_replies (id,user_id,title,body,created_at,updated_at) VALUES (?,?,?,?,?,?)'
  ).bind(id, userId, title, message, stamp, stamp).run();
  const row = await env.DB.prepare('SELECT * FROM saved_replies WHERE id = ?').bind(id).first();
  return publicSavedReply(row);
}

export async function updateSavedReply(env, { userId, id, body = {} }) {
  await ensureEngagementSchema(env);
  const { title, message } = validateSavedReply(body);
  const res = await env.DB.prepare(
    'UPDATE saved_replies SET title = ?, body = ?, updated_at = ? WHERE id = ? AND user_id = ?'
  ).bind(title, message, nowIso(), id, userId).run();
  if (!res?.meta?.changes) throw contractError('Saved reply tidak ditemukan', 'not_found', 404);
  const row = await env.DB.prepare('SELECT * FROM saved_replies WHERE id = ?').bind(id).first();
  return publicSavedReply(row);
}

export async function deleteSavedReply(env, { userId, id }) {
  await ensureEngagementSchema(env);
  const res = await env.DB.prepare(
    'DELETE FROM saved_replies WHERE id = ? AND user_id = ?'
  ).bind(id, userId).run();
  if (!res?.meta?.changes) throw contractError('Saved reply tidak ditemukan', 'not_found', 404);
  return { ok: true, id };
}

// Satu balasan keluar berdasarkan state lokal yang benar-benar ada.
// DM manual dan run otomasi dibedakan lewat source; status tidak diganti
// label queued bila prosesnya memang pending/processing/sent/failed/unknown.
export async function getQueuedReply(env, { userId, workspaceIds = [], id }) {
  await ensureEngagementSchema(env);
  const access = accessClause(userId, workspaceIds);
  const message = await env.DB.prepare(
    `SELECT * FROM engagement_messages WHERE id = ? AND direction = 'out' AND ${access.sql}`
  ).bind(id, ...access.binds).first();
  if (message) {
    return {
      id: message.id, source: 'dm', status: message.status,
      account_id: message.destination_id, destination_id: message.destination_id,
      profile_id: message.workspace_id || null, workspace_id: message.workspace_id || null,
      platform: message.platform, conversation_id: message.conversation_id,
      platform_message_id: message.platform_message_id || null,
      text: message.body || null, error: message.error || null,
      queued_at: message.created_at, created_at: message.created_at, updated_at: message.updated_at,
    };
  }
  const run = await env.DB.prepare(
    `SELECT r.*, a.workspace_id AS automation_workspace_id, a.user_id AS automation_user_id,
            a.destination_id AS automation_destination_id, a.reply AS dm_text, a.public_reply_text
       FROM automation_runs r JOIN automations a ON a.id = r.automation_id
      WHERE r.id = ? AND (a.user_id = ? ${workspaceIds.length ? `OR a.workspace_id IN (${workspaceIds.map(() => '?').join(',')})` : ''})`
  ).bind(id, userId, ...workspaceIds).first().catch(() => null);
  if (!run) return null;
  return {
    id: run.id, source: 'automation', status: run.status,
    account_id: run.automation_destination_id, destination_id: run.automation_destination_id,
    profile_id: run.automation_workspace_id || null, workspace_id: run.automation_workspace_id || null,
    automation_id: run.automation_id, comment_id: run.comment_id || null,
    text: run.dm_text || null, public_reply_text: run.public_reply_text || null,
    error: run.error || null, queued_at: run.created_at,
    created_at: run.created_at, updated_at: run.created_at,
  };
}

// Kontak Instagram hanya diturunkan dari percakapan DM yang pernah
// tersinkronisasi untuk destination itu. Ini bukan daftar follower dan
// preview pesan tidak ikut agar data pihak ketiga tidak bocor berlebihan.
export async function getDmContact(env, { userId, workspaceIds = [], destinationId, contactPlatformId, platform = 'instagram' }) {
  await ensureEngagementSchema(env);
  const access = accessClause(userId, workspaceIds);
  const rows = await env.DB.prepare(
    `SELECT * FROM engagement_conversations
      WHERE destination_id = ? AND platform = ? AND contact_platform_id = ? AND ${access.sql}
      ORDER BY COALESCE(last_message_at, updated_at) DESC`
  ).bind(destinationId, platform, String(contactPlatformId), ...access.binds).all();
  const conversations = rows.results || [];
  if (!conversations.length) return null;
  const latest = conversations[0];
  const sync = await env.DB.prepare(
    `SELECT finished_at, started_at, status FROM engagement_syncs
      WHERE user_id = ? AND kind = 'inbox' ORDER BY started_at DESC LIMIT 1`
  ).bind(latest.user_id).first().catch(() => null);
  return {
    platform_id: latest.contact_platform_id,
    account_id: latest.destination_id, destination_id: latest.destination_id,
    profile_id: latest.workspace_id || null, workspace_id: latest.workspace_id || null,
    platform, name: latest.contact_name || null,
    username: latest.contact_username || null,
    conversation_count: conversations.length,
    latest_conversation_id: latest.id,
    first_seen_at: conversations.map((r) => r.first_seen_at).sort()[0],
    last_seen_at: conversations.map((r) => r.last_seen_at).sort().at(-1),
    last_message_at: latest.last_message_at || null,
    last_sync_at: sync?.finished_at || sync?.started_at || null,
    source: platform + '_dm_conversations',
  };
}

export const getInstagramContact = (env, args) => getDmContact(env, { ...args, platform: 'instagram' });
