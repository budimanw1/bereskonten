// Backend workspace BeresKonten: data asli per user, terisolasi antaruser.
export const WORKSPACE_COLOURS = ['Default', 'Biru', 'Hijau', 'Kuning', 'Merah', 'Ungu', 'Pink', 'Cyan'];

function nowIso() { return new Date().toISOString(); }

async function addColumn(env, table, column, definition) {
  const { results } = await env.DB.prepare(`PRAGMA table_info(${table})`).all();
  if (!results.some((row) => row.name === column)) {
    await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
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
  return { value: { name, colour, timezone } };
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
    `SELECT w.id, w.name, w.colour, w.timezone, w.is_default, w.created_at,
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
  await env.DB.prepare(
    'INSERT INTO workspaces (id, user_id, name, colour, timezone, is_default, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)'
  ).bind(workspace.id, userId, workspace.name, workspace.colour, workspace.timezone, workspace.created_at).run();
  return workspace;
}
