// Dashboard master admin BeresKonten: hanya admin (env ADMIN_EMAILS atau is_admin=1).
import { currentUser } from './google-auth.js';
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function count(env, sql) { try { const r = await env.DB.prepare(sql).first(); return Number(r?.n || 0); } catch { return 0; } }
export async function handleAdmin(env, request, path) {
  if (path !== '/admin') return null;
  const user = await currentUser(env, request).catch(() => null);
  if (!user) return new Response(null, { status: 302, headers: { location: '/login' } });
  try { await env.DB.prepare('ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0').run(); } catch {}
  const admins = String(env.ADMIN_EMAILS || 'devnoca@gmail.com').toLowerCase().split(',').map(s => s.trim());
  const row = await env.DB.prepare('SELECT is_admin FROM users WHERE id=?').bind(user.id).first().catch(() => null);
  if (!admins.includes(String(user.email || '').toLowerCase()) && !row?.is_admin)
    return new Response('Khusus admin.', { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const [users, workspaces, accounts, posts, scheduled, published] = await Promise.all([
    count(env, 'SELECT COUNT(*) n FROM users'), count(env, 'SELECT COUNT(*) n FROM workspaces'),
    count(env, 'SELECT COUNT(*) n FROM destinations'), count(env, 'SELECT COUNT(*) n FROM posts'),
    count(env, "SELECT COUNT(*) n FROM posts WHERE status='scheduled'"), count(env, "SELECT COUNT(*) n FROM posts WHERE status IN ('published','sent')"),
  ]);
  let list = [];
  try { list = (await env.DB.prepare(`SELECT u.name,u.email,u.provider,u.plan,u.trial_ends_at,u.created_at,
    (SELECT COUNT(*) FROM destinations d WHERE d.user_id=u.id) accounts,
    (SELECT COUNT(*) FROM posts p WHERE p.user_id=u.id) posts FROM users u ORDER BY u.created_at DESC LIMIT 100`).all()).results || []; } catch {}
  const card = (t, v) => `<div style="background:#fff;border:1px solid #e2e6ed;border-radius:8px;padding:16px"><div style="color:#4a5568">${t}</div><div style="font-size:28px;font-weight:700;color:#14213d">${v}</div></div>`;
  const rows = list.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.provider)}</td><td>${esc(u.plan || (u.trial_ends_at && new Date(u.trial_ends_at) > new Date() ? 'Pro Trial' : 'Free'))}</td><td>${esc(u.trial_ends_at ? String(u.trial_ends_at).slice(0,10) : '-')}</td><td>${u.accounts}</td><td>${u.posts}</td><td>${esc(String(u.created_at||'').slice(0,10))}</td></tr>`).join('');
  return new Response(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Admin · BeresKonten</title><link rel="icon" href="/favicon.ico"></head>
<body style="font-family:system-ui,sans-serif;background:#f6f7fa;margin:0;padding:24px;color:#14213d"><main style="max-width:1100px;margin:auto">
<h1>Dashboard Master Admin</h1><p><a href="/dashboard">Kembali ke dashboard</a></p>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px">${card('Pengguna',users)}${card('Workspace',workspaces)}${card('Akun sosial',accounts)}${card('Post',posts)}${card('Terjadwal',scheduled)}${card('Terbit',published)}</div>
<h2>Pengguna</h2><div style="overflow:auto;background:#fff;border:1px solid #e2e6ed;border-radius:8px"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Nama</th><th>Email</th><th>Login</th><th>Paket</th><th>Trial sampai</th><th>Akun</th><th>Post</th><th>Daftar</th></tr></thead><tbody>${rows}</tbody></table></div>
<style>th,td{padding:10px;text-align:left;border-bottom:1px solid #e2e6ed}</style></main></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
