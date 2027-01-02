import { welcomeTarget } from './welcome-target.js';
// Daftar/masuk email + kata sandi BeresKonten.
// Kata sandi: PBKDF2-SHA256 (WebCrypto) + salt acak, tidak pernah plaintext.
// Token verifikasi: acak 32 byte, yang disimpan hanya hash SHA-256, kedaluwarsa 48 jam.
// Pengiriman email: memakai Resend bila secret RESEND_API_KEY + EMAIL_FROM terpasang.
// Bila belum terpasang, TIDAK pura-pura terkirim — halaman check-email jujur
// menyatakan pengiriman belum aktif (token tetap dibuat dan tersimpan hash-nya).
import { trustedHost } from './http-security.js';
import { ensureAuthTables, createSession, loginPage, currentUser } from './google-auth.js';
import { authDocument } from '../../../packages/ui/src/auth-card.js';
import { GOOGLE_G } from '../../../packages/ui/src/auth-css.js';
import { sendVerifyEmail, emailProviderStatus } from './email-provider.js';
import { claimTrial, requestIp } from './trial-guard.js';

const TRIAL_DAYS = 14;
const SESSION_DAYS = 30;
const VERIFY_HOURS = 48;
const PBKDF2_ITERATIONS = 100000;
const DUMMY_PASSWORD_HASH = `pbkdf2-sha256$${PBKDF2_ITERATIONS}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`;

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (bytes) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');

function html(body, status = 200, extraHeaders = {}) {
  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', ...extraHeaders } });
}
function redirect(location, cookies = []) {
  const headers = new Headers({ location });
  for (const c of cookies) headers.append('set-cookie', c);
  return new Response(null, { status: 302, headers });
}
const sessionCookie = (id) => `bk_session=${id}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
const pendingCookie = (email) => `bk_pending_email=${encodeURIComponent(email)}; Path=/; Max-Age=${VERIFY_HOURS * 3600}; HttpOnly; Secure; SameSite=Lax`;
function pendingEmail(request) {
  const m = (request.headers.get('cookie') || '').match(/bk_pending_email=([^;]+)/);
  try { return m ? decodeURIComponent(m[1]) : ''; } catch { return ''; }
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${b64(salt)}$${b64(new Uint8Array(bits))}`;
}
async function verifyPassword(password, stored) {
  try {
    const [scheme, iter, saltB64, hashB64] = String(stored || '').split('$');
    if (scheme !== 'pbkdf2-sha256' || !iter || !saltB64 || !hashB64) return false;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saltB64), iterations: Number(iter) }, key, 256);
    const got = new Uint8Array(bits); const want = unb64(hashB64);
    if (got.length !== want.length) return false;
    let diff = 0; for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
    return diff === 0;
  } catch { return false; }
}
async function tokenHash(token) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
}
async function issueVerifyToken(env, userId, { throttleSeconds = 0 } = {}) {
  if (throttleSeconds > 0) {
    const row = await env.DB.prepare('SELECT verify_token_expires_at FROM users WHERE id = ?').bind(userId).first().catch(() => null);
    const issuedMs = row?.verify_token_expires_at ? Date.parse(row.verify_token_expires_at) - VERIFY_HOURS * 3600000 : NaN;
    if (Number.isFinite(issuedMs) && Date.now() - issuedMs < throttleSeconds * 1000) return null;
  }
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + VERIFY_HOURS * 3600000).toISOString();
  await env.DB.prepare('UPDATE users SET verify_token_hash = ?, verify_token_expires_at = ?, updated_at = ? WHERE id = ?')
    .bind(await tokenHash(token), expires, new Date().toISOString(), userId).run();
  return token;
}
// Mengembalikan true hanya bila email benar-benar terkirim lewat provider.
async function sendVerificationEmail(env, request, url, email, name, token) {
  const host = trustedHost(request, url);
  const link = `https://${host}/verify-email#token=${token}`;
  const result = await sendVerifyEmail(env, { to: email, name, link, expiresHours: VERIFY_HOURS });
  return result.ok;
}

function authCard({ title, sub, inner, split = false }) {
  return authDocument({title, sub, inner, split});
}

export function registerPage({ message = '', name = '', email = '' } = {}) {
  return authCard({
    title: 'Buat akun BeresKonten',
    sub: 'Coba Pro gratis selama 14 hari tanpa kartu kredit.', split: true,
    inner: `${message ? `<p class="banner" role="alert">${esc(message)}</p>` : ''}
    <a class="google" href="/auth/google/start">${GOOGLE_G}Daftar dengan Google</a>
    <p class="divider">atau pakai email</p>
    <form class="auth-form" method="post" action="/register">
      <div class="field"><label for="f-name">Nama</label><input id="f-name" name="name" required maxlength="80" autocomplete="name" value="${esc(name)}"></div>
      <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" required autocomplete="email" value="${esc(email)}"></div>
      <div class="field"><label for="f-password">Kata sandi<small>Min. 8 karakter</small></label><input id="f-password" name="password" type="password" required minlength="8" autocomplete="new-password"></div>
      <button class="btn" type="submit">Buat akun</button>
    </form>
    <p class="trial switch">Sudah punya akun? <a href="/login">Masuk</a></p>`,
  });
}

export function checkEmailPage({ email = '', sent = false, message = '' } = {}) {
  const status = sent
    ? `<p class="banner ok">Link konfirmasi sudah kami kirim ke <b>${esc(email)}</b>. Buka link itu untuk mengaktifkan akunmu, lalu kamu langsung masuk ke dashboard.</p>`
    : `<p class="banner">Akunmu untuk <b>${esc(email)}</b> sudah dibuat, tapi pengiriman email BeresKonten belum aktif, jadi link konfirmasi <b>belum terkirim</b> ke inbox kamu. Token konfirmasinya sudah tersimpan aman dan berlaku ${VERIFY_HOURS} jam; begitu pengiriman email aktif, tombol kirim ulang di bawah akan mengirimkannya.</p>`;
  return authCard({
    title: 'Konfirmasi email dulu, ya',
    sub: 'Satu langkah lagi sebelum dashboard bisa dipakai.',
    inner: `${message ? `<p class="banner" role="alert">${esc(message)}</p>` : ''}${status}
    <p class="trial">Cek juga folder spam/promosi. Pendaftaran yang belum terkonfirmasi dalam ${VERIFY_HOURS} jam akan kedaluwarsa.</p>
    <form method="post" action="/check-email/resend"><button class="btn" type="submit">Kirim ulang link</button></form>
    <form method="post" action="/check-email/change" style="margin-top:22px">
      <label for="f-email">Email baru (kalau salah ketik)</label><input id="f-email" name="email" type="email" required autocomplete="email">
      <label for="f-password">Kata sandi akun ini</label><input id="f-password" name="password" type="password" required autocomplete="current-password">
      <button class="btn ghost" type="submit">Ganti email</button>
    </form>
    <p class="links"><a href="/login">Kembali masuk</a> · <a href="/auth/logout">Keluar</a></p>`,
  });
}

function verifyPage() {
  // Token ada di fragment (#token=...) yang tidak sampai ke server,
  // jadi halaman ini membacanya di browser lalu POST ke /verify-email.
  return authCard({
    title: 'Mengaktifkan akunmu…',
    sub: 'Sebentar, link konfirmasimu sedang diperiksa.',
    inner: `<p class="banner" id="msg" role="status" aria-live="polite">Tetapkan kata sandi untuk mengaktifkan akun. Kata sandi sebelum email terbukti milikmu tidak pernah dipertahankan.</p>
    <form class="auth-form" id="verify-form"><div class="field"><label for="f-password">Kata sandi baru<small>Min. 8 karakter</small></label><input id="f-password" type="password" required minlength="8" autocomplete="new-password"></div><button class="btn" type="submit">Aktifkan akun</button></form>
    <p class="links"><a href="/login">Ke halaman masuk</a> · <a href="/check-email">Periksa konfirmasi email</a></p>
    <script>
    (async () => {
      const msg = document.getElementById('msg');
      const fromHash = new URLSearchParams(location.hash.slice(1)).get('token');
      const fromQuery = new URLSearchParams(location.search).get('token');
      const token = fromHash || fromQuery || '';
      history.replaceState(null, '', '/verify-email');
      if (!token) { msg.textContent = 'Link konfirmasi tidak memuat token. Minta link baru dari halaman konfirmasi email.'; return; }
      document.getElementById('verify-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const password = document.getElementById('f-password').value;
      try {
        const res = await fetch('/verify-email', { mode:'same-origin', redirect:'error', method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, password }) });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) { msg.textContent = 'Email terkonfirmasi. Mengantar kamu ke dashboard…'; location.replace('/welcome'); }
        else msg.textContent = data.message || 'Link konfirmasi tidak berlaku atau sudah kedaluwarsa. Minta link baru dari halaman konfirmasi email.';
      } catch { msg.textContent = 'Gagal memeriksa link. Coba buka lagi link dari email kamu.'; }
      });
    })();
    </script>`,
  });
}

const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;

export async function handleEmailAuth(request, env, url, path) {
  const method = request.method;

  if (path === '/register' && method === 'GET') return html(registerPage());

  if (path === '/register' && method === 'POST') {
    const form = await request.formData().catch(() => null);
    const name = String(form?.get('name') || '').trim().slice(0, 80);
    const email = String(form?.get('email') || '').trim().toLowerCase();
    const password = String(form?.get('password') || '');
    if (!name || !validEmail(email) || password.length < 8) {
      return html(registerPage({ message: 'Isi nama, email yang benar, dan kata sandi minimal 8 karakter, ya.', name, email }), 400);
    }
    await ensureAuthTables(env);
    const existing = await env.DB.prepare('SELECT id, provider, email_verified_at FROM users WHERE email = ?').bind(email).first();
    if (existing && existing.email_verified_at) {
      return html(registerPage({ message: 'Email ini sudah terdaftar. Silakan masuk saja.', name, email }), 409);
    }
    if (existing && existing.provider === 'google') {
      return html(registerPage({ message: 'Email ini terdaftar lewat Google. Pakai tombol Daftar dengan Google di atas, ya.', name, email }), 409);
    }
    let userId;
    if (existing) {
      userId = existing.id; // belum terkonfirmasi: jangan ubah kata sandi, cukup token baru
    } else {
      userId = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      try {
        await env.DB.prepare(`INSERT INTO users (id, email, name, picture, provider, password_hash, trial_ends_at, email_verified_at, created_at, updated_at)
          VALUES (?, ?, ?, '', 'email', ?, ?, NULL, ?, ?)`)
          .bind(userId, email, name, await hashPassword(password), null, nowIso, nowIso).run();
      } catch (e) {
        // Daftar bersamaan email sama: pakai baris pemenang bila belum
        // terkonfirmasi (token baru), selain itu tolak bersih.
        const winner = await env.DB.prepare('SELECT id, provider, email_verified_at FROM users WHERE email = ?')
          .bind(email).first().catch(() => null);
        if (!winner) throw e;
        if (winner.email_verified_at || winner.provider === 'google') {
          return html(registerPage({ message: 'Email ini sudah terdaftar. Silakan masuk saja.', name, email }), 409);
        }
        userId = winner.id;
      }
    }
    const token = await issueVerifyToken(env, userId, { throttleSeconds: 60 });
    const sent = token ? await sendVerificationEmail(env, request, url, email, name, token) : emailProviderStatus(env).configured;
    return html(checkEmailPage({ email, sent }), 200, { 'set-cookie': pendingCookie(email) });
  }

  if (path === '/login' && method === 'POST') {
    const form = await request.formData().catch(() => null);
    const email = String(form?.get('email') || '').trim().toLowerCase();
    const password = String(form?.get('password') || '');
    await ensureAuthTables(env);
    const user = validEmail(email)
      ? await env.DB.prepare('SELECT id, password_hash, email_verified_at, status FROM users WHERE email = ?').bind(email).first()
      : null;
    const ok = await verifyPassword(password, user?.password_hash || DUMMY_PASSWORD_HASH) && Boolean(user?.password_hash);
    if (!ok) return html(loginPage({ email: validEmail(email) ? email : '', message: 'Email atau kata sandi salah. Coba lagi, ya.' }), 401);
    if (!user.email_verified_at) {
      return html(checkEmailPage({ email, sent: emailProviderStatus(env).configured, message: 'Email kamu belum terkonfirmasi, jadi belum bisa masuk. Selesaikan konfirmasi dulu, ya.' }),
        403, { 'set-cookie': pendingCookie(email) });
    }
    if (user.status === 'disabled') {
      return html(loginPage({ message: 'Akun ini dinonaktifkan oleh admin BeresKonten. Hubungi admin bila ini keliru.' }), 403);
    }
    const sessionId = await createSession(env, user.id);
    return redirect('/dashboard', [sessionCookie(sessionId)]);
  }

  if (path === '/check-email' && method === 'GET') {
    const email = pendingEmail(request);
    return html(checkEmailPage({ email: email || 'email kamu', sent: emailProviderStatus(env).configured }));
  }

  if (path === '/check-email/resend' && method === 'POST') {
    const email = pendingEmail(request);
    await ensureAuthTables(env);
    const user = email ? await env.DB.prepare('SELECT id, name, email_verified_at FROM users WHERE email = ?').bind(email).first() : null;
    if (!user || user.email_verified_at) {
      return html(checkEmailPage({ email: email || 'email kamu', message: 'Tidak ada pendaftaran yang menunggu konfirmasi untuk sesi ini. Daftar atau masuk dulu, ya.' }), 400);
    }
    const token = await issueVerifyToken(env, user.id, { throttleSeconds: 60 });
    if (!token) return html(checkEmailPage({ email, sent: emailProviderStatus(env).configured, message: 'Link sebelumnya masih baru. Tunggu sebentar sebelum meminta lagi; link lama tetap berlaku.' }), 429);
    const sent = await sendVerificationEmail(env, request, url, email, user.name, token);
    return html(checkEmailPage({ email, sent, message: sent ? 'Link baru sudah dikirim.' : 'Token baru sudah dibuat, tapi pengiriman email belum aktif jadi belum terkirim.' }));
  }

  if (path === '/check-email/change' && method === 'POST') {
    const form = await request.formData().catch(() => null);
    const oldEmail = pendingEmail(request);
    const newEmail = String(form?.get('email') || '').trim().toLowerCase();
    const password = String(form?.get('password') || '');
    await ensureAuthTables(env);
    const user = oldEmail ? await env.DB.prepare('SELECT id, name, password_hash, email_verified_at FROM users WHERE email = ?').bind(oldEmail).first() : null;
    if (!user || user.email_verified_at || !validEmail(newEmail) || !(await verifyPassword(password, user.password_hash))) {
      return html(checkEmailPage({ email: oldEmail || 'email kamu', message: 'Ganti email gagal. Periksa email baru dan kata sandimu, ya.' }), 400);
    }
    const taken = await env.DB.prepare('SELECT id FROM users WHERE email = ? AND id != ?').bind(newEmail, user.id).first();
    if (taken) return html(checkEmailPage({ email: oldEmail, message: 'Email baru itu sudah dipakai akun lain.' }), 409);
    await env.DB.prepare('UPDATE users SET email = ?, trial_ends_at = NULL, updated_at = ? WHERE id = ?').bind(newEmail, new Date().toISOString(), user.id).run();
    await env.DB.prepare('DELETE FROM trial_claims WHERE user_id = ?').bind(user.id).run().catch(() => {});
    // Token reset email lama tidak boleh memverifikasi email baru.
    await env.DB.prepare('UPDATE users SET reset_token_hash=NULL, reset_token_expires_at=NULL, reset_token_issued_at=NULL WHERE id=?').bind(user.id).run().catch(()=>{});
    const token = await issueVerifyToken(env, user.id);
    const sent = await sendVerificationEmail(env, request, url, newEmail, user.name, token);
    return html(checkEmailPage({ email: newEmail, sent, message: 'Email diganti. Konfirmasi alamat baru ini untuk mengaktifkan akun.' }),
      200, { 'set-cookie': pendingCookie(newEmail) });
  }

  if (path === '/verify-email' && method === 'GET') return html(verifyPage());

  if (path === '/verify-email' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const token = String(body.token || '');
    const password = String(body.password || '');
    const fail = (message) => new Response(JSON.stringify({ ok: false, message }), { status: 400, headers: { 'content-type': 'application/json' } });
    if (!token || token.length > 200) return fail('Link konfirmasi tidak lengkap.');
    if (password.length < 8) return fail('Tetapkan kata sandi minimal 8 karakter untuk mengaktifkan akun.');
    await ensureAuthTables(env);
    const user = await env.DB.prepare('SELECT id, email, trial_ends_at, verify_token_expires_at FROM users WHERE verify_token_hash = ?')
      .bind(await tokenHash(token)).first();
    if (!user) return fail('Link konfirmasi tidak berlaku. Minta link baru dari halaman konfirmasi email.');
    if (!user.verify_token_expires_at || new Date(user.verify_token_expires_at).getTime() <= Date.now()) {
      return fail('Link konfirmasi sudah kedaluwarsa (berlaku 48 jam). Minta link baru dari halaman konfirmasi email.');
    }
    const nowIso = new Date().toISOString();
    const hash = await tokenHash(token);
    const nextHash = await hashPassword(password);
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, user_id TEXT)').run().catch(() => {});
    const cols = await env.DB.prepare('PRAGMA table_info(users)').all().catch(() => ({ results: [] }));
    for (const col of ['reset_token_hash', 'reset_token_expires_at', 'reset_token_issued_at']) {
      if (!cols.results.some((row) => row.name === col)) {
        await env.DB.prepare(`ALTER TABLE users ADD COLUMN ${col} TEXT`).run().catch(() => {});
      }
    }
    const batch = await env.DB.batch([
      env.DB.prepare(`DELETE FROM sessions WHERE user_id = ? AND EXISTS (SELECT 1 FROM users WHERE id = ? AND verify_token_hash = ? AND verify_token_expires_at > ?)`)
        .bind(user.id, user.id, hash, nowIso),
      env.DB.prepare(`DELETE FROM api_keys WHERE user_id = ? AND EXISTS (SELECT 1 FROM users WHERE id = ? AND verify_token_hash = ? AND verify_token_expires_at > ?)`)
        .bind(user.id, user.id, hash, nowIso),
      env.DB.prepare(`UPDATE users SET password_hash = ?, email_verified_at = ?, verify_token_hash = NULL,
        verify_token_expires_at = NULL, reset_token_hash = NULL, reset_token_expires_at = NULL,
        reset_token_issued_at = NULL, updated_at = ? WHERE id = ? AND verify_token_hash = ? AND verify_token_expires_at > ?`)
        .bind(nextHash, nowIso, nowIso, user.id, hash, nowIso),
    ]).catch(() => null);
    const verified = batch?.[2];
    if (verified?.meta?.changes !== 1) return fail('Tautan telah digunakan atau kedaluwarsa. Masuk atau minta tautan baru.');
    if (!user.trial_ends_at) {
      const trialEndsAt = await claimTrial(env, { userId: user.id, email: user.email, ip: requestIp(request), days: TRIAL_DAYS }).catch(() => null);
      if (trialEndsAt) await env.DB.prepare('UPDATE users SET trial_ends_at = ? WHERE id = ? AND trial_ends_at IS NULL').bind(trialEndsAt, user.id).run().catch(() => {});
    }
    let sessionId;
    try { sessionId = await createSession(env, user.id); }
    catch (err) {
      if (err.code === 'account_disabled') {
        return new Response(JSON.stringify({ ok: false, message: err.message }),
          { status: 403, headers: { 'content-type': 'application/json' } });
      }
      throw err;
    }
    return new Response(JSON.stringify({ ok: true }), {
      headers: { 'content-type': 'application/json', 'set-cookie': sessionCookie(sessionId) },
    });
  }

  return null;
}


// --- Welcome wizard akun baru: tipe pemakaian -> hubungkan akun -> mulai dari mana ---
export async function handleOnboarding(request, env, url, path) {
  if (path !== '/welcome') return null;
  const user = await currentUser(env, request);
  if (!user) return redirect('/login');
  if (request.method === 'POST') {
    const form = await request.formData().catch(() => null);
    const type = String(form?.get('account_type') || '');
    if (!['creator-bisnis', 'freelancer', 'agency'].includes(type)) {
      return html(authCard({ title: 'Tipe akun tidak dikenal', sub: 'Pilih Kreator & Bisnis, Freelancer, atau Agency.', inner: '<p><a href="/welcome">Kembali ke langkah awal</a></p>' }), 400);
    }
    await ensureAuthTables(env);
    await env.DB.prepare('UPDATE users SET account_type = ?, onboarded_at = ?, updated_at = ? WHERE id = ?')
      .bind(type, new Date().toISOString(), new Date().toISOString(), user.id).run();
    return redirect(welcomeTarget(form));
  }
  if (user.onboarded_at) return redirect('/dashboard');
  const firstName = esc((user.name || user.email || '').split(/[\s@]/)[0]);
  return html(authCard({
    title: `Selamat datang, ${firstName}`,
    sub: 'Tiga langkah singkat biar BeresKonten pas buat caramu kerja.',
    inner: `<form method="post" action="/welcome" id="wiz">
      <section data-step="1">
        <progress aria-label="Langkah 1 dari 3" value="1" max="3"></progress>
        <h2 tabindex="-1">Langkah 1 dari 3 · Kamu pakai BeresKonten sebagai apa?</h2>
        ${[['creator-bisnis','Kreator & Bisnis','Kelola konten brand atau usahamu sendiri'],['freelancer','Freelancer','Kelola konten untuk beberapa klien'],['agency','Agency','Tim yang mengelola banyak brand']].map(([v,t,d],i)=>`
        <label><input type="radio" name="account_type" value="${v}" ${i===0?'checked':''}><b>${t}</b><span>${d}</span></label>`).join('')}
        <button class="btn" type="button" data-next>Lanjut</button>
      </section>
      <section data-step="2" hidden>
        <progress aria-label="Langkah 2 dari 3" value="2" max="3"></progress>
        <h2 tabindex="-1">Langkah 2 dari 3 · Hubungkan akun pertamamu</h2>
        <a class="google" href="/auth/meta/start">Hubungkan Instagram / Fanspage</a>
        <a class="google" href="/auth/threads/start">Hubungkan Threads</a>
        <p class="trial">Kamu bisa melewati langkah ini. Untuk menambah akun nanti, buka Pengaturan → Akun sosial.</p>
        <button class="btn" type="button" data-next>Lanjut tanpa menghubungkan akun</button>
        <button class="step-back" type="button" data-back>Kembali</button>
      </section>
      <section data-step="3" hidden>
        <progress aria-label="Langkah 3 dari 3" value="3" max="3"></progress>
        <h2 tabindex="-1">Langkah 3 dari 3 · Mau mulai dari mana?</h2>
        ${[['post','Tulis post pertamaku'],['kalender','Susun kalender konten'],['ai','Ngobrol dengan AI (Claude/ChatGPT) lewat MCP']].map(([v,t],i)=>`
        <label><input type="radio" name="start" value="${v}" ${i===0?'checked':''}><b>${t}</b></label>`).join('')}
        <button class="btn" type="submit">Mulai</button>
        <button class="btn ghost" type="submit" name="start" value="dashboard">Lewati, ke dasbor</button>
        <button class="step-back" type="button" data-back>Kembali</button>
      </section>
    </form>
    <script>
    document.querySelectorAll('#wiz [data-next], #wiz [data-back]').forEach((b) => b.addEventListener('click', () => {
      const cur = b.closest('[data-step]'); const next = b.hasAttribute('data-back') ? cur.previousElementSibling : cur.nextElementSibling;
      if (next) { cur.hidden = true; next.hidden = false; next.querySelector('h2').focus(); }
    }));
    </script>`,
  }));
}

// Reset kata sandi + hapus akun ada di account-security.js; di-re-export di
// sini supaya integrator cukup import dari modul auth yang sudah dikenal.
// Pemasangan di index.js (sebelum routing dashboard):
//   const sec = await handleAccountSecurity(request, env, url, path);
//   if (sec) return sec;
export { handleAccountSecurity, ensureAccountSecuritySchema, forgotPasswordPage, resetPasswordPage } from './account-security.js';
