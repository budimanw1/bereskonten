// Backend inbox + otomatisasi komentar BeresKonten.
// Facebook/Instagram memakai DM privat resmi; TikTok, Threads, dan
// YouTube memakai balasan publik resmi karena DM otomatis tidak dibuka
// API resmi platform tersebut. Anti-spam
// sekali per pengguna per postingan per aturan, semua hasil tercatat.
// Pemicu: webhook Meta (/webhooks/meta) atau polling manual runAutomations.
import { ensureMainWorkspace } from './workspaces.js';
import { ensureMemberSchema } from './workspace-members.js';

const nowIso = () => new Date().toISOString();

function fail(status, code, message) {
  const err = new Error(message);
  err.status = status; err.code = code;
  return err;
}

async function addColumn(env, table, column, definition) {
  const { results } = await env.DB.prepare(`PRAGMA table_info(${table})`).all();
  if (!results.some((row) => row.name === column)) {
    await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
  }
}

export async function ensureAutomationSchema(env) {
  await ensureMemberSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS automations (
    id TEXT PRIMARY KEY, keyword TEXT, reply TEXT, created_at TEXT
  )`).run();
  for (const [col, def] of [
    ['user_id', 'TEXT'], ['workspace_id', 'TEXT'], ['destination_id', 'TEXT'],
    ['platform', "TEXT DEFAULT 'instagram'"], ['match_type', "TEXT DEFAULT 'contains'"],
    ['link_url', 'TEXT'], ['post_id', 'TEXT'],
    ['enabled', 'INTEGER NOT NULL DEFAULT 1'], ['updated_at', 'TEXT'],
    ['name', 'TEXT'], ['public_reply_text', 'TEXT'],
  ]) await addColumn(env, 'automations', col, def);
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_automations_ws ON automations(workspace_id, enabled)').run();
  await env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_automations_active_unique
    ON automations(workspace_id, platform, lower(trim(keyword)), COALESCE(destination_id,''), COALESCE(post_id,''))
    WHERE enabled = 1 AND workspace_id IS NOT NULL`).run().catch(() => {});
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS automation_runs (
    id TEXT PRIMARY KEY,
    automation_id TEXT NOT NULL,
    comment_id TEXT,
    post_id TEXT,
    commenter_id TEXT,
    commenter_name TEXT,
    status TEXT NOT NULL,
    error TEXT,
    created_at TEXT NOT NULL,
    UNIQUE(automation_id, commenter_id, post_id)
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_automation_runs_auto ON automation_runs(automation_id, created_at)').run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS inbox_events (
    id TEXT PRIMARY KEY,
    platform TEXT, account_id TEXT, sender_id TEXT, kind TEXT,
    payload TEXT, created_at TEXT NOT NULL
  )`).run();
}

async function resolveWorkspace(env, userId, workspaceId) {
  await ensureAutomationSchema(env);
  if (!workspaceId || workspaceId === 'main') return ensureMainWorkspace(env, userId);
  const ws = await env.DB.prepare('SELECT * FROM workspaces WHERE id = ?').bind(workspaceId).first();
  if (!ws) throw fail(404, 'workspace_not_found', 'Workspace tidak ditemukan');
  if (ws.user_id === userId) return ws;
  const member = await env.DB.prepare(
    'SELECT role FROM workspace_members WHERE workspace_id = ? AND user_id = ?'
  ).bind(workspaceId, userId).first();
  if (!member) throw fail(403, 'not_workspace_member', 'Kamu bukan anggota workspace ini');
  return ws;
}

const publicAutomation = (a) => ({
  id: a.id, workspace_id: a.workspace_id, destination_id: a.destination_id || null,
  platform: a.platform || 'instagram', keyword: a.keyword,
  match_type: a.match_type || 'contains',
  name: a.name || null, dm_text: a.reply, reply: a.reply, link_url: a.link_url || null,
  public_reply_text: a.public_reply_text || null,
  post_id: a.post_id || null, enabled: Boolean(a.enabled),
  action: ['tiktok', 'threads', 'youtube', 'x', 'discord'].includes(a.platform || 'instagram') ? 'public_reply' : 'dm',
  execution_note: ['tiktok', 'threads', 'youtube', 'x', 'discord'].includes(a.platform || 'instagram')
    ? 'Balasan publik lewat API resmi platform; DM otomatis tidak tersedia.' : null,
  created_at: a.created_at, updated_at: a.updated_at || null,
});

function cleanAutomation(input, existing = {}) {
  const keyword = String(input.keyword ?? existing.keyword ?? '').trim();
  if (!keyword || keyword.length > 100) throw fail(400, 'invalid_keyword', 'keyword wajib 1-100 karakter');
  const reply = String(input.dm_text ?? input.reply ?? existing.reply ?? '').trim();
  if (!reply || reply.length > 1000) throw fail(400, 'invalid_reply', 'dm_text/reply wajib 1-1000 karakter');
  const platform = String(input.platform ?? existing.platform ?? 'instagram').toLowerCase();
  if (platform === 'telegram') {
    throw fail(400, 'platform_not_supported', 'Otomasi kata kunci Telegram belum didukung: polling getUpdates dapat mencuri update bot lain dan Bot API tidak memberi history channel. Balas manual lewat /v1/telegram/reply.');
  }
  if (!['facebook', 'instagram', 'tiktok', 'threads', 'youtube', 'x', 'discord'].includes(platform)) {
    throw fail(400, 'invalid_platform', 'platform harus facebook, instagram, tiktok, threads, youtube, x, atau discord');
  }
  const matchType = String(input.match_type ?? existing.match_type ?? 'contains').toLowerCase();
  if (!['contains', 'exact', 'word'].includes(matchType)) {
    throw fail(400, 'invalid_match_type', 'match_type harus contains, exact, atau word');
  }
  let linkUrl = input.link_url !== undefined ? input.link_url : existing.link_url;
  if (linkUrl) {
    try {
      const parsed = new URL(String(linkUrl).trim());
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error();
      linkUrl = parsed.toString();
    } catch { throw fail(400, 'invalid_link_url', 'link_url wajib alamat http/https lengkap'); }
  } else linkUrl = null;
  const publicReply = String(input.public_reply_text ?? existing.public_reply_text ?? '').trim();
  if (publicReply.length > 1000) throw fail(400, 'invalid_public_reply', 'public_reply_text maksimal 1000 karakter');
  const destinationId = input.destination_id !== undefined ? input.destination_id || null : existing.destination_id || null;
  if (['tiktok', 'threads', 'youtube', 'x', 'discord'].includes(platform) && !destinationId) {
    throw fail(400, 'destination_required', `Aturan ${platform} wajib memilih satu akun/channel ${platform}`);
  }
  if (['tiktok', 'threads', 'youtube', 'x', 'discord'].includes(platform) && !publicReply) {
    throw fail(400, 'public_reply_required', `Aturan ${platform} wajib public_reply_text karena balasannya publik, bukan DM`);
  }
  const name = String(input.name ?? existing.name ?? '').trim();
  if (name.length > 100) throw fail(400, 'invalid_name', 'name maksimal 100 karakter');
  return {
    name: name || null, public_reply_text: publicReply || null,
    keyword, reply, platform, match_type: matchType, link_url: linkUrl,
    destination_id: destinationId,
    post_id: input.post_id !== undefined ? input.post_id || null : existing.post_id || null,
    enabled: input.enabled !== undefined ? (input.enabled ? 1 : 0) : (existing.enabled ?? 1),
  };
}

export async function listAutomations(env, userId, workspaceId) {
  const workspace = await resolveWorkspace(env, userId, workspaceId);
  const { results } = await env.DB.prepare(
    'SELECT * FROM automations WHERE workspace_id = ? ORDER BY created_at DESC'
  ).bind(workspace.id).all();
  const data = [];
  for (const a of results) {
    const stats = await env.DB.prepare(
      `SELECT status, COUNT(*) AS n FROM automation_runs WHERE automation_id = ? GROUP BY status`
    ).bind(a.id).all();
    data.push({ ...publicAutomation(a), runs: Object.fromEntries(stats.results.map((r) => [r.status, Number(r.n)])) });
  }
  return { workspace_id: workspace.id, data };
}

async function validateDestination(env, userId, workspace, fields) {
  if (['tiktok', 'threads', 'youtube', 'x', 'discord'].includes(fields.platform) && !fields.destination_id) {
    throw fail(400, 'destination_required', `Aturan ${fields.platform} wajib memilih akun tujuan`);
  }
  if (!fields.destination_id) return;
  const dest = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(fields.destination_id).first().catch(() => null);
  if (!dest) throw fail(404, 'destination_not_found', 'Akun tujuan tidak ditemukan');
  if (dest.platform !== fields.platform) throw fail(400, 'destination_platform_mismatch', 'Akun tujuan tidak sesuai platform aturan');
  const owned = dest.user_id === userId || dest.workspace_id === workspace.id;
  if (!owned) throw fail(403, 'destination_not_owned', 'Akun tujuan bukan milik workspace ini');
}

async function assertNoDuplicate(env, workspaceId, fields, exceptId = null) {
  const dup = await env.DB.prepare(
    `SELECT id FROM automations WHERE workspace_id = ? AND enabled = 1 AND platform = ?
       AND lower(keyword) = lower(?) AND COALESCE(destination_id,'') = COALESCE(?,'')
       AND COALESCE(post_id,'') = COALESCE(?,'') AND id != ?`
  ).bind(workspaceId, fields.platform, fields.keyword, fields.destination_id, fields.post_id, exceptId || '').first();
  if (dup && fields.enabled) throw fail(409, 'duplicate_automation', 'Aturan aktif dengan kata kunci, akun, dan postingan yang sama sudah ada');
}

export async function createAutomation(env, userId, input = {}) {
  const workspace = await resolveWorkspace(env, userId, input.workspace_id);
  const fields = cleanAutomation(input);
  await validateDestination(env, userId, workspace, fields);
  await assertNoDuplicate(env, workspace.id, fields);
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM automations WHERE workspace_id = ?').bind(workspace.id).first();
  if (Number(count?.n || 0) >= 100) throw fail(409, 'automation_limit_reached', 'Maksimal 100 aturan otomasi per workspace');
  const automation = {
    id: crypto.randomUUID(), user_id: userId, workspace_id: workspace.id,
    ...fields, created_at: nowIso(), updated_at: nowIso(),
  };
  try {
    await env.DB.prepare(
      `INSERT INTO automations (id, keyword, reply, user_id, workspace_id, destination_id, platform, match_type, link_url, post_id, enabled, created_at, updated_at, name, public_reply_text)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(automation.id, automation.keyword, automation.reply, automation.user_id, automation.workspace_id,
      automation.destination_id, automation.platform, automation.match_type, automation.link_url,
      automation.post_id, automation.enabled, automation.created_at, automation.updated_at,
      automation.name, automation.public_reply_text).run();
  } catch (e) {
    if (/unique|constraint/i.test(String(e?.message || e))) throw fail(409, 'duplicate_automation', 'Aturan aktif yang sama sudah ada');
    throw e;
  }
  return publicAutomation(automation);
}

async function findAutomation(env, userId, id, workspaceId) {
  await ensureAutomationSchema(env);
  const automation = await env.DB.prepare('SELECT * FROM automations WHERE id = ?').bind(id).first();
  if (!automation || !automation.workspace_id) throw fail(404, 'automation_not_found', 'Otomatisasi tidak ditemukan');
  if (workspaceId && workspaceId !== 'main' && automation.workspace_id !== workspaceId) {
    throw fail(404, 'automation_not_found', 'Otomatisasi tidak ditemukan');
  }
  await resolveWorkspace(env, userId, automation.workspace_id);
  return automation;
}

export async function getAutomation(env, userId, id, workspaceId) {
  const automation = await findAutomation(env, userId, id, workspaceId);
  const stats = await env.DB.prepare(
    'SELECT status, COUNT(*) AS n FROM automation_runs WHERE automation_id = ? GROUP BY status'
  ).bind(automation.id).all();
  return { ...publicAutomation(automation), runs: Object.fromEntries(stats.results.map((r) => [r.status, Number(r.n)])) };
}

export async function updateAutomation(env, userId, id, input = {}) {
  const existing = await findAutomation(env, userId, id, input.workspace_id);
  const fields = cleanAutomation(input, existing);
  const workspace = await resolveWorkspace(env, userId, existing.workspace_id);
  await validateDestination(env, userId, workspace, fields);
  await assertNoDuplicate(env, existing.workspace_id, fields, existing.id);
  await env.DB.prepare(
    `UPDATE automations SET keyword = ?, reply = ?, destination_id = ?, platform = ?,
       match_type = ?, link_url = ?, post_id = ?, enabled = ?, updated_at = ?,
       name = ?, public_reply_text = ? WHERE id = ?`
  ).bind(fields.keyword, fields.reply, fields.destination_id, fields.platform, fields.match_type,
    fields.link_url, fields.post_id, fields.enabled, nowIso(),
    fields.name, fields.public_reply_text, existing.id).run();
  return publicAutomation({ ...existing, ...fields, updated_at: nowIso() });
}

export async function deleteAutomation(env, userId, id, workspaceId) {
  const automation = await findAutomation(env, userId, id, workspaceId);
  // Runs dipertahankan sebagai tombstone anti-duplikat: menghapus claim
  // processing membuka peluang DM kedua untuk komentar yang sama.
  await env.DB.prepare('DELETE FROM automations WHERE id = ?').bind(automation.id).run();
  return { ok: true, id: automation.id };
}

export function keywordMatches(text, keyword, matchType = 'contains') {
  const hay = String(text || '').trim().toLowerCase();
  const needle = String(keyword || '').trim().toLowerCase();
  if (!hay || !needle) return false;
  if (matchType === 'exact') return hay === needle;
  if (matchType === 'word') {
    const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^\\p{L}\\p{N}])${esc}([^\\p{L}\\p{N}]|$)`, 'u').test(hay);
  }
  return hay.includes(needle);
}

// Klaim atomik anti-spam: baris 'processing' dibuat SEBELUM kirim, jadi
// webhook + polling bersamaan tidak dobel kirim. Jangan mengulang DM tanpa kepastian hasil.
async function claimRun(env, automation, comment) {
  const existing = await env.DB.prepare(
    'SELECT id, status, comment_id FROM automation_runs WHERE automation_id = ? AND commenter_id = ? AND post_id = ?'
  ).bind(automation.id, comment.commenter_id || null, comment.post_id || null).first();
  if (!comment.commenter_id || !comment.post_id) return null;
  if (existing) {
    if (existing.status!=='failed' || !comment.id || existing.comment_id===comment.id) return null;
    const retry=await env.DB.prepare(`UPDATE automation_runs SET comment_id=?,commenter_name=?,status='processing',error=NULL,created_at=?
      WHERE id=? AND status='failed' AND comment_id IS NOT ?`).bind(comment.id,comment.commenter_name||null,nowIso(),existing.id,comment.id).run().catch(()=>null);
    return retry?.meta?.changes===1?existing.id:null;
  }
  const id = crypto.randomUUID();
  try {
    await env.DB.prepare(
      `INSERT INTO automation_runs (id, automation_id, comment_id, post_id, commenter_id, commenter_name, status, error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'processing', NULL, ?)`
    ).bind(id, automation.id, comment.id || null, comment.post_id || null,
      comment.commenter_id || null, comment.commenter_name || null, nowIso()).run();
    return id;
  } catch { return null; }
}

async function finishRun(env, runId, status, error = null, receipt = false) {
  // A late rejection must not reopen a quarantined DM for another send.
  const result=await env.DB.prepare("UPDATE automation_runs SET status = ?, error = ? WHERE id = ? AND (status='processing' OR (status='unknown' AND ?=1))")
    .bind(status, error, runId, status==='sent' && receipt ? 1 : 0).run().catch(() => null);
  return result?.meta?.changes===1;
}

// Akun nonaktif (super admin) menahan DM automation, sama seperti post
// terjadwal ditahan: pemilik aturan ATAU pemilik workspace nonaktif berarti
// tidak ada DM dan tidak ada balasan publik. Run tidak diklaim, jadi setelah
// akun diaktifkan lagi polling masih bisa memproses komentar yang belum
// kedaluwarsa. Database lama tanpa kolom status dianggap aktif.
export async function automationAccountDisabled(env, rule) {
  const ids = new Set();
  if (rule?.user_id) ids.add(rule.user_id);
  if (rule?.workspace_id) {
    const ws = await env.DB.prepare('SELECT user_id FROM workspaces WHERE id = ?')
      .bind(rule.workspace_id).first().catch(() => null);
    if (ws?.user_id) ids.add(ws.user_id);
  }
  for (const id of ids) {
    const row = await env.DB.prepare('SELECT status FROM users WHERE id = ?')
      .bind(id).first().catch(() => null);
    if (row?.status === 'disabled') return true;
  }
  return false;
}

// Proses satu komentar. sendDm(rule, comment, text) wajib; replyComment
// opsional untuk balasan publik. Aturan ber-destination/post_id tertentu
// TIDAK cocok bila komentar tidak membawa destination/post_id itu.
export async function processComment(env, comment, sendDm, replyComment = null) {
  await ensureAutomationSchema(env);
  const { results: rules } = await env.DB.prepare(
    'SELECT * FROM automations WHERE enabled = 1 AND platform = ? AND workspace_id IS NOT NULL'
  ).bind(comment.platform).all();
  const outcomes = [];
  for (const rule of rules) {
    if (rule.destination_id && rule.destination_id !== comment.destination_id) continue;
    if (rule.post_id && rule.post_id !== comment.post_id) continue;
    if (!rule.destination_id && rule.workspace_id !== comment.workspace_id) continue;
    if (!keywordMatches(comment.text, rule.keyword, rule.match_type)) continue;
    if (await automationAccountDisabled(env, rule)) {
      outcomes.push({ automation_id: rule.id, status: 'skipped_account_disabled' });
      continue;
    }
    const ownUsername = String(comment.account_username || '').replace(/^@/, '').toLowerCase();
    const commenterUsername = String(comment.commenter_username || '').replace(/^@/, '').toLowerCase();
    if ((comment.commenter_id && comment.account_id && String(comment.commenter_id) === String(comment.account_id))
      || comment.own_comment === true || (ownUsername && ownUsername === commenterUsername)) {
      outcomes.push({ automation_id: rule.id, status: 'skipped_own_comment' });
      continue;
    }
    // Balasan privat Meta hanya untuk komentar <= 7 hari; komentar lama
    // dari polling tidak boleh memicu DM basi.
    const created = comment.created_time ? Date.parse(comment.created_time) : NaN;
    if (!Number.isNaN(created) && Date.now() - created > 7 * 86400000) {
      outcomes.push({ automation_id: rule.id, status: 'skipped_old_comment' });
      continue;
    }
    const recent = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM automation_runs WHERE automation_id = ? AND status IN ('sent','processing','unknown')
         AND created_at >= datetime('now', '-1 hour')`
    ).bind(rule.id).first();
    if (Number(recent?.n || 0) >= 50) {
      outcomes.push({ automation_id: rule.id, status: 'skipped_rate_limit' });
      continue;
    }
    const text = ['tiktok', 'threads', 'youtube', 'x', 'discord'].includes(comment.platform)
      ? String(rule.public_reply_text || '').trim()
      : rule.link_url && !rule.reply.includes(rule.link_url)
        ? `${rule.reply}\n${rule.link_url}` : rule.reply;
    if (['tiktok', 'threads', 'youtube', 'x', 'discord'].includes(comment.platform) && !text) {
      outcomes.push({ automation_id: rule.id, status: 'skipped_public_reply_required' });
      continue;
    }
    const runId = await claimRun(env, rule, comment);
    if (!runId) {
      outcomes.push({ automation_id: rule.id, status: 'skipped_duplicate' });
      continue;
    }
    try {
      const result=await sendDm(rule, comment, text);
      const receipt=result?.message_id || result?.id;
      let publicStatus = null;
      if (!['tiktok', 'threads', 'youtube', 'x', 'discord'].includes(comment.platform) && rule.public_reply_text && replyComment) {
        try { await replyComment(rule, comment, rule.public_reply_text); publicStatus = 'sent'; }
        catch (e) { publicStatus = 'gagal, periksa izin dan komentar'; }
      }
      const recorded=await finishRun(env, runId, 'sent', publicStatus && publicStatus !== 'sent' ? 'DM terkirim; balasan publik ' + publicStatus : null, !!receipt);
      outcomes.push({ automation_id: rule.id, status: recorded?'sent':'unknown', public_reply: publicStatus });
    } catch (err) {
      const refused=err.code==='needs_reauth' || (err.status>=400 && err.status<500 && ![408,425].includes(err.status));
      const status=refused?'failed':'unknown';
      const error=refused?'Periksa izin, koneksi dan aturan DM.':'Periksa kotak masuk sebelum tindakan lain.';
      await finishRun(env,runId,status,error);
      outcomes.push({automation_id:rule.id,status,error});
    }
  }
  return outcomes;
}

export async function listAutomationRuns(env, userId, { workspace_id, automation_id, limit } = {}) {
  const workspace = await resolveWorkspace(env, userId, workspace_id);
  const lim = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const rows = automation_id
    ? await env.DB.prepare(
        `SELECT r.* FROM automation_runs r JOIN automations a ON a.id = r.automation_id
          WHERE a.workspace_id = ? AND r.automation_id = ? ORDER BY r.created_at DESC LIMIT ?`
      ).bind(workspace.id, automation_id, lim).all()
    : await env.DB.prepare(
        `SELECT r.* FROM automation_runs r JOIN automations a ON a.id = r.automation_id
          WHERE a.workspace_id = ? ORDER BY r.created_at DESC LIMIT ?`
      ).bind(workspace.id, lim).all();
  return { workspace_id: workspace.id, data: rows.results };
}

export function testAutomation(input = {}) {
  const fields = cleanAutomation({ keyword: 'LINK', dm_text: 'x', ...input });
  const text = String(input.text || '');
  const matched = keywordMatches(text, fields.keyword, fields.match_type);
  const dm = fields.link_url && !fields.reply.includes(fields.link_url)
    ? `${fields.reply}\n${fields.link_url}` : fields.reply;
  const publicPlatform = ['tiktok', 'threads', 'youtube', 'x', 'discord'].includes(fields.platform);
  return { matched, keyword: fields.keyword, match_type: fields.match_type, platform: fields.platform,
    action: publicPlatform ? 'public_reply' : 'dm',
    dm_preview: matched && !publicPlatform ? dm : null,
    public_reply_preview: matched ? fields.public_reply_text : null };
}

export async function recordInboxEvent(env, event) {
  await ensureAutomationSchema(env);
  await env.DB.prepare(
    'INSERT INTO inbox_events (id, platform, account_id, sender_id, kind, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(crypto.randomUUID(), event.platform || null, event.account_id || null,
    event.sender_id || null, event.kind || null,
    JSON.stringify(event.payload || {}).slice(0, 8000), nowIso()).run();
}

// Verifikasi tanda tangan webhook Meta (X-Hub-Signature-256, HMAC SHA-256).
export async function verifyMetaSignature(env, rawBody, signatureHeader) {
  if (!env.META_APP_SECRET) return { ok: false, reason: 'META_APP_SECRET belum dikonfigurasi di Worker' };
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return { ok: false, reason: 'Tanda tangan webhook tidak ada' };
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(env.META_APP_SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody)));
  const expected = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  const given = signatureHeader.slice(7).toLowerCase();
  if (given.length !== expected.length) return { ok: false, reason: 'Tanda tangan webhook tidak cocok' };
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0 ? { ok: true } : { ok: false, reason: 'Tanda tangan webhook tidak cocok' };
}
