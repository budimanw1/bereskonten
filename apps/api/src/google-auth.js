// Login Google (Gmail) BeresKonten — halaman masuk + OAuth + sesi.
// Dipakai index.js lewat handleGoogleAuth(request, env, url, path):
// mengembalikan Response untuk /login dan /auth/google/*, atau null kalau bukan rute ini.
// Butuh secret Cloudflare GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET.

import { authDocument } from '../../../packages/ui/src/auth-card.js';
import { GOOGLE_G } from '../../../packages/ui/src/auth-css.js';
import { claimTrial, requestIp } from './trial-guard.js';
import { trustedHost } from './http-security.js';
const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const TRIAL_DAYS = 14;
const SESSION_DAYS = 30;

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));



export function loginPage({ message = '', email = '' } = {}) {
  const banner = message
    ? `<p class="banner" role="alert">${esc(message)}</p>`
    : '';
  return authDocument({
    title: 'Masuk ke BeresKonten', split: true, login: true,
    sub: 'Selamat datang kembali.',
    inner: `${banner}
    <a class="google-btn" href="/auth/google/start">${GOOGLE_G}Masuk dengan Google</a>
    <p class="divider">atau pakai email</p>
    <form class="auth-form" method="post" action="/login">
      <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" required autocomplete="username" value="${esc(email)}"></div>
      <div class="field"><label for="f-password">Kata sandi</label><input id="f-password" name="password" type="password" required autocomplete="current-password"></div>
      <button class="btn" type="submit">Masuk</button>
    </form>
    <p class="trial switch">Belum punya akun? <a href="/register">Daftar gratis</a></p>
    `,
  });
}

function redirectUri(request, url) {
  const host = trustedHost(request, url);
  const scheme = host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https';
  return scheme + '://' + host + '/auth/google/callback';
}

function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

const NOT_CONFIGURED = 'Masuk dengan Google belum tersedia. Gunakan email dan kata sandi jika sudah terdaftar.';

function htmlResponse(body, status = 200) {
  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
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
  for (const [name, type] of [['password_hash','TEXT'],['email_verified_at','TEXT'],['verify_token_hash','TEXT'],['verify_token_expires_at','TEXT'],['account_type','TEXT'],['onboarded_at','TEXT'],['mode',"TEXT NOT NULL DEFAULT 'creator'"],['timezone',"TEXT NOT NULL DEFAULT 'Asia/Jakarta'"],['preferences_json','TEXT'],['google_sub','TEXT'],['google_email','TEXT'],['google_connected_at','TEXT'],['status',"TEXT NOT NULL DEFAULT 'active'"],['disabled_at','TEXT'],['is_admin','INTEGER DEFAULT 0'],['plan','TEXT'],['plan_expires_at','TEXT']]) {
    if (!have.has(name)) await env.DB.prepare(`ALTER TABLE users ADD COLUMN ${name} ${type}`).run().catch(() => {});
  }
}

async function upsertGoogleUser(env, profile, request = null) {
  profile = { ...profile, email: String(profile.email || '').trim().toLowerCase() };
  await ensureAuthTables(env);
  const nowIso = new Date().toISOString();
  const bySub = profile.sub
    ? await env.DB.prepare('SELECT id, provider, password_hash, email_verified_at, trial_ends_at FROM users WHERE google_sub = ?').bind(profile.sub).first()
    : null;
  const existing = bySub || await env.DB.prepare('SELECT id, provider, password_hash, email_verified_at, trial_ends_at FROM users WHERE lower(email) = ?').bind(profile.email).first();
  if (existing) {
    // Pre-hijacking guard: akun email BELUM terverifikasi bisa didaftarkan
    // penyerang dengan kata sandinya. Login Google pemilik asli tidak boleh
    // mempertahankan kata sandi itu; cabut kata sandi, token, dan sesi lama.
    const unverified = !existing.email_verified_at && existing.password_hash;
    if (unverified) {
      await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(existing.id).run().catch(()=>{});
      await env.DB.prepare('UPDATE users SET password_hash=NULL, verify_token_hash=NULL, verify_token_expires_at=NULL WHERE id=?').bind(existing.id).run().catch(()=>{});
      await env.DB.prepare('UPDATE users SET reset_token_hash=NULL, reset_token_expires_at=NULL, reset_token_issued_at=NULL WHERE id=?').bind(existing.id).run().catch(()=>{});
    }
    const provider = !unverified && existing.password_hash ? (existing.provider || 'email') : 'google';
    await env.DB.prepare('UPDATE users SET name = COALESCE(NULLIF(name, \'\'), ?), picture = COALESCE(NULLIF(picture, \'\'), ?), provider = ?, google_sub = COALESCE(google_sub, ?), google_email = COALESCE(google_email, ?), google_connected_at = COALESCE(google_connected_at, ?), email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?')
      .bind(profile.name || '', profile.picture || '', provider, profile.sub || null, profile.email, nowIso, nowIso, nowIso, existing.id).run();
    if (unverified) {
      await env.DB.prepare('DELETE FROM trial_claims WHERE user_id = ?').bind(existing.id).run().catch(() => {});
      await env.DB.prepare('UPDATE users SET trial_ends_at = NULL WHERE id = ?').bind(existing.id).run().catch(() => {});
      existing.trial_ends_at = null;
    }
    if (!existing.trial_ends_at) {
      const trialEndsAt = await claimTrial(env, { userId: existing.id, email: profile.email, googleSub: profile.sub, ip: requestIp(request), days: TRIAL_DAYS }).catch(() => null);
      if (trialEndsAt) await env.DB.prepare('UPDATE users SET trial_ends_at = ? WHERE id = ? AND trial_ends_at IS NULL').bind(trialEndsAt, existing.id).run().catch(() => {});
    }
    return existing.id;
  }
  const id = crypto.randomUUID();
  try {
    await env.DB.prepare('INSERT INTO users (id, email, name, picture, provider, google_sub, google_email, google_connected_at, trial_ends_at, email_verified_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, profile.email, profile.name || '', profile.picture || '', 'google', profile.sub || null, profile.email, nowIso, null, nowIso, nowIso, nowIso).run();
    const trialEndsAt = await claimTrial(env, { userId: id, email: profile.email, googleSub: profile.sub, ip: requestIp(request), days: TRIAL_DAYS }).catch(() => null);
    if (trialEndsAt) await env.DB.prepare('UPDATE users SET trial_ends_at = ? WHERE id = ? AND trial_ends_at IS NULL').bind(trialEndsAt, id).run().catch(() => {});
    return id;
  } catch (e) {
    // Login pertama bersamaan: yang kalah balapan memakai akun pemenang.
    const winner = (profile.sub
      ? await env.DB.prepare('SELECT id, provider, password_hash, email_verified_at, trial_ends_at FROM users WHERE google_sub = ?').bind(profile.sub).first().catch(() => null)
      : null)
      || await env.DB.prepare('SELECT id, provider, password_hash, email_verified_at, trial_ends_at FROM users WHERE lower(email) = ?').bind(profile.email).first().catch(() => null);
    if (winner) {
      // Pemenang balapan bisa baris email belum terverifikasi: normalisasi sama.
      if (!winner.email_verified_at && winner.password_hash) {
        await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(winner.id).run().catch(()=>{});
        await env.DB.prepare('UPDATE users SET password_hash=NULL, provider=?, google_sub=COALESCE(google_sub,?), google_email=COALESCE(google_email,?), email_verified_at=COALESCE(email_verified_at,?), verify_token_hash=NULL, verify_token_expires_at=NULL, updated_at=? WHERE id=?')
          .bind('google', profile.sub || null, profile.email, nowIso, nowIso, winner.id).run().catch(()=>{});
        await env.DB.prepare('UPDATE users SET reset_token_hash=NULL, reset_token_expires_at=NULL, reset_token_issued_at=NULL WHERE id=?').bind(winner.id).run().catch(()=>{});
      }
      return winner.id;
    }
    throw e;
  }
}

export async function createSession(env, userId) {
  // Akun yang dinonaktifkan super admin tidak bisa membuat sesi baru,
  // lewat jalur login mana pun (Google, email, konfirmasi email).
  await ensureAuthTables(env).catch(() => {});
  const owner = await env.DB.prepare('SELECT status FROM users WHERE id = ?')
    .bind(userId).first();
  if (!owner) throw new Error('Pemilik sesi tidak tersedia');
  if (owner.status === 'disabled') {
    throw Object.assign(new Error('Akun ini dinonaktifkan oleh admin BeresKonten. Hubungi admin bila ini keliru.'),
      { code: 'account_disabled', status: 403 });
  }
  // Cookie memegang token acak 32 byte; database hanya menyimpan hash
  // SHA-256-nya, jadi kebocoran database tidak membocorkan sesi hidup.
  const token = [...crypto.getRandomValues(new Uint8Array(32))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(await sessionStorageId(token), userId, expiresAt, new Date().toISOString()).run();
  return token;
}

export async function handleGoogleAuth(request, env, url, path) {
  if (path === '/login') {
    const message = url.searchParams.has('error') ? 'Masuk belum berhasil. Coba lagi.' : (googleConfigured(env) ? '' : NOT_CONFIGURED);
    return htmlResponse(loginPage({ message }));
  }

  if (path === '/auth/google/start' || path === '/auth/google/connect') {
    if (!googleConfigured(env)) return htmlResponse(loginPage({ message: NOT_CONFIGURED }));
    // intent=connect: user yang sudah login menautkan Google ke akunnya.
    // Sesi utama tidak diganti; callback kembali ke pengaturan.
    const connect = path === '/auth/google/connect' || url.searchParams.get('intent') === 'connect';
    if (connect && !(await currentUser(env, request))) {
      return new Response(null, { status: 302, headers: { location: '/login' } });
    }
    const state = (connect ? 'connect:' : '') + crypto.randomUUID();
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
    const cookieState = ((request.headers.get('cookie') || '').match(/bk_oauth_state=((?:connect:)?[0-9a-f-]{36})/) || [])[1];
    // CSRF: cookie state wajib ada dan cocok persis. Callback tanpa cookie
    // (mis. tautan login yang dibuat penyerang) ditolak sebelum tukar kode.
    if (!cookieState || url.searchParams.get('state') !== cookieState) {
      return fail('Sesi login tidak cocok, mungkin kedaluwarsa. Coba masuk lagi.');
    }

    const tokenRes = await fetch(GOOGLE_TOKEN_URL, { redirect: 'error',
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
    if (!tokenRes.ok || !token.access_token) return fail('Google menolak kode login ini. Coba masuk lagi.');

    const profileRes = await fetch(GOOGLE_USERINFO_URL, { redirect: 'error',
      headers: { authorization: 'Bearer ' + token.access_token },
    });
    const profile = await profileRes.json().catch(() => ({}));
    if (!profileRes.ok || !profile.sub || !profile.email) return fail('Profil Google tidak memuat email, jadi akun BeresKonten belum bisa dibuat.');
    // Email Google yang belum terverifikasi tidak boleh dicocokkan ke akun
    // BeresKonten yang sudah ada (pengambilalihan akun lewat email sama).
    if (!(profile.email_verified === true || profile.email_verified === 'true')) {
      return fail('Email akun Google ini belum terverifikasi di Google, jadi belum bisa dipakai masuk. Verifikasi dulu di Google lalu coba lagi.');
    }

    if (String(url.searchParams.get('state') || '').startsWith('connect:')) {
      const me = await currentUser(env, request);
      const back = (q) => new Response(null, { status: 302, headers: { location: '/dashboard/settings?' + q, 'set-cookie': 'bk_oauth_state=; Path=/auth/google; Max-Age=0; HttpOnly; Secure; SameSite=Lax' } });
      if (!me) return back('error=session_expired');
      await ensureAuthTables(env);
      const clash = await env.DB.prepare('SELECT id FROM users WHERE id != ? AND (google_sub = ? OR email = ? OR google_email = ?)')
        .bind(me.id, profile.sub || '', profile.email, profile.email).first();
      if (clash) return back('error=google_conflict');
      const nowIso = new Date().toISOString();
      await env.DB.prepare(`UPDATE users SET google_sub = ?, google_email = ?, google_connected_at = ?,
          picture = COALESCE(NULLIF(picture, ''), ?),
          email_verified_at = CASE WHEN email = ? THEN COALESCE(email_verified_at, ?) ELSE email_verified_at END,
          updated_at = ? WHERE id = ?`)
        .bind(profile.sub || null, profile.email, nowIso, profile.picture || '', profile.email, nowIso, nowIso, me.id).run();
      // Sengaja TIDAK membuat sesi baru dan TIDAK menyentuh bk_session.
      return back('ok=google-connected');
    }
    const userId = await upsertGoogleUser(env, profile, request);
    let sessionId;
    try { sessionId = await createSession(env, userId); }
    catch (err) {
      if (err.code === 'account_disabled') return htmlResponse(loginPage({ message: err.message }), 403);
      throw err;
    }
    const headers = new Headers({ location: '/dashboard' });
    headers.append('set-cookie', `bk_session=${sessionId}; Path=/; Max-Age=${SESSION_DAYS * 24 * 60 * 60}; HttpOnly; Secure; SameSite=Lax`);
    headers.append('set-cookie', 'bk_oauth_state=; Path=/auth/google; Max-Age=0; HttpOnly; Secure; SameSite=Lax');
    return new Response(null, { status: 302, headers });
  }

  return null;
}

// --- Sesi login (cookie bk_session -> sessions -> users) ---
export function sessionIdFromRequest(request) {
  // Token baru 64 hex; UUID lama diterima selama masa migrasi.
  return ((request.headers.get('cookie') || '').match(/bk_session=([0-9a-f]{64}|[0-9a-f-]{36})/) || [])[1] || null;
}
export async function sessionStorageId(token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(token)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function currentUser(env, request) {
  const sessionId = sessionIdFromRequest(request);
  if (!sessionId) return null;
  try {
    await ensureAuthTables(env);
    const storageId = await sessionStorageId(sessionId);
    const query = `SELECT u.id, u.email, u.name, u.picture, u.provider, u.trial_ends_at, u.email_verified_at, u.account_type, u.onboarded_at, u.created_at, u.mode, u.timezone, u.google_email, u.google_connected_at, u.status, u.is_admin, u.plan, u.plan_expires_at, (u.password_hash IS NOT NULL) AS has_password,
              s.expires_at AS session_expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`;
    let row = await env.DB.prepare(query).bind(storageId).first();
    if (!row && sessionId.length === 36) {
      // Sesi legacy mentah: terima sekali lalu migrasikan id-nya ke hash
      // agar nilai mentah tidak lagi tinggal di database.
      row = await env.DB.prepare(query).bind(sessionId).first();
      if (row) {
        await env.DB.prepare('UPDATE sessions SET id = ? WHERE id = ?')
          .bind(storageId, sessionId).run().catch(() => {});
      }
    }
    if (!row) return null;
    if (row.status === 'disabled') {
      // Sesi akun nonaktif dicabut, bukan hanya disembunyikan.
      await env.DB.prepare('DELETE FROM sessions WHERE id IN (?, ?)').bind(storageId, sessionId).run().catch(() => {});
      return null;
    }
    if (row.session_expires_at && new Date(row.session_expires_at).getTime() <= Date.now()) {
      await env.DB.prepare('DELETE FROM sessions WHERE id IN (?, ?)').bind(storageId, sessionId).run().catch(() => {});
      return null;
    }
    const ownerPermanent = Number(row.is_admin) === 1;
    const trialMs = !ownerPermanent && row.trial_ends_at ? new Date(row.trial_ends_at).getTime() - Date.now() : 0;
    const planFields = ownerPermanent
      ? { plan: 'agency', plan_label: 'Agency · Pemilik permanen', plan_expires_at: null, trial_ends_at: null, permanent: true, plan_source: 'owner' }
      : { permanent: false };
    return Object.defineProperties({ ...row, ...planFields, trial_days_left: Math.max(0, Math.ceil(trialMs / 86400000)), trial_active: trialMs > 0 }, {
      session_id: {value:sessionId}, session_storage_id: {value:storageId}
    });
  } catch (e) { return null; }
}

export async function destroySession(env, request) {
  const sessionId = sessionIdFromRequest(request);
  if (sessionId) {
    try {
      await env.DB.prepare('DELETE FROM sessions WHERE id IN (?, ?)')
        .bind(await sessionStorageId(sessionId), sessionId).run();
    } catch (e) {}
  }
}

export function userProfileHtml(user) {
  if (!user) return '';
  const trial = user.permanent
    ? 'Agency · Pemilik permanen'
    : user.trial_active
      ? `Pro Trial · sisa <b>${user.trial_days_left} hari</b>`
      : 'Pro Trial sudah berakhir';
  const pic = user.picture ? `<img src="${esc(user.picture)}" alt="Foto profil ${esc(user.name || user.email)}" width="40" height="40" style="border-radius:50%;object-fit:cover;flex:none">` : '';
  return `<div style="display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #e1e6ef;border-radius:16px;padding:12px 16px;margin:0 0 16px;font:14px system-ui;color:#1C2C50">${pic}<div style="min-width:0"><b>${esc(user.name || user.email)}</b><br><span style="color:#47566e">${esc(user.email)}</span><br><span style="color:#bc215b">${trial}</span></div><a href="/auth/logout" style="margin-left:auto;font-weight:650;color:#bc215b;display:inline-flex;align-items:center;min-height:44px;padding:0 8px">Keluar</a></div>`;
}
