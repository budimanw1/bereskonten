// Backend inbox + otomatisasi komentar BeresKonten (Facebook & Instagram).
// Aturan kata kunci komentar -> DM berisi tautan ke pengomentar, anti-spam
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
  ]) await addColumn(env, 'automations', col, def);
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_automations_ws ON automations(workspace_id, enabled)').run();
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
  dm_text: a.reply, reply: a.reply, link_url: a.link_url || null,
  post_id: a.post_id || null, enabled: Boolean(a.enabled),
  created_at: a.created_at, updated_at: a.updated_at || null,
});

function cleanAutomation(input, existing = {}) {
  const keyword = String(input.keyword ?? existing.keyword ?? '').trim();
  if (!keyword || keyword.length > 100) throw fail(400, 'invalid_keyword', 'keyword wajib 1-100 karakter');
  const reply = String(input.dm_text ?? input.reply ?? existing.reply ?? '').trim();
  if (!reply || reply.length > 1000) throw fail(400, 'invalid_reply', 'dm_text/reply wajib 1-1000 karakter');
  const platform = String(input.platform ?? existing.platform ?? 'instagram').toLowerCase();
  if (!['facebook', 'instagram'].includes(platform)) {
    throw fail(400, 'invalid_platform', 'platform harus facebook atau instagram');
  }
  const matchType = String(input.match_type ?? existing.match_type ?? 'contains').toLowerCase();
  if (!['contains', 'exact'].includes(matchType)) {
    throw fail(400, 'invalid_match_type', 'match_type harus contains atau exact');
  }
  let linkUrl = input.link_url !== undefined ? input.link_url : existing.link_url;
  if (linkUrl) {
    try {
      const parsed = new URL(String(linkUrl).trim());
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error();
      linkUrl = parsed.toString();
    } catch { throw fail(400, 'invalid_link_url', 'link_url wajib alamat http/https lengkap'); }
  } else linkUrl = null;
  return {
    keyword, reply, platform, match_type: matchType, link_url: linkUrl,
    destination_id: input.destination_id !== undefined ? input.destination_id || null : existing.destination_id || null,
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

export async function createAutomation(env, userId, input = {}) {
  const workspace = await resolveWorkspace(env, userId, input.workspace_id);
  const fields = cleanAutomation(input);
  const automation = {
    id: crypto.randomUUID(), user_id: userId, workspace_id: workspace.id,
    ...fields, created_at: nowIso(), updated_at: nowIso(),
  };
  await env.DB.prepare(
    `INSERT INTO automations (id, keyword, reply, user_id, workspace_id, destination_id, platform, match_type, link_url, post_id, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(automation.id, automation.keyword, automation.reply, automation.user_id, automation.workspace_id,
    automation.destination_id, automation.platform, automation.match_type, automation.link_url,
    automation.post_id, automation.enabled, automation.created_at, automation.updated_at).run();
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

export async function updateAutomation(env, userId, id, input = {}) {
  const existing = await findAutomation(env, userId, id, input.workspace_id);
  const fields = cleanAutomation(input, existing);
  await env.DB.prepare(
    `UPDATE automations SET keyword = ?, reply = ?, destination_id = ?, platform = ?,
       match_type = ?, link_url = ?, post_id = ?, enabled = ?, updated_at = ? WHERE id = ?`
  ).bind(fields.keyword, fields.reply, fields.destination_id, fields.platform, fields.match_type,
    fields.link_url, fields.post_id, fields.enabled, nowIso(), existing.id).run();
  return publicAutomation({ ...existing, ...fields, updated_at: nowIso() });
}

export async function deleteAutomation(env, userId, id, workspaceId) {
  const automation = await findAutomation(env, userId, id, workspaceId);
  await env.DB.prepare('DELETE FROM automation_runs WHERE automation_id = ?').bind(automation.id).run();
  await env.DB.prepare('DELETE FROM automations WHERE id = ?').bind(automation.id).run();
  return { ok: true, id: automation.id };
}

export function keywordMatches(text, keyword, matchType = 'contains') {
  const hay = String(text || '').trim().toLowerCase();
  const needle = String(keyword || '').trim().toLowerCase();
  if (!hay || !needle) return false;
  if (matchType === 'exact') return hay === needle;
  return hay.includes(needle);
}

async function recordRun(env, automation, comment, status, error = null) {
  try {
    await env.DB.prepare(
      `INSERT INTO automation_runs (id, automation_id, comment_id, post_id, commenter_id, commenter_name, status, error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(crypto.randomUUID(), automation.id, comment.id || null, comment.post_id || null,
      comment.commenter_id || null, comment.commenter_name || null, status, error, nowIso()).run();
    return true;
  } catch {
    return false; // anti-spam: pengguna ini sudah pernah diproses untuk postingan ini
  }
}

// Proses satu komentar. sendDm(automation, comment, text) dikirim pemanggil
// karena token platform dipegang index.js.
export async function processComment(env, comment, sendDm) {
  await ensureAutomationSchema(env);
  const { results: rules } = await env.DB.prepare(
    'SELECT * FROM automations WHERE enabled = 1 AND platform = ? AND workspace_id IS NOT NULL'
  ).bind(comment.platform).all();
  const outcomes = [];
  for (const rule of rules) {
    if (rule.destination_id && comment.destination_id && rule.destination_id !== comment.destination_id) continue;
    if (rule.post_id && comment.post_id && rule.post_id !== comment.post_id) continue;
    if (!keywordMatches(comment.text, rule.keyword, rule.match_type)) continue;
    if (comment.commenter_id && comment.account_id && String(comment.commenter_id) === String(comment.account_id)) {
      outcomes.push({ automation_id: rule.id, status: 'skipped_own_comment' });
      continue;
    }
    const already = await env.DB.prepare(
      'SELECT id, status FROM automation_runs WHERE automation_id = ? AND commenter_id = ? AND post_id = ?'
    ).bind(rule.id, comment.commenter_id || null, comment.post_id || null).first();
    if (already) {
      outcomes.push({ automation_id: rule.id, status: 'skipped_duplicate' });
      continue;
    }
    const text = rule.link_url && !rule.reply.includes(rule.link_url)
      ? `${rule.reply}\n${rule.link_url}` : rule.reply;
    try {
      await sendDm(rule, comment, text);
      await recordRun(env, rule, comment, 'sent');
      outcomes.push({ automation_id: rule.id, status: 'sent' });
    } catch (err) {
      await recordRun(env, rule, comment, 'failed', err.message);
      outcomes.push({ automation_id: rule.id, status: 'failed', error: err.message });
    }
  }
  return outcomes;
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
