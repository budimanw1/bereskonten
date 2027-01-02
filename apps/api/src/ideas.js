// Backend Ideas BeresKonten: papan kolom per workspace, terisolasi antaruser.
// Kolom bawaan: Ideas, In progress, Ready. Ide lama tanpa user/workspace
// tidak diklaim ke siapa pun agar tidak bocor antaruser.
import { ensureWorkspaceSchema, ensureMainWorkspace } from './workspaces.js';
import { ensureMemberSchema, accessibleWorkspaces } from './workspace-members.js';
import { ensureAccountSchema, legacyOwnerId, canAccessDestination } from './accounts.js';
import { validatePublicHttpsUrl } from './http-security.js';
import { reservePostQuota, releasePostQuota } from '../../../packages/shared/src/backend-hardening.js';

export const DEFAULT_IDEA_COLUMNS = ['Ideas', 'In progress', 'Ready'];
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

export async function ensureIdeaSchema(env) {
  await ensureMemberSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS idea_columns (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    workspace_id TEXT NOT NULL,
    name TEXT NOT NULL,
    position REAL NOT NULL DEFAULT 0,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_idea_columns_ws ON idea_columns(workspace_id, position)').run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS ideas (
    id TEXT PRIMARY KEY, text TEXT, created_at TEXT
  )`).run();
  await addColumn(env, 'ideas', 'user_id', 'TEXT');
  await addColumn(env, 'ideas', 'workspace_id', 'TEXT');
  await addColumn(env, 'ideas', 'column_id', 'TEXT');
  await addColumn(env, 'ideas', 'position', 'REAL NOT NULL DEFAULT 0');
  await addColumn(env, 'ideas', 'post_id', 'TEXT');
  await addColumn(env, 'ideas', 'updated_at', 'TEXT');
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ideas_ws ON ideas(workspace_id, column_id, position)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ideas_user ON ideas(user_id, created_at)').run();
}

// Workspace yang boleh diakses user: miliknya atau dia anggotanya.
// Tanpa workspace_id (atau 'main') = Main workspace milik user.
async function resolveWorkspace(env, userId, workspaceId) {
  await ensureIdeaSchema(env);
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

async function ensureDefaultColumns(env, userId, workspace) {
  const { results } = await env.DB.prepare(
    'SELECT * FROM idea_columns WHERE workspace_id = ? ORDER BY position, created_at'
  ).bind(workspace.id).all();
  const byName = new Map(results.map((c) => [c.name, c]));
  const columns = [...results];
  for (let i = 0; i < DEFAULT_IDEA_COLUMNS.length; i++) {
    const name = DEFAULT_IDEA_COLUMNS[i];
    if (byName.has(name)) continue;
    const col = {
      id: crypto.randomUUID(), user_id: workspace.user_id, workspace_id: workspace.id,
      name, position: i * 1024, is_default: 1, created_at: nowIso(), updated_at: nowIso(),
    };
    await env.DB.prepare(
      'INSERT INTO idea_columns (id, user_id, workspace_id, name, position, is_default, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)'
    ).bind(col.id, col.user_id, col.workspace_id, col.name, col.position, col.created_at, col.updated_at).run();
    columns.push(col);
  }
  return columns.sort((a, b) => a.position - b.position || String(a.created_at).localeCompare(String(b.created_at)));
}

const publicColumn = (c) => ({
  id: c.id, workspace_id: c.workspace_id, name: c.name,
  position: Number(c.position), is_default: Boolean(c.is_default),
  created_at: c.created_at, updated_at: c.updated_at || null,
});
const publicIdea = (i) => ({
  id: i.id, text: i.text, workspace_id: i.workspace_id, column_id: i.column_id,
  position: Number(i.position || 0), post_id: i.post_id || null,
  created_at: i.created_at, updated_at: i.updated_at || null,
});

async function board(env, userId, workspaceId) {
  const workspace = await resolveWorkspace(env, userId, workspaceId);
  const columns = await ensureDefaultColumns(env, userId, workspace);
  const { results: ideas } = await env.DB.prepare(
    'SELECT * FROM ideas WHERE workspace_id = ? ORDER BY column_id, position, created_at'
  ).bind(workspace.id).all();
  return { workspace, columns, ideas };
}

export async function listIdeas(env, userId, workspaceId) {
  const { workspace, columns, ideas } = await board(env, userId, workspaceId);
  return {
    workspace_id: workspace.id,
    columns: columns.map((c) => ({
      ...publicColumn(c),
      ideas: ideas.filter((i) => i.column_id === c.id).map(publicIdea),
    })),
    data: ideas.map(publicIdea),
  };
}

export async function listIdeaColumns(env, userId, workspaceId) {
  const { workspace, columns, ideas } = await board(env, userId, workspaceId);
  return {
    workspace_id: workspace.id,
    data: columns.map((c) => ({
      ...publicColumn(c),
      idea_count: ideas.filter((i) => i.column_id === c.id).length,
    })),
  };
}

function cleanName(value, label) {
  const name = String(value || '').trim().replace(/\s+/g, ' ');
  if (name.length < 1 || name.length > 60 || /[\u0000-\u001f\u007f]/.test(name)) {
    throw fail(400, 'invalid_name', `${label} wajib 1-60 karakter`);
  }
  return name;
}

export async function createIdeaColumn(env, userId, input = {}) {
  const workspace = await resolveWorkspace(env, userId, input.workspace_id);
  await ensureDefaultColumns(env, userId, workspace);
  const name = cleanName(input.name, 'Nama kolom');
  const dup = await env.DB.prepare(
    'SELECT id FROM idea_columns WHERE workspace_id = ? AND lower(name) = lower(?)'
  ).bind(workspace.id, name).first();
  if (dup) throw fail(409, 'column_exists', 'Kolom dengan nama itu sudah ada di workspace ini');
  const max = await env.DB.prepare(
    'SELECT MAX(position) AS m FROM idea_columns WHERE workspace_id = ?'
  ).bind(workspace.id).first();
  const col = {
    id: crypto.randomUUID(), user_id: userId, workspace_id: workspace.id, name,
    position: Number.isFinite(Number(input.position)) && input.position !== undefined
      ? Number(input.position) : Number(max?.m ?? -1024) + 1024,
    is_default: 0, created_at: nowIso(), updated_at: nowIso(),
  };
  await env.DB.prepare(
    'INSERT INTO idea_columns (id, user_id, workspace_id, name, position, is_default, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)'
  ).bind(col.id, col.user_id, col.workspace_id, col.name, col.position, col.created_at, col.updated_at).run();
  return publicColumn(col);
}

export async function getIdea(env, userId, ideaId, workspaceId) {
  return publicIdea(await findIdea(env, userId, ideaId, workspaceId));
}

export async function updateIdeaColumn(env, userId, columnId, input = {}) {
  const workspace = await resolveWorkspace(env, userId, input.workspace_id);
  const col = await env.DB.prepare(
    'SELECT * FROM idea_columns WHERE id = ? AND workspace_id = ?'
  ).bind(columnId, workspace.id).first();
  if (!col) throw fail(404, 'column_not_found', 'Kolom tidak ditemukan');
  const name = input.name !== undefined ? cleanName(input.name, 'Nama kolom') : col.name;
  const position = input.position !== undefined && Number.isFinite(Number(input.position))
    ? Number(input.position) : col.position;
  await env.DB.prepare('UPDATE idea_columns SET name = ?, position = ?, updated_at = ? WHERE id = ?')
    .bind(name, position, nowIso(), col.id).run();
  return publicColumn({ ...col, name, position, updated_at: nowIso() });
}

export async function deleteIdeaColumn(env, userId, columnId, workspaceId) {
  const workspace = await resolveWorkspace(env, userId, workspaceId);
  const columns = await ensureDefaultColumns(env, userId, workspace);
  const col = columns.find((c) => c.id === columnId);
  if (!col) throw fail(404, 'column_not_found', 'Kolom tidak ditemukan');
  if (col.is_default) throw fail(409, 'default_column', 'Kolom bawaan tidak bisa dihapus');
  const fallback = columns.find((c) => c.id !== col.id);
  const max = await env.DB.prepare(
    'SELECT MAX(position) AS m FROM ideas WHERE workspace_id = ? AND column_id = ?'
  ).bind(workspace.id, fallback.id).first();
  // Ide di kolom yang dihapus dipindah ke kolom pertama, tidak ikut terhapus.
  const { results: moved } = await env.DB.prepare(
    'SELECT id FROM ideas WHERE workspace_id = ? AND column_id = ? ORDER BY position, created_at'
  ).bind(workspace.id, col.id).all();
  let pos = Number(max?.m ?? -1024) + 1024;
  for (const row of moved) {
    await env.DB.prepare('UPDATE ideas SET column_id = ?, position = ?, updated_at = ? WHERE id = ?')
      .bind(fallback.id, pos, nowIso(), row.id).run();
    pos += 1024;
  }
  await env.DB.prepare('DELETE FROM idea_columns WHERE id = ?').bind(col.id).run();
  return { ok: true, id: col.id, moved_ideas: moved.length, moved_to_column_id: fallback.id };
}

function cleanText(value) {
  const text = String(value ?? '').trim();
  if (!text || text.length > 5000) throw fail(400, 'invalid_text', 'text ide wajib 1-5000 karakter');
  return text;
}

async function pickColumn(env, workspace, columns, columnId) {
  if (!columnId) return columns[0];
  const col = columns.find((c) => c.id === columnId)
    || await env.DB.prepare('SELECT * FROM idea_columns WHERE id = ? AND workspace_id = ?')
      .bind(columnId, workspace.id).first();
  if (!col) throw fail(404, 'column_not_found', 'Kolom tidak ditemukan di workspace ini');
  return col;
}

async function nextPosition(env, workspaceId, columnId) {
  const max = await env.DB.prepare(
    'SELECT MAX(position) AS m FROM ideas WHERE workspace_id = ? AND column_id = ?'
  ).bind(workspaceId, columnId).first();
  return Number(max?.m ?? -1024) + 1024;
}

export async function createIdea(env, userId, input = {}) {
  const workspace = await resolveWorkspace(env, userId, input.workspace_id);
  const columns = await ensureDefaultColumns(env, userId, workspace);
  const column = await pickColumn(env, workspace, columns, input.column_id);
  const idea = {
    id: crypto.randomUUID(), text: cleanText(input.text), user_id: userId,
    workspace_id: workspace.id, column_id: column.id,
    position: input.position !== undefined && Number.isFinite(Number(input.position))
      ? Number(input.position)
      : await nextPosition(env, workspace.id, column.id),
    post_id: null, created_at: nowIso(), updated_at: nowIso(),
  };
  await env.DB.prepare(
    'INSERT INTO ideas (id, text, user_id, workspace_id, column_id, position, post_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)'
  ).bind(idea.id, idea.text, idea.user_id, idea.workspace_id, idea.column_id, idea.position, idea.created_at, idea.updated_at).run();
  return publicIdea(idea);
}

// Ide hanya terlihat bila user anggota workspace-nya.
async function findIdea(env, userId, ideaId, workspaceId) {
  await ensureIdeaSchema(env);
  const idea = await env.DB.prepare('SELECT * FROM ideas WHERE id = ?').bind(ideaId).first();
  if (!idea || !idea.workspace_id) throw fail(404, 'idea_not_found', 'Ide tidak ditemukan');
  if (workspaceId && workspaceId !== 'main' && idea.workspace_id !== workspaceId) {
    throw fail(404, 'idea_not_found', 'Ide tidak ditemukan');
  }
  await resolveWorkspace(env, userId, idea.workspace_id);
  return idea;
}

export async function updateIdea(env, userId, ideaId, input = {}) {
  const idea = await findIdea(env, userId, ideaId, input.workspace_id);
  if (input.column_id && input.column_id !== idea.column_id) {
    return moveIdea(env, userId, ideaId, input);
  }
  const text = input.text !== undefined ? cleanText(input.text) : idea.text;
  const position = input.position !== undefined && Number.isFinite(Number(input.position))
    ? Number(input.position) : idea.position;
  await env.DB.prepare('UPDATE ideas SET text = ?, position = ?, updated_at = ? WHERE id = ?')
    .bind(text, position, nowIso(), idea.id).run();
  return publicIdea({ ...idea, text, position, updated_at: nowIso() });
}

export async function deleteIdea(env, userId, ideaId, workspaceId) {
  const idea = await findIdea(env, userId, ideaId, workspaceId);
  await env.DB.prepare('DELETE FROM ideas WHERE id = ?').bind(idea.id).run();
  return { ok: true, id: idea.id };
}

// Pindah ide antar kolom. position = indeks tujuan (0 = paling atas) bila
// diberikan; tanpa position ide ditaruh di bawah kolom tujuan.
export async function moveIdea(env, userId, ideaId, input = {}) {
  const idea = await findIdea(env, userId, ideaId, input.workspace_id);
  const workspace = await resolveWorkspace(env, userId, idea.workspace_id);
  const columns = await ensureDefaultColumns(env, userId, workspace);
  const target = await pickColumn(env, workspace, columns, input.column_id || idea.column_id);
  const text = input.text !== undefined ? cleanText(input.text) : idea.text;

  const { results: targetIdeas } = await env.DB.prepare(
    'SELECT * FROM ideas WHERE workspace_id = ? AND column_id = ? AND id != ? ORDER BY position, created_at'
  ).bind(workspace.id, target.id, idea.id).all();
  let index = targetIdeas.length;
  if (input.position !== undefined && Number.isFinite(Number(input.position))) {
    index = Math.max(0, Math.min(targetIdeas.length, Math.trunc(Number(input.position))));
  }
  targetIdeas.splice(index, 0, { ...idea, text, column_id: target.id });
  for (let i = 0; i < targetIdeas.length; i++) {
    await env.DB.prepare('UPDATE ideas SET text = ?, column_id = ?, position = ?, updated_at = ? WHERE id = ?')
      .bind(targetIdeas[i].id === idea.id ? text : targetIdeas[i].text, target.id, i * 1024, nowIso(), targetIdeas[i].id).run();
  }
  // Rapikan urutan kolom asal bila ide berpindah kolom.
  if (idea.column_id && idea.column_id !== target.id) {
    const { results: sourceIdeas } = await env.DB.prepare(
      'SELECT id FROM ideas WHERE workspace_id = ? AND column_id = ? ORDER BY position, created_at'
    ).bind(workspace.id, idea.column_id).all();
    for (let i = 0; i < sourceIdeas.length; i++) {
      await env.DB.prepare('UPDATE ideas SET position = ? WHERE id = ?')
        .bind(i * 1024, sourceIdeas[i].id).run();
    }
  }
  const moved = await env.DB.prepare('SELECT * FROM ideas WHERE id = ?').bind(idea.id).first();
  return publicIdea(moved);
}

// Ubah ide jadi postingan draf. Tujuan posting opsional; draf tanpa tujuan
// bisa dilengkapi nanti di composer. Destination di-scope: hanya milik user
// ini, di workspace yang bisa dia akses, atau legacy milik user paling awal.
export async function ideaToPost(env, userId, ideaId, input = {}) {
  const idea = await findIdea(env, userId, ideaId, input.workspace_id);
  const destinationIds = Array.isArray(input.destination_ids) ? input.destination_ids : [];
  if (destinationIds.length) {
    await ensureAccountSchema(env).catch(() => {});
    const wsIds = (await accessibleWorkspaces(env, { id: userId }).catch(() => [])).map((w) => w.id);
    const legacyOwner = await legacyOwnerId(env);
    for (const id of destinationIds) {
      const found = await env.DB.prepare(
        'SELECT id, user_id, workspace_id FROM destinations WHERE id = ?'
      ).bind(id).first().catch(() => null);
      if (!found) throw fail(400, 'unknown_destination', `Destination ${id} tidak ditemukan`);
      if (!canAccessDestination(found, userId, wsIds, legacyOwner)) {
        throw fail(403, 'destination_forbidden', `Destination ${id} bukan milikmu`);
      }
    }
  }
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY, text TEXT, media_url TEXT, destination_ids TEXT,
    caption_variants TEXT, expires_at TEXT, status TEXT, created_at TEXT, updated_at TEXT
  )`).run();
  await addColumn(env, 'posts', 'user_id', 'TEXT');
  await addColumn(env, 'posts', 'workspace_id', 'TEXT');
  const post = {
    id: crypto.randomUUID(),
    text: input.text !== undefined ? cleanText(input.text) : idea.text,
    media_url: input.media_url ? validatePublicHttpsUrl(input.media_url, 'media_url').toString() : null,
    destination_ids: destinationIds,
    status: 'draft',
    user_id: userId,
    workspace_id: idea.workspace_id,
    created_at: nowIso(),
    updated_at: nowIso(),
  };
  await reservePostQuota(env, userId, 1);
  try {
    await env.DB.prepare(
      'INSERT INTO posts (id, text, media_url, destination_ids, caption_variants, expires_at, status, user_id, workspace_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)'
    ).bind(post.id, post.text, post.media_url, JSON.stringify(destinationIds), '{}', 'draft',
      post.user_id, post.workspace_id, post.created_at, post.updated_at).run();
  } catch (e) { await releasePostQuota(env, userId, 1); throw e; }
  await env.DB.prepare('UPDATE ideas SET post_id = ?, updated_at = ? WHERE id = ?')
    .bind(post.id, nowIso(), idea.id).run();
  return { idea: publicIdea({ ...idea, post_id: post.id }), post };
}
