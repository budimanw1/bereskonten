// Backend workspace BeresKonten: data asli per user, terisolasi antaruser.
// Workspace yang sama diekspos sebagai "profile" di API publik (padanan
// konsep profile Tebar): satu profile = satu workspace milik pemilik API key.
import { parseLimit, decodeCursor, pageResult } from './api-contract.js';

export const WORKSPACE_COLOURS = ['Default', 'Biru', 'Hijau', 'Kuning', 'Merah', 'Ungu', 'Pink', 'Cyan'];

function nowIso() { return new Date().toISOString(); }

async function addColumn(env, table, column, definition) {
  const { results } = await env.DB.prepare(`PRAGMA table_info(${table})`).all();
  if (!results.some((row) => row.name === column)) {
    // Dua request bersamaan bisa sama-sama melihat kolom belum ada.
    await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run()
      .catch((e) => { if (!/duplicate column/i.test(String(e?.message || e))) throw e; });
  }
}

export async function ensureWorkspaceSchema(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    colour TEXT NOT NULL DEFAULT 'Default',
    timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`).run();
  await addColumn(env, 'workspaces', 'is_default', 'INTEGER NOT NULL DEFAULT 0');
  await addColumn(env, 'workspaces', 'external_id', 'TEXT');
  await env.DB.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_workspaces_owner_external ON workspaces(user_id, external_id) WHERE external_id IS NOT NULL').run().catch(() => {});
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_workspaces_user ON workspaces(user_id, created_at)').run();
  await env.DB.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_workspaces_one_default ON workspaces(user_id) WHERE is_default = 1').run();

  // Relasi akun/tujuan ke workspace dan pemiliknya. Baris lama tanpa relasi
  // tidak diklaim ke user mana pun, jadi tidak bocor antaruser.
  const destinations = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'destinations'").first();
  if (destinations) {
    await addColumn(env, 'destinations', 'user_id', 'TEXT');
    await addColumn(env, 'destinations', 'workspace_id', 'TEXT');
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_destinations_workspace ON destinations(workspace_id)').run();
  }

  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS api_keys (
    id TEXT PRIMARY KEY, name TEXT, key_hash TEXT, user_id TEXT, created_at TEXT
  )`).run();
  await addColumn(env, 'api_keys', 'user_id', 'TEXT');
}

export function validateWorkspaceInput(input = {}) {
  const name = String(input.name || '').trim().replace(/\s+/g, ' ');
  const colour = String(input.colour || input.color || 'Default').trim();
  const timezone = String(input.timezone || 'Asia/Jakarta').trim();
  if (name.length < 2 || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) {
    return { error: 'Nama workspace wajib 2-80 karakter' };
  }
  if (!WORKSPACE_COLOURS.includes(colour)) return { error: 'Warna workspace tidak dikenal' };
  let validTimezone = false;
  try {
    validTimezone = Intl.supportedValuesOf('timeZone').includes(timezone);
  } catch {
    try { new Intl.DateTimeFormat('id-ID', { timeZone: timezone }); validTimezone = true; } catch {}
  }
  if (!validTimezone) return { error: 'Zona waktu tidak dikenal' };
  let externalId = null;
  if (input.external_id !== undefined && input.external_id !== null && input.external_id !== '') {
    externalId = String(input.external_id).trim();
    if (!externalId || externalId.length > 128 || /[\u0000-\u001f\u007f]/.test(externalId)) {
      return { error: 'external_id wajib 1-128 karakter tanpa karakter kontrol' };
    }
  }
  return { value: { name, colour, timezone, external_id: externalId } };
}

export async function ensureMainWorkspace(env, userId) {
  await ensureWorkspaceSchema(env);
  const existing = await env.DB.prepare(
    'SELECT * FROM workspaces WHERE user_id = ? AND is_default = 1 ORDER BY created_at LIMIT 1'
  ).bind(userId).first();
  if (existing) return existing;
  const workspace = {
    id: crypto.randomUUID(), user_id: userId, name: 'Main workspace',
    colour: 'Default', timezone: 'Asia/Jakarta', is_default: 1, created_at: nowIso(),
  };
  try {
    await env.DB.prepare(
      'INSERT INTO workspaces (id, user_id, name, colour, timezone, is_default, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(workspace.id, workspace.user_id, workspace.name, workspace.colour, workspace.timezone, 1, workspace.created_at).run();
    return workspace;
  } catch {
    // Balapan dua request: ambil Main yang dibuat request lain.
    return env.DB.prepare(
      'SELECT * FROM workspaces WHERE user_id = ? AND is_default = 1 ORDER BY created_at LIMIT 1'
    ).bind(userId).first();
  }
}

export async function listWorkspaces(env, userId) {
  await ensureMainWorkspace(env, userId);
  const hasDestinations = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'destinations'"
  ).first();
  const accountCount = hasDestinations
    ? '(SELECT COUNT(*) FROM destinations d WHERE d.workspace_id = w.id AND d.user_id = w.user_id)'
    : '0';
  const { results } = await env.DB.prepare(
    `SELECT w.id, w.name, w.colour, w.timezone, w.external_id, w.is_default, w.created_at,
            ${accountCount} AS account_count
       FROM workspaces w
      WHERE w.user_id = ?
      ORDER BY w.is_default DESC, w.created_at ASC`
  ).bind(userId).all();
  return results.map((row) => ({
    id: row.id,
    name: row.name,
    colour: row.colour,
    timezone: row.timezone,
    external_id: row.external_id || null,
    is_default: Boolean(row.is_default),
    account_count: Number(row.account_count || 0),
    created_at: row.created_at,
  }));
}

export async function createWorkspace(env, userId, input) {
  const checked = validateWorkspaceInput(input);
  if (checked.error) {
    const err = new Error(checked.error);
    err.code = 'invalid_workspace';
    err.status = 400;
    throw err;
  }
  await ensureMainWorkspace(env, userId);
  const workspace = {
    id: crypto.randomUUID(), ...checked.value, is_default: false, account_count: 0, created_at: nowIso(),
  };
  try {
    await env.DB.prepare(
      'INSERT INTO workspaces (id, user_id, name, colour, timezone, external_id, is_default, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
    ).bind(workspace.id, userId, workspace.name, workspace.colour, workspace.timezone, workspace.external_id, workspace.created_at).run();
  } catch (e) {
    if (workspace.external_id && /unique|constraint/i.test(String(e?.message || e))) {
      const err = new Error('external_id sudah dipakai profile lain milikmu');
      err.code = 'external_id_conflict'; err.status = 409; throw err;
    }
    throw e;
  }
  return workspace;
}

// --- Profile API (padanan workspace untuk klien API/agency) ---
// Hanya pemilik workspace yang boleh memakai profile API; anggota workspace
// bersama tetap memakai route workspace/dashboard sesuai role-nya.

function profileError(message, code, status) {
  const err = new Error(message); err.code = code; err.status = status; return err;
}

export function serializeProfile(row) {
  return {
    id: row.id,
    name: row.name,
    external_id: row.external_id || null,
    colour: row.colour,
    timezone: row.timezone,
    is_default: Boolean(row.is_default),
    account_count: Number(row.account_count || 0),
    created_at: row.created_at,
  };
}

async function profileRow(env, userId, idOrExternal) {
  await ensureWorkspaceSchema(env);
  const key = String(idOrExternal || '').trim();
  if (!key || key.length > 128) return null;
  if (key === 'main') return ensureMainWorkspace(env, userId);
  return env.DB.prepare(
    'SELECT * FROM workspaces WHERE user_id = ? AND (id = ? OR external_id = ?) ORDER BY (id = ?) DESC LIMIT 1'
  ).bind(userId, key, key, key).first().catch(() => null);
}

export async function getProfileWorkspace(env, userId, idOrExternal) {
  const row = await profileRow(env, userId, idOrExternal);
  if (!row) throw profileError('Profile tidak ditemukan', 'profile_not_found', 404);
  const listed = await listWorkspaces(env, userId);
  return serializeProfile(listed.find((w) => w.id === row.id) || row);
}

export async function listProfiles(env, userId, { external_id, limit, cursor } = {}) {
  await ensureMainWorkspace(env, userId);
  const pageLimit = parseLimit(limit, { fallback: 20, max: 100 });
  const after = decodeCursor(cursor);
  const clauses = ['w.user_id = ?'];
  const binds = [userId];
  if (external_id !== undefined && external_id !== null && external_id !== '') {
    clauses.push('w.external_id = ?'); binds.push(String(external_id));
  }
  if (after) {
    clauses.push('(w.created_at > ? OR (w.created_at = ? AND w.id > ?))');
    binds.push(after.created_at, after.created_at, after.id);
  }
  const hasDestinations = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'destinations'"
  ).first().catch(() => null);
  const accountCount = hasDestinations
    ? '(SELECT COUNT(*) FROM destinations d WHERE d.workspace_id = w.id AND d.user_id = w.user_id)'
    : '0';
  const { results } = await env.DB.prepare(
    `SELECT w.*, ${accountCount} AS account_count FROM workspaces w
      WHERE ${clauses.join(' AND ')}
      ORDER BY w.created_at ASC, w.id ASC LIMIT ?`
  ).bind(...binds, pageLimit + 1).all();
  return pageResult(results, pageLimit, serializeProfile);
}

export async function createProfile(env, userId, input = {}) {
  await ensureMainWorkspace(env, userId);
  const checked = validateWorkspaceInput(input);
  if (checked.error) throw profileError(checked.error, 'invalid_profile', 400);
  if (checked.value.external_id) {
    const idClash = await env.DB.prepare('SELECT id FROM workspaces WHERE user_id = ? AND id = ?')
      .bind(userId, checked.value.external_id).first().catch(() => null);
    if (idClash) throw profileError('external_id tidak boleh sama dengan id profile lain', 'external_id_conflict', 409);
    const existing = await profileRow(env, userId, checked.value.external_id);
    if (existing && existing.external_id === checked.value.external_id) {
      const listed = await listWorkspaces(env, userId);
      return { profile: serializeProfile(listed.find((w) => w.id === existing.id) || existing), created: false };
    }
  }
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM workspaces WHERE user_id = ?')
    .bind(userId).first().catch(() => null);
  if (Number(count?.n || 0) >= 1000) {
    throw profileError('Batas 1000 profile per pemilik tercapai', 'profile_limit_reached', 403);
  }
  try {
    const workspace = await createWorkspace(env, userId, input);
    return { profile: serializeProfile(workspace), created: true };
  } catch (e) {
    // Balapan dua request external_id sama: kembalikan yang menang.
    if (e?.code === 'external_id_conflict' && checked.value.external_id) {
      const existing = await profileRow(env, userId, checked.value.external_id);
      if (existing) return { profile: serializeProfile(existing), created: false };
    }
    throw e;
  }
}

export async function updateProfileWorkspace(env, userId, idOrExternal, input = {}) {
  const row = await profileRow(env, userId, idOrExternal);
  if (!row) throw profileError('Profile tidak ditemukan', 'profile_not_found', 404);
  const merged = {
    name: input.name !== undefined ? input.name : row.name,
    colour: input.colour !== undefined ? input.colour : (input.color !== undefined ? input.color : row.colour),
    timezone: input.timezone !== undefined ? input.timezone : row.timezone,
    external_id: input.external_id !== undefined ? input.external_id : row.external_id,
  };
  const checked = validateWorkspaceInput(merged);
  if (checked.error) throw profileError(checked.error, 'invalid_profile', 400);
  if (checked.value.external_id && checked.value.external_id !== row.id) {
    const idClash = await env.DB.prepare('SELECT id FROM workspaces WHERE user_id = ? AND id = ? AND id <> ?')
      .bind(userId, checked.value.external_id, row.id).first().catch(() => null);
    if (idClash) throw profileError('external_id tidak boleh sama dengan id profile lain', 'external_id_conflict', 409);
  }
  try {
    await env.DB.prepare(
      'UPDATE workspaces SET name = ?, colour = ?, timezone = ?, external_id = ? WHERE id = ? AND user_id = ?'
    ).bind(checked.value.name, checked.value.colour, checked.value.timezone,
      checked.value.external_id, row.id, userId).run();
  } catch (e) {
    if (/unique|constraint/i.test(String(e?.message || e))) {
      throw profileError('external_id sudah dipakai profile lain milikmu', 'external_id_conflict', 409);
    }
    throw e;
  }
  return getProfileWorkspace(env, userId, row.id);
}

// Hapus profile hanya bila benar-benar kosong. BeresKonten tidak menghapus
// akun/post/media klien diam-diam: klien harus memutus/menghapus isinya dulu.
export async function deleteProfileWorkspace(env, userId, idOrExternal) {
  const row = await profileRow(env, userId, idOrExternal);
  if (!row) throw profileError('Profile tidak ditemukan', 'profile_not_found', 404);
  if (row.is_default) {
    throw profileError('Profile utama (default) tidak bisa dihapus', 'profile_is_default', 409);
  }
  const blockers = [
    ['destinations', 'workspace_id'], ['posts', 'workspace_id'],
    ['connect_links', 'workspace_id'], ['ideas', 'workspace_id'],
    ['links', 'workspace_id'], ['automations', 'workspace_id'],
    ['media_assets', 'workspace_id'],
  ];
  for (const [table, column] of blockers) {
    const exists = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?"
    ).bind(table).first().catch(() => null);
    if (!exists) continue;
    const hasColumn = await env.DB.prepare(`PRAGMA table_info(${table})`).all()
      .then((r) => (r.results || []).some((c) => c.name === column)).catch(() => false);
    if (!hasColumn) continue;
    const found = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`)
      .bind(row.id).first().catch(() => null);
    if (Number(found?.n || 0) > 0) {
      throw profileError(
        `Profile masih berisi data (${table}). Putuskan akun dan hapus isinya dulu sebelum menghapus profile.`,
        'profile_not_empty', 409);
    }
  }
  const members = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspace_members'"
  ).first().catch(() => null);
  if (members) {
    const others = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM workspace_members WHERE workspace_id = ? AND user_id <> ?'
    ).bind(row.id, userId).first().catch(() => null);
    if (Number(others?.n || 0) > 0) {
      throw profileError('Profile masih punya anggota lain. Keluarkan anggotanya dulu.', 'profile_not_empty', 409);
    }
  }
  const statements = [];
  for (const table of ['workspace_posting_times', 'workspace_members', 'workspace_invites']) {
    const exists = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?"
    ).bind(table).first().catch(() => null);
    if (exists) statements.push(env.DB.prepare(`DELETE FROM ${table} WHERE workspace_id = ?`).bind(row.id));
  }
  statements.push(env.DB.prepare('DELETE FROM workspaces WHERE id = ? AND user_id = ? AND is_default = 0').bind(row.id, userId));
  const results = await env.DB.batch(statements);
  if ((results.at(-1)?.meta?.changes ?? 0) !== 1) {
    throw profileError('Profile tidak ditemukan', 'profile_not_found', 404);
  }
  return { id: row.id, external_id: row.external_id || null, deleted: true };
}
