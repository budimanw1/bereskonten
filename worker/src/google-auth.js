// Login Google (Gmail) BeresKonten — halaman masuk + OAuth + sesi.
// Dipakai index.js lewat handleGoogleAuth(request, env, url, path):
// mengembalikan Response untuk /login dan /auth/google/*, atau null kalau bukan rute ini.
// Butuh secret Cloudflare GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET.

import { A11Y_CSS } from './a11y-css.js';
const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const TRIAL_DAYS = 14;
const SESSION_DAYS = 30;

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const GOOGLE_G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>';

export function loginPage({ message = '' } = {}) {
  const banner = message
    ? `<p class="banner" role="alert">${esc(message)}</p>`
    : '';
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Masuk | BeresKonten</title>
<meta name="description" content="Masuk ke BeresKonten dengan akun Google. Konten tayang, urusan beres.">
<style>
  * { box-sizing: border-box; margin: 0; }
  body {
    min-height: 100dvh; display: grid; place-items: center; padding: 24px 16px;
    font: 15px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; color: #1C2C50;
    background:
      radial-gradient(circle at 85% -10%, rgba(236,67,128,.35), transparent 55%),
      radial-gradient(circle at -10% 110%, rgba(236,67,128,.18), transparent 50%),
      linear-gradient(160deg, #16223f, #1C2C50 55%, #24365f);
  }
  .card {
    width: min(420px, 100%); background: #fff; border-radius: 22px;
    padding: clamp(28px, 6vw, 40px); text-align: center;
    box-shadow: 0 24px 60px rgba(6, 12, 30, .45);
  }
  .logo { font-size: 30px; font-weight: 800; letter-spacing: -.8px; }
  .logo span { color: #EC4380; }
  .tagline { color: #586680; font-size: 13px; margin-top: 2px; }
  h1 { font-size: 21px; letter-spacing: -.4px; margin: 26px 0 6px; }
  .sub { color: #586680; font-size: 14px; }
  .banner {
    margin-top: 18px; padding: 12px 14px; border-radius: 12px; text-align: left;
    background: #fff2d8; color: #7a5200; font-size: 13.5px; border: 1px solid #f0dcab;
  }
  .google-btn {
    display: flex; align-items: center; justify-content: center; gap: 12px;
    margin-top: 24px; padding: 13px 18px; border-radius: 14px;
    border: 1.5px solid #d6ddeb; background: #fff; color: #1C2C50;
    font-weight: 650; font-size: 15.5px; text-decoration: none;
    transition: border-color .15s, box-shadow .15s, transform .15s;
  }
  .google-btn:hover { border-color: #EC4380; box-shadow: 0 8px 24px rgba(236,67,128,.18); transform: translateY(-1px); }
  .google-btn:focus-visible { outline: 3px solid #2563eb; outline-offset: 3px; }
  .google-btn svg { width: 22px; height: 22px; flex: none; }
  .trial { margin-top: 16px; font-size: 13px; color: #586680; }
  .trial b { color: #bc215b; }
  .back { display: inline-block; margin-top: 26px; font-size: 13.5px; color: #586680; text-decoration: none; }
  .back:hover { color: #EC4380; }
  .legal { margin-top: 14px; font-size: 12px; color: #8a97ad; }
  .legal a { color: #8a97ad; }
  ${A11Y_CSS}
</style>
</head>
<body>
  <main class="card">
    <p class="logo">Beres<span>Konten</span></p>
    <p class="tagline">Konten tayang, urusan beres.</p>
    <h1>Masuk ke BeresKonten</h1>
    <p class="sub">Satu akun buat jadwalkan dan terbitkan konten ke TikTok, Instagram, Threads, dan Fanspage.</p>
    ${banner}
    <a class="google-btn" href="/auth/google/start">${GOOGLE_G}Masuk dengan Google</a>
    <p class="trial">atau pakai email</p>
    <form method="post" action="/login" style="text-align:left;margin-top:14px">
      <label for="f-email" style="display:block;font-weight:650;font-size:13.5px">Email</label><input id="f-email" name="email" type="email" required autocomplete="email" style="width:100%;margin:6px 0 12px;padding:12px;border:1.5px solid #d6ddeb;border-radius:12px;font:inherit">
      <label for="f-password" style="display:block;font-weight:650;font-size:13.5px">Kata sandi</label><input id="f-password" name="password" type="password" required autocomplete="current-password" style="width:100%;margin:6px 0 14px;padding:12px;border:1.5px solid #d6ddeb;border-radius:12px;font:inherit">
      <button type="submit" style="width:100%;padding:13px;border:0;border-radius:14px;background:#b81c58;color:#fff;min-height:44px;font:inherit;font-weight:700;cursor:pointer">Masuk</button>
    </form>
    <p class="trial">Belum punya akun? <a href="/register" style="color:#bc215b;font-weight:650">Daftar gratis</a> — langsung dapat <b>Pro Trial 14 hari</b>, tanpa kartu kredit.</p>
    <a class="back" href="/">&larr; Kembali ke beranda</a>
    <p class="legal">Dengan masuk, kamu menyetujui <a href="/terms">Syarat Layanan</a> dan <a href="/privacy">Kebijakan Privasi</a> BeresKonten.</p>
  </main>
</body>
</html>`;
}

function redirectUri(request, url) {
  const host = request.headers.get('x-forwarded-host') || url.host;
  return 'https://' + host + '/auth/google/callback';
}

function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

const NOT_CONFIGURED = 'Login Google belum dikonfigurasi di server BeresKonten (GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET belum diset), jadi tombol ini belum bisa dipakai. Coba lagi nanti, ya.';

function htmlResponse(body, status = 200) {
  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

export async function ensureAuthTables(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, email TEXT UNIQUE, name TEXT, picture TEXT, provider TEXT,
    trial_ends_at TEXT, created_at TEXT, updated_at TEXT)`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, user_id TEXT, expires_at TEXT, created_at TEXT)`).run();
  // Migrasi aman kolom auth email: tambah hanya yang belum ada.
  const cols = await env.DB.prepare('PRAGMA table_info(users)').all().catch(() => ({ results: [] }));
  const have = new Set((cols.results || []).map((c) => c.name));
  for (const [name, type] of [['password_hash','TEXT'],['email_verified_at','TEXT'],['verify_token_hash','TEXT'],['verify_token_expires_at','TEXT'],['account_type','TEXT'],['onboarded_at','TEXT']]) {
    if (!have.has(name)) await env.DB.prepare(`ALTER TABLE users ADD COLUMN ${name} ${type}`).run().catch(() => {});
  }
}

async function upsertGoogleUser(env, profile) {
  await ensureAuthTables(env);
  const nowIso = new Date().toISOString();
  const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(profile.email).first();
  if (existing) {
    await env.DB.prepare('UPDATE users SET name = ?, picture = ?, provider = ?, email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?')
      .bind(profile.name || '', profile.picture || '', 'google', nowIso, nowIso, existing.id).run();
    return existing.id;
  }
  const id = crypto.randomUUID();
  const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare('INSERT INTO users (id, email, name, picture, provider, trial_ends_at, email_verified_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, profile.email, profile.name || '', profile.picture || '', 'google', trialEndsAt, nowIso, nowIso, nowIso).run();
  return id;
}

export async function createSession(env, userId) {
  const id = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(id, userId, expiresAt, new Date().toISOString()).run();
  return id;
}

export async function handleGoogleAuth(request, env, url, path) {
  if (path === '/login') {
    const message = url.searchParams.get('error') || (googleConfigured(env) ? '' : NOT_CONFIGURED);
    return htmlResponse(loginPage({ message }));
  }

  if (path === '/auth/google/start') {
    if (!googleConfigured(env)) return htmlResponse(loginPage({ message: NOT_CONFIGURED }));
    const state = crypto.randomUUID();
    const authUrl = GOOGLE_AUTH_URL + '?' + new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri(request, url),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    }).toString();
    return new Response(null, {
      status: 302,
      headers: {
        location: authUrl,
        'set-cookie': `bk_oauth_state=${state}; Path=/auth/google; Max-Age=600; HttpOnly; Secure; SameSite=Lax`,
      },
    });
  }

  if (path === '/auth/google/callback') {
    const fail = (message) => htmlResponse(loginPage({ message }), 400);
    if (!googleConfigured(env)) return htmlResponse(loginPage({ message: NOT_CONFIGURED }));
    if (url.searchParams.get('error')) return fail('Login Google dibatalkan atau ditolak. Kamu bisa coba lagi kapan saja.');
    const code = url.searchParams.get('code');
    if (!code) return fail('Kode dari Google tidak ada. Coba masuk lagi dari tombol di bawah.');
    const cookieState = ((request.headers.get('cookie') || '').match(/bk_oauth_state=([0-9a-f-]{36})/) || [])[1];
    if (cookieState && url.searchParams.get('state') !== cookieState) {
      return fail('Sesi login tidak cocok, mungkin kedaluwarsa. Coba masuk lagi.');
    }

    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri(request, url),
        grant_type: 'authorization_code',
      }),
    });
    const token = await tokenRes.json().catch(() => ({}));
    if (!token.access_token) return fail('Google menolak kode login ini. Coba masuk lagi.');

    const profileRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { authorization: 'Bearer ' + token.access_token },
    });
    const profile = await profileRes.json().catch(() => ({}));
    if (!profile.email) return fail('Profil Google tidak memuat email, jadi akun BeresKonten belum bisa dibuat.');

    const userId = await upsertGoogleUser(env, profile);
    const sessionId = await createSession(env, userId);
    const headers = new Headers({ location: '/dashboard' });
    headers.append('set-cookie', `bk_session=${sessionId}; Path=/; Max-Age=${SESSION_DAYS * 24 * 60 * 60}; HttpOnly; Secure; SameSite=Lax`);
    headers.append('set-cookie', 'bk_oauth_state=; Path=/auth/google; Max-Age=0; HttpOnly; Secure; SameSite=Lax');
    return new Response(null, { status: 302, headers });
  }

  return null;
}

// --- Sesi login (cookie bk_session -> sessions -> users) ---
export function sessionIdFromRequest(request) {
  return ((request.headers.get('cookie') || '').match(/bk_session=([0-9a-f-]{36})/) || [])[1] || null;
}

export async function currentUser(env, request) {
  const sessionId = sessionIdFromRequest(request);
  if (!sessionId) return null;
  try {
    await ensureAuthTables(env);
    const row = await env.DB.prepare(
      `SELECT u.id, u.email, u.name, u.picture, u.provider, u.trial_ends_at, u.email_verified_at, u.account_type, u.onboarded_at, u.created_at,
              s.expires_at AS session_expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`
    ).bind(sessionId).first();
    if (!row) return null;
    if (row.session_expires_at && new Date(row.session_expires_at).getTime() <= Date.now()) {
      await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run().catch(() => {});
      return null;
    }
    const trialMs = row.trial_ends_at ? new Date(row.trial_ends_at).getTime() - Date.now() : 0;
    return { ...row, session_id: sessionId, trial_days_left: Math.max(0, Math.ceil(trialMs / 86400000)), trial_active: trialMs > 0 };
  } catch (e) { return null; }
}

export async function destroySession(env, request) {
  const sessionId = sessionIdFromRequest(request);
  if (sessionId) { try { await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run(); } catch (e) {} }
}

export function userProfileHtml(user) {
  if (!user) return '';
  const trial = user.trial_active
    ? `Pro Trial · sisa <b>${user.trial_days_left} hari</b>`
    : 'Pro Trial sudah berakhir';
  const pic = user.picture ? `<img src="${esc(user.picture)}" alt="Foto profil ${esc(user.name || user.email)}" width="40" height="40" style="border-radius:50%;object-fit:cover;flex:none">` : '';
  return `<div style="display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #e1e6ef;border-radius:16px;padding:12px 16px;margin:0 0 16px;font:14px system-ui;color:#1C2C50">${pic}<div style="min-width:0"><b>${esc(user.name || user.email)}</b><br><span style="color:#47566e">${esc(user.email)}</span><br><span style="color:#bc215b">${trial}</span></div><a href="/auth/logout" style="margin-left:auto;font-weight:650;color:#bc215b;display:inline-flex;align-items:center;min-height:44px;padding:0 8px">Keluar</a></div>`;
}
