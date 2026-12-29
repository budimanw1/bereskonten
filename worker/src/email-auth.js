// Daftar/masuk email + kata sandi BeresKonten.
// Kata sandi: PBKDF2-SHA256 (WebCrypto) + salt acak, tidak pernah plaintext.
// Token verifikasi: acak 32 byte, yang disimpan hanya hash SHA-256, kedaluwarsa 48 jam.
// Pengiriman email: memakai Resend bila secret RESEND_API_KEY + EMAIL_FROM terpasang.
// Bila belum terpasang, TIDAK pura-pura terkirim — halaman check-email jujur
// menyatakan pengiriman belum aktif (token tetap dibuat dan tersimpan hash-nya).
import { ensureAuthTables, createSession, loginPage, currentUser } from './google-auth.js';
import { A11Y_CSS } from './a11y-css.js';
import { AUTH_CSS, AUTH_BRAND_HTML } from './auth-css.js';

const TRIAL_DAYS = 14;
const SESSION_DAYS = 30;
const VERIFY_HOURS = 48;
const PBKDF2_ITERATIONS = 100000;

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (bytes) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');

function html(body, status = 200, extraHeaders = {}) {
  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...extraHeaders } });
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
async function issueVerifyToken(env, userId) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + VERIFY_HOURS * 3600000).toISOString();
  await env.DB.prepare('UPDATE users SET verify_token_hash = ?, verify_token_expires_at = ?, updated_at = ? WHERE id = ?')
    .bind(await tokenHash(token), expires, new Date().toISOString(), userId).run();
  return token;
}
// Mengembalikan true hanya bila email benar-benar terkirim lewat provider.
async function sendVerificationEmail(env, request, url, email, name, token) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  const host = request.headers.get('x-forwarded-host') || url.host;
  const link = `https://${host}/verify-email#token=${token}`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.EMAIL_FROM, to: [email],
        subject: 'Konfirmasi email BeresKonten kamu',
        text: `Halo ${name || ''},\n\nKlik link ini untuk mengaktifkan akun BeresKonten kamu (berlaku ${VERIFY_HOURS} jam):\n${link}\n\nKalau kamu tidak merasa mendaftar, abaikan email ini.`,
      }),
    });
    return res.ok;
  } catch { return false; }
}

function authCard({ title, sub, inner, split = false }) {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | BeresKonten</title><link rel="icon" href="/favicon.ico">
<style>*{box-sizing:border-box;margin:0}body{min-height:100dvh;display:grid;place-items:center;padding:24px 16px;font:15px/1.55 system-ui,sans-serif;color:#1C2C50;background:radial-gradient(circle at 85% -10%,rgba(236,67,128,.35),transparent 55%),linear-gradient(160deg,#16223f,#1C2C50 55%,#24365f)}
.card{width:min(430px,100%);background:#fff;border-radius:22px;padding:clamp(28px,6vw,40px);box-shadow:0 24px 60px rgba(6,12,30,.45)}
.logo{font-size:30px;font-weight:800;letter-spacing:-.8px;text-align:center}.logo span{color:#EC4380}
.tagline{color:#586680;font-size:13px;text-align:center;margin-top:2px}
h1{font-size:21px;letter-spacing:-.4px;margin:24px 0 6px;text-align:center}.sub{color:#586680;font-size:14px;text-align:center}
.banner{margin-top:16px;padding:12px 14px;border-radius:12px;background:#fff2d8;color:#7a5200;font-size:13.5px;border:1px solid #f0dcab}
.ok{background:#e2f7ee;color:#0b5c3a;border-color:#bfe8d2}
label{display:block;font-weight:650;font-size:13.5px;margin-top:14px}
input{width:100%;margin-top:6px;padding:12px;border:1.5px solid #d6ddeb;border-radius:12px;font:inherit}
.btn{display:block;width:100%;margin-top:18px;padding:13px;border:0;border-radius:14px;background:#EC4380;color:#fff;font:inherit;font-weight:700;cursor:pointer;text-align:center;text-decoration:none}
.btn.ghost{background:#fff0f6;color:#bc215b}
.google{display:flex;align-items:center;justify-content:center;margin-top:16px;padding:13px;border:1.5px solid #d6ddeb;border-radius:14px;color:#1C2C50;font-weight:650;text-decoration:none}
.trial{margin-top:16px;font-size:13px;color:#586680;text-align:center}.trial b{color:#bc215b}
.legal{margin-top:14px;font-size:12px;color:#8a97ad;text-align:center}.legal a{color:#8a97ad}
.links{margin-top:18px;text-align:center;font-size:13.5px}.links a{color:#bc215b;font-weight:650}${A11Y_CSS}${AUTH_CSS}</style></head>
<body>${split ? `<div class="auth-split">${AUTH_BRAND_HTML}` : ''}<main class="card"><p class="logo">Beres<span>Konten</span></p><p class="tagline">Konten tayang, urusan beres.</p>
<h1>${esc(title)}</h1><p class="sub">${esc(sub)}</p>${inner}
<p class="legal">Dengan melanjutkan, kamu menyetujui <a href="/terms">Syarat Layanan</a> dan <a href="/privacy">Kebijakan Privasi</a> BeresKonten.</p>
</main>${split ? '</div>' : ''}</body></html>`;
}

export function registerPage({ message = '', name = '', email = '' } = {}) {
  return authCard({
    title: 'Buat akun BeresKonten',
    sub: 'Jadwalkan dan terbitkan konten ke semua platformmu.', split: true,
    inner: `${message ? `<p class="banner" role="alert">${esc(message)}</p>` : ''}
    <a class="google" href="/auth/google/start">Daftar dengan Google</a>
    <p class="divider">atau pakai email</p>
    <form class="auth-form" method="post" action="/register">
      <div class="field"><label for="f-name">Nama</label><input id="f-name" name="name" required maxlength="80" autocomplete="name" value="${esc(name)}"></div>
      <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" required autocomplete="email" value="${esc(email)}"></div>
      <div class="field"><label for="f-password">Kata sandi<small>min. 8 karakter</small></label><input id="f-password" name="password" type="password" required minlength="8" autocomplete="new-password"></div>
      <button class="btn" type="submit">Buat akun</button>
    </form>
    <p class="trial switch">Langsung dapat <b>Pro Trial 14 hari</b>, tanpa kartu. Sudah punya akun? <a href="/login">Masuk</a></p>`,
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
    inner: `<p class="banner" id="msg" role="status" aria-live="polite">Memeriksa link…</p>
    <p class="links"><a href="/login">Ke halaman masuk</a></p>
    <script>
    (async () => {
      const msg = document.getElementById('msg');
      const fromHash = new URLSearchParams(location.hash.slice(1)).get('token');
      const fromQuery = new URLSearchParams(location.search).get('token');
      const token = fromHash || fromQuery || '';
      history.replaceState(null, '', '/verify-email');
      if (!token) { msg.textContent = 'Link konfirmasi tidak memuat token. Minta link baru dari halaman konfirmasi email.'; return; }
      try {
        const res = await fetch('/verify-email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) { msg.textContent = 'Email terkonfirmasi. Mengantar kamu ke dashboard…'; location.href = '/welcome'; }
        else msg.textContent = data.message || 'Link konfirmasi tidak berlaku atau sudah kedaluwarsa. Minta link baru dari halaman konfirmasi email.';
      } catch { msg.textContent = 'Gagal memeriksa link. Coba buka lagi link dari email kamu.'; }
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
      const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 86400000).toISOString();
      await env.DB.prepare(`INSERT INTO users (id, email, name, picture, provider, password_hash, trial_ends_at, email_verified_at, created_at, updated_at)
        VALUES (?, ?, ?, '', 'email', ?, ?, NULL, ?, ?)`)
        .bind(userId, email, name, await hashPassword(password), trialEndsAt, nowIso, nowIso).run();
    }
    const token = await issueVerifyToken(env, userId);
    const sent = await sendVerificationEmail(env, request, url, email, name, token);
    return html(checkEmailPage({ email, sent }), 200, { 'set-cookie': pendingCookie(email) });
  }

  if (path === '/login' && method === 'POST') {
    const form = await request.formData().catch(() => null);
    const email = String(form?.get('email') || '').trim().toLowerCase();
    const password = String(form?.get('password') || '');
    await ensureAuthTables(env);
    const user = validEmail(email)
      ? await env.DB.prepare('SELECT id, password_hash, email_verified_at FROM users WHERE email = ?').bind(email).first()
      : null;
    const ok = user?.password_hash ? await verifyPassword(password, user.password_hash) : false;
    if (!ok) return html(loginPage({ message: 'Email atau kata sandi salah. Coba lagi, ya.' }), 401);
    if (!user.email_verified_at) {
      return html(checkEmailPage({ email, sent: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM), message: 'Email kamu belum terkonfirmasi, jadi belum bisa masuk. Selesaikan konfirmasi dulu, ya.' }),
        403, { 'set-cookie': pendingCookie(email) });
    }
    const sessionId = await createSession(env, user.id);
    return redirect('/dashboard', [sessionCookie(sessionId)]);
  }

  if (path === '/check-email' && method === 'GET') {
    const email = pendingEmail(request);
    return html(checkEmailPage({ email: email || 'email kamu', sent: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM) }));
  }

  if (path === '/check-email/resend' && method === 'POST') {
    const email = pendingEmail(request);
    await ensureAuthTables(env);
    const user = email ? await env.DB.prepare('SELECT id, name, email_verified_at FROM users WHERE email = ?').bind(email).first() : null;
    if (!user || user.email_verified_at) {
      return html(checkEmailPage({ email: email || 'email kamu', message: 'Tidak ada pendaftaran yang menunggu konfirmasi untuk sesi ini. Daftar atau masuk dulu, ya.' }), 400);
    }
    const token = await issueVerifyToken(env, user.id);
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
    await env.DB.prepare('UPDATE users SET email = ?, updated_at = ? WHERE id = ?').bind(newEmail, new Date().toISOString(), user.id).run();
    const token = await issueVerifyToken(env, user.id);
    const sent = await sendVerificationEmail(env, request, url, newEmail, user.name, token);
    return html(checkEmailPage({ email: newEmail, sent, message: 'Email diganti. Konfirmasi alamat baru ini untuk mengaktifkan akun.' }),
      200, { 'set-cookie': pendingCookie(newEmail) });
  }

  if (path === '/verify-email' && method === 'GET') return html(verifyPage());

  if (path === '/verify-email' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const token = String(body.token || '');
    const fail = (message) => new Response(JSON.stringify({ ok: false, message }), { status: 400, headers: { 'content-type': 'application/json' } });
    if (!token || token.length > 200) return fail('Link konfirmasi tidak lengkap.');
    await ensureAuthTables(env);
    const user = await env.DB.prepare('SELECT id, verify_token_expires_at FROM users WHERE verify_token_hash = ?')
      .bind(await tokenHash(token)).first();
    if (!user) return fail('Link konfirmasi tidak berlaku. Minta link baru dari halaman konfirmasi email.');
    if (!user.verify_token_expires_at || new Date(user.verify_token_expires_at).getTime() <= Date.now()) {
      return fail('Link konfirmasi sudah kedaluwarsa (berlaku 48 jam). Minta link baru dari halaman konfirmasi email.');
    }
    const nowIso = new Date().toISOString();
    await env.DB.prepare('UPDATE users SET email_verified_at = ?, verify_token_hash = NULL, verify_token_expires_at = NULL, updated_at = ? WHERE id = ?')
      .bind(nowIso, nowIso, user.id).run();
    const sessionId = await createSession(env, user.id);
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
    const type = ['creator-bisnis', 'freelancer', 'agency'].includes(String(form?.get('account_type'))) ? String(form.get('account_type')) : 'creator-bisnis';
    const start = String(form?.get('start') || 'dashboard');
    await ensureAuthTables(env);
    await env.DB.prepare('UPDATE users SET account_type = ?, onboarded_at = ?, updated_at = ? WHERE id = ?')
      .bind(type, new Date().toISOString(), new Date().toISOString(), user.id).run();
    const target = { post: '/dashboard#buat-post', kalender: '/dashboard#buat-post', ai: '/dashboard/mcp', dashboard: '/dashboard' }[start] || '/dashboard';
    return redirect(target);
  }
  if (user.onboarded_at) return redirect('/dashboard');
  const firstName = esc((user.name || user.email || '').split(/[\s@]/)[0]);
  return html(authCard({
    title: `Selamat datang, ${firstName}`,
    sub: 'Tiga langkah singkat biar BeresKonten pas buat caramu kerja.',
    inner: `<form method="post" action="/welcome" id="wiz">
      <section data-step="1">
        <p class="trial" style="text-align:left"><b>Langkah 1 dari 3</b> · Kamu pakai BeresKonten sebagai apa?</p>
        ${[['creator-bisnis','Kreator & Bisnis','Kelola konten brand atau usahamu sendiri'],['freelancer','Freelancer','Kelola konten untuk beberapa klien'],['agency','Agency','Tim yang mengelola banyak brand']].map(([v,t,d],i)=>`
        <label style="border:1.5px solid #d6ddeb;border-radius:14px;padding:14px;cursor:pointer"><input type="radio" name="account_type" value="${v}" ${i===0?'checked':''} style="width:auto;margin-right:8px"><b>${t}</b><br><span style="color:#586680;font-weight:400">${d}</span></label>`).join('')}
        <button class="btn" type="button" data-next>Lanjut</button>
      </section>
      <section data-step="2" hidden>
        <p class="trial" style="text-align:left"><b>Langkah 2 dari 3</b> · Hubungkan akun pertamamu</p>
        <a class="google" href="/auth/meta/start">Hubungkan Instagram / Fanspage</a>
        <a class="google" href="/auth/threads/start">Hubungkan Threads</a>
        <p class="trial">Platform lain (TikTok, YouTube, LinkedIn, X, Pinterest, Telegram, Discord) bisa dihubungkan dari dashboard.</p>
        <button class="btn" type="button" data-next>Lanjut</button>
        <button class="btn ghost" type="button" data-next>Nanti saja</button>
      </section>
      <section data-step="3" hidden>
        <p class="trial" style="text-align:left"><b>Langkah 3 dari 3</b> · Mau mulai dari mana?</p>
        ${[['post','Tulis post pertamaku'],['kalender','Susun kalender konten'],['ai','Ngobrol dengan AI (Claude/ChatGPT) lewat MCP']].map(([v,t],i)=>`
        <label style="border:1.5px solid #d6ddeb;border-radius:14px;padding:14px;cursor:pointer"><input type="radio" name="start" value="${v}" ${i===0?'checked':''} style="width:auto;margin-right:8px"><b>${t}</b></label>`).join('')}
        <button class="btn" type="submit">Mulai</button>
        <button class="btn ghost" type="submit" name="start" value="dashboard">Lewati, ke dashboard</button>
      </section>
    </form>
    <script>
    document.querySelectorAll('[data-next]').forEach((b) => b.addEventListener('click', () => {
      const cur = b.closest('[data-step]'); const next = cur.nextElementSibling;
      if (next) { cur.hidden = true; next.hidden = false; }
    }));
    </script>`,
  }));
}
