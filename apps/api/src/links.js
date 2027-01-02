// Backend link pendek BeresKonten: slug pilihan, redirect /l/<slug>
// mencatat klik, statistik per hari, terikat user + workspace.
// Link lama tanpa user/workspace tidak diklaim ke siapa pun, tapi redirect
// lamanya tetap jalan agar tautan yang sudah tersebar tidak mati.
import { ensureMainWorkspace } from './workspaces.js';
import { ensureMemberSchema } from './workspace-members.js';
import { isPrivateOrLocalHost } from './http-security.js';

const nowIso = () => new Date().toISOString();
const RESERVED = new Set(['api', 'dashboard', 'login', 'register', 'docs', 'mcp', 'health', 'l', 'invite', 'connect', 'auth', 'welcome', 'terms', 'privacy']);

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

export async function ensureLinkSchema(env) {
  await ensureMemberSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS links (
    id TEXT PRIMARY KEY, url TEXT, clicks INTEGER DEFAULT 0, created_at TEXT
  )`).run();
  await addColumn(env, 'links', 'slug', 'TEXT');
  await addColumn(env, 'links', 'user_id', 'TEXT');
  await addColumn(env, 'links', 'workspace_id', 'TEXT');
  await addColumn(env, 'links', 'title', 'TEXT');
  await addColumn(env, 'links', 'updated_at', 'TEXT');
  await env.DB.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_links_slug ON links(slug) WHERE slug IS NOT NULL').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_links_ws ON links(workspace_id, created_at)').run();
  // Slug lama = id lama, agar /l/<id> yang sudah tersebar tetap jalan.
  await env.DB.prepare('UPDATE links SET slug = id WHERE slug IS NULL').run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS link_clicks (
    id TEXT PRIMARY KEY,
    link_id TEXT NOT NULL,
    slug TEXT,
    clicked_at TEXT NOT NULL,
    referrer TEXT,
    user_agent TEXT
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_link_clicks_link ON link_clicks(link_id, clicked_at)').run();
}

async function resolveWorkspace(env, userId, workspaceId) {
  await ensureLinkSchema(env);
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

export function cleanSlug(value) {
  const slug = String(value || '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-_]{1,59}$/.test(slug)) {
    throw fail(400, 'invalid_slug', 'Slug wajib 2-60 karakter huruf kecil, angka, strip, atau garis bawah');
  }
  if (RESERVED.has(slug)) throw fail(400, 'invalid_slug', 'Slug itu dipakai halaman BeresKonten, pilih slug lain');
  return slug;
}

function cleanUrl(value) {
  const raw = String(value || '').trim();
  let parsed;
  try { parsed = new URL(raw); } catch { throw fail(400, 'invalid_url', 'url wajib alamat lengkap, mis. https://contoh.id/produk'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || isPrivateOrLocalHost(parsed.hostname)) {
    throw fail(400, 'invalid_url', 'url wajib alamat publik http/https tanpa kredensial dan bukan host lokal/privat');
  }
  return parsed.toString();
}

const publicLink = (l, origin) => ({
  id: l.id, slug: l.slug, url: l.url, title: l.title || null,
  workspace_id: l.workspace_id, clicks: Number(l.clicks || 0),
  short_url: origin ? `${origin}/l/${l.slug}` : `/l/${l.slug}`,
  created_at: l.created_at, updated_at: l.updated_at || null,
});

async function slugTaken(env, slug, exceptId) {
  const row = await env.DB.prepare('SELECT id FROM links WHERE slug = ?').bind(slug).first();
  return row && row.id !== exceptId;
}

function randomSlug() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(7));
  return [...bytes].map((b) => chars[b % chars.length]).join('');
}

export async function listLinks(env, userId, workspaceId, origin) {
  const workspace = await resolveWorkspace(env, userId, workspaceId);
  const { results } = await env.DB.prepare(
    'SELECT * FROM links WHERE workspace_id = ? ORDER BY created_at DESC'
  ).bind(workspace.id).all();
  return { workspace_id: workspace.id, data: results.map((l) => publicLink(l, origin)) };
}

export async function createLink(env, userId, input = {}, origin) {
  const workspace = await resolveWorkspace(env, userId, input.workspace_id);
  const url = cleanUrl(input.url);
  let slug = input.slug ? cleanSlug(input.slug) : null;
  if (slug && await slugTaken(env, slug)) throw fail(409, 'slug_taken', 'Slug sudah dipakai, pilih slug lain');
  if (!slug) {
    for (let i = 0; i < 10 && !slug; i++) {
      const candidate = randomSlug();
      if (!await slugTaken(env, candidate)) slug = candidate;
    }
    if (!slug) throw fail(500, 'slug_failed', 'Gagal membuat slug, coba lagi');
  }
  const link = {
    id: crypto.randomUUID(), slug, url,
    title: input.title ? String(input.title).trim().slice(0, 120) : null,
    user_id: userId, workspace_id: workspace.id, clicks: 0,
    created_at: nowIso(), updated_at: nowIso(),
  };
  await env.DB.prepare(
    'INSERT INTO links (id, slug, url, title, user_id, workspace_id, clicks, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)'
  ).bind(link.id, link.slug, link.url, link.title, link.user_id, link.workspace_id, link.created_at, link.updated_at).run();
  return publicLink(link, origin);
}

async function findLink(env, userId, idOrSlug, workspaceId) {
  await ensureLinkSchema(env);
  const link = await env.DB.prepare('SELECT * FROM links WHERE id = ? OR slug = ?')
    .bind(idOrSlug, idOrSlug).first();
  if (!link || !link.workspace_id) throw fail(404, 'link_not_found', 'Link tidak ditemukan');
  if (workspaceId && workspaceId !== 'main' && link.workspace_id !== workspaceId) {
    throw fail(404, 'link_not_found', 'Link tidak ditemukan');
  }
  await resolveWorkspace(env, userId, link.workspace_id);
  return link;
}

export async function getLink(env, userId, idOrSlug, workspaceId, origin) {
  return publicLink(await findLink(env, userId, idOrSlug, workspaceId), origin);
}

export async function updateLink(env, userId, idOrSlug, input = {}, origin) {
  const link = await findLink(env, userId, idOrSlug, input.workspace_id);
  const url = input.url !== undefined ? cleanUrl(input.url) : link.url;
  const title = input.title !== undefined
    ? (input.title ? String(input.title).trim().slice(0, 120) : null) : link.title;
  let slug = link.slug;
  if (input.slug !== undefined && input.slug !== link.slug) {
    slug = cleanSlug(input.slug);
    if (await slugTaken(env, slug, link.id)) throw fail(409, 'slug_taken', 'Slug sudah dipakai, pilih slug lain');
  }
  await env.DB.prepare('UPDATE links SET url = ?, title = ?, slug = ?, updated_at = ? WHERE id = ?')
    .bind(url, title, slug, nowIso(), link.id).run();
  return publicLink({ ...link, url, title, slug, updated_at: nowIso() }, origin);
}

export async function deleteLink(env, userId, idOrSlug, workspaceId) {
  const link = await findLink(env, userId, idOrSlug, workspaceId);
  await env.DB.prepare('DELETE FROM link_clicks WHERE link_id = ?').bind(link.id).run();
  await env.DB.prepare('DELETE FROM links WHERE id = ?').bind(link.id).run();
  return { ok: true, id: link.id, slug: link.slug };
}

export async function linkStats(env, userId, idOrSlug, { workspace_id, days = 30, origin } = {}) {
  const link = await findLink(env, userId, idOrSlug, workspace_id);
  const span = Math.max(1, Math.min(365, Math.trunc(Number(days)) || 30));
  const since = new Date(Date.now() - (span - 1) * 86400000).toISOString().slice(0, 10);
  const { results } = await env.DB.prepare(
    `SELECT substr(clicked_at, 1, 10) AS day, COUNT(*) AS clicks
       FROM link_clicks WHERE link_id = ? AND substr(clicked_at, 1, 10) >= ?
      GROUP BY day ORDER BY day`
  ).bind(link.id, since).all();
  const byDay = Object.fromEntries(results.map((r) => [r.day, Number(r.clicks)]));
  const daily = [];
  for (let i = span - 1; i >= 0; i--) {
    const day = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    daily.push({ day, clicks: byDay[day] || 0 });
  }
  const { results: recent } = await env.DB.prepare(
    'SELECT clicked_at, referrer, user_agent FROM link_clicks WHERE link_id = ? ORDER BY clicked_at DESC LIMIT 20'
  ).bind(link.id).all();
  return {
    link: publicLink(link, origin),
    total_clicks: Number(link.clicks || 0),
    days: span,
    daily,
    recent_clicks: recent,
  };
}

// Redirect publik /l/<slug>: catat klik lalu 302 ke tujuan.
export async function handleShortLink(env, request, slug) {
  await ensureLinkSchema(env);
  const link = await env.DB.prepare('SELECT * FROM links WHERE slug = ? OR id = ?')
    .bind(slug, slug).first();
  if (!link || !link.url) {
    return new Response('Link tidak ditemukan', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
  try { cleanUrl(link.url); } catch { return new Response('Link tidak ditemukan', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } }); }
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM link_clicks WHERE link_id=? AND clicked_at>=?").bind(link.id, new Date(Date.now()-60000).toISOString()).first().catch(()=>({n:0}));
  if (Number(recent?.n||0) >= 120) return new Response(null, { status: 302, headers: { location: link.url, 'cache-control': 'no-store' } });
  const referrer = (request.headers.get('referer') || '').slice(0, 500) || null;
  const userAgent = (request.headers.get('user-agent') || '').slice(0, 200) || null;
  await env.DB.prepare(
    'INSERT INTO link_clicks (id, link_id, slug, clicked_at, referrer, user_agent) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(crypto.randomUUID(), link.id, link.slug, nowIso(), referrer, userAgent).run();
  await env.DB.prepare('UPDATE links SET clicks = COALESCE(clicks, 0) + 1 WHERE id = ?').bind(link.id).run();
  return new Response(null, { status: 302, headers: { location: link.url, 'cache-control': 'no-store' } });
}
