// Backend keamanan akun BeresKonten: reset kata sandi + hapus akun.
// Dipasang integrator di index.js lewat handleAccountSecurity(request, env, url, path):
// mengembalikan Response untuk rute di bawah, atau null kalau bukan rute ini.
//
// Rute yang disarankan (sudah ditangani handler ini persis seperti tertulis):
//   GET  /forgot-password   halaman minta link reset
//   POST /forgot-password   {email} form/JSON -> respons generik (anti-enumerasi)
//   GET  /reset-password    halaman kata sandi baru (token dibaca dari #token=...)
//   POST /reset-password    {token, password} JSON/form
//   POST /account/delete    {confirm: 'hapus', password?} form/JSON, wajib sesi
//
// Reset: token acak 32 byte, yang disimpan hanya hash SHA-256 di
// users.reset_token_hash, kedaluwarsa 1 jam, sekali pakai, token baru
// membatalkan token lama, dan SEMUA sesi user dicabut setelah reset berhasil.
// Email dikirim lewat Resend bila RESEND_API_KEY + EMAIL_FROM terpasang;
// bila belum, respons jujur menyatakan pengiriman belum aktif (token tetap
// dibuat + tersimpan hash-nya, tapi TIDAK pernah dibocorkan di respons).
//
// Hapus akun: wajib sesi aktif + ketik 'hapus' + kata sandi bila akun punya
// password_hash (akun Google murni cukup sesi + 'hapus'). Menghapus SEMUA
// tabel terkait user: sesi, api_keys, workspace + isinya (member, invite,
// destinations, connections, posts, ideas, links, automations,
// connect_links + anaknya, media + objek R2-nya, produk afiliasi,
// kredensial Shopee, invoice QRIS, redemption voucher, webhook, jam
// posting, idempotency, kuota, error log, event inbox akunnya, event
// pembayaran), keanggotaan/invite di workspace orang lain, lalu users.
// Pengecualian terdokumentasi: klaim anti-penyalahgunaan trial (hash
// email/Google/IP) dianonimkan user_id-nya tetapi dipertahankan agar hapus
// akun tidak bisa dipakai mengulang trial; audit admin dianonimkan
// aktor/targetnya demi integritas audit. Baris lama tanpa pemilik tidak
// dihapus karena tidak bisa diatribusikan ke user ini. Bila media upload
// ada tetapi binding R2 tidak tersedia, penghapusan ditolak jujur (503)
// daripada meninggalkan objek yatim.
import { trustedHost } from './http-security.js';
import { ensureAuthTables, currentUser } from './google-auth.js';
import { authDocument } from '../../../packages/ui/src/auth-card.js';
import { sendResetEmail as sendResetTemplate, emailProviderStatus } from './email-provider.js';

const RESET_MINUTES = 60; // kedaluwarsa token reset: 1 jam
const RESET_THROTTLE_SECONDS = 60; // jeda minimal antar permintaan reset per akun
const PBKDF2_ITERATIONS = 100000; // sama dengan email-auth.js

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (bytes) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
const nowIso = () => new Date().toISOString();
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;
const emailDeliveryActive = (env) => emailProviderStatus(env).configured;
const wantsJson = (request) =>
  (request.headers.get('content-type') || '').includes('application/json') ||
  (request.headers.get('accept') || '').includes('application/json');

function html(body, status = 200, extraHeaders = {}) {
  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...extraHeaders } });
}
function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...extraHeaders } });
}

// Format hash identik dengan email-auth.js: pbkdf2-sha256$iter$salt$hash.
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

export async function ensureAccountSecuritySchema(env) {
  await ensureAuthTables(env);
  const cols = await env.DB.prepare('PRAGMA table_info(users)').all().catch(() => ({ results: [] }));
  const have = new Set((cols.results || []).map((c) => c.name));
  for (const name of ['reset_token_hash', 'reset_token_expires_at', 'reset_token_issued_at']) {
    if (!have.has(name)) await env.DB.prepare(`ALTER TABLE users ADD COLUMN ${name} TEXT`).run().catch(() => {});
  }
}

async function readInput(request) {
  if ((request.headers.get('content-type') || '').includes('application/json')) {
    return await request.json().catch(() => ({}));
  }
  const form = await request.formData().catch(() => null);
  const out = {};
  if (form) for (const [k, v] of form.entries()) out[k] = v;
  return out;
}

function authCard({ title, sub, inner }) {
  return authDocument({title, sub, inner});
}

export function forgotPasswordPage({ message = '', email = '' } = {}) {
  return authCard({
    title: 'Lupa kata sandi?',
    sub: 'Masukkan email akunmu, kami kirim link untuk membuat kata sandi baru.',
    inner: `${message ? `<p class="banner" role="status">${esc(message)}</p>` : ''}
    <form class="auth-form" method="post" action="/forgot-password">
      <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" required autocomplete="email" value="${esc(email)}"></div>
      <button class="btn" type="submit">Kirim link reset</button>
    </form>
    <p class="trial switch">Ingat kata sandimu? <a href="/login">Masuk</a></p>`,
  });
}

export function resetPasswordPage() {
  // Token ada di fragment (#token=...) yang tidak sampai ke server/log,
  // halaman ini membacanya di browser lalu POST JSON ke /reset-password.
  return authCard({
    title: 'Buat kata sandi baru',
    sub: `Link reset berlaku ${RESET_MINUTES} menit dan hanya bisa dipakai sekali.`,
    inner: `<p class="banner" id="msg" role="status" aria-live="polite" hidden></p>
    <form class="auth-form" id="reset-form" method="post" action="/reset-password" autocomplete="off">
      <div class="field"><label for="f-password">Kata sandi baru<small>Min. 8 karakter</small></label><input id="f-password" name="password" type="password" required minlength="8" autocomplete="new-password"></div>
      <button class="btn" type="submit">Simpan kata sandi baru</button>
    </form>
    <p class="trial switch">Link kedaluwarsa? <a href="/forgot-password">Minta link baru</a></p>
    <script>
    const msg = document.getElementById('msg');
    (() => {
    let token = new URLSearchParams(location.hash.slice(1)).get('token')
      || new URLSearchParams(location.search).get('token') || '';
    history.replaceState(null, '', '/reset-password');
    addEventListener('pagehide', () => {
      token = '';
      document.getElementById('reset-form').reset();
    });
    addEventListener('pageshow', e => { if (e.persisted) location.replace('/forgot-password'); });
    if (!token) { document.getElementById('reset-form').hidden = true; msg.hidden = false; msg.textContent = 'Tautan reset tidak memuat token. Minta link baru dari halaman lupa kata sandi.'; }
    document.getElementById('reset-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const save = e.currentTarget.querySelector('button[type=submit]');
      if (!token || save.disabled) return;
      msg.hidden = false;
      if (!navigator.onLine) { msg.textContent = 'Kamu offline. Sambungkan internet dan coba lagi.'; return; }
      save.disabled = true;
      msg.textContent = 'Menyimpan kata sandi…';
      const password = document.getElementById('f-password').value;
      try {
        const res = await fetch('/reset-password', { redirect:'error', mode:'same-origin', method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, password }) });
        const data = await res.json().catch(() => ({}));
        msg.hidden = false;
        if (res.ok && data.ok) { msg.textContent = 'Kata sandi diganti dan semua sesi lama dicabut. Mengantar kamu ke halaman masuk…'; location.replace('/login'); }
        else { save.disabled = false; msg.textContent = data.message || 'Tautan tidak berlaku atau kedaluwarsa. Minta tautan baru.'; }
      } catch { save.disabled = false; msg.hidden = false; msg.textContent = 'Hasil belum terkonfirmasi. Coba masuk dengan kata sandi baru atau minta tautan baru.'; }
    });
    })();
    </script>`,
  });
}

// Mengembalikan true hanya bila email benar-benar terkirim lewat provider.
async function sendResetEmail(env, request, url, email, name, token) {
  const host = trustedHost(request, url);
  const link = `https://${host}/reset-password#token=${token}`;
  const result = await sendResetTemplate(env, { to: email, name, link, expiresMinutes: RESET_MINUTES });
  return result.ok;
}

async function handleForgotPassword(request, env, url) {
  const input = await readInput(request);
  const email = String(input.email || '').trim().toLowerCase();
  const active = emailDeliveryActive(env);
  // Respons SELALU generik: tidak membedakan email terdaftar/tidak, akun
  // Google tanpa kata sandi, atau permintaan yang kena throttle.
  // Yang jujur disampaikan hanya status pengiriman email secara umum.
  const message = active
    ? 'Jika akun memakai kata sandi dan permintaan bisa diproses, tautan akan dikirim ke email tersebut. Tautan berlaku 1 jam. Periksa juga folder spam.'
    : 'Kalau email itu terdaftar dengan kata sandi, permintaan resetmu sudah dicatat. Tapi pengiriman email BeresKonten belum aktif, jadi link reset belum bisa terkirim ke inbox kamu. Coba lagi setelah pengiriman email aktif, ya.';
  if (validEmail(email)) {
    await ensureAccountSecuritySchema(env);
    const user = await env.DB.prepare(
      'SELECT id, name, password_hash, reset_token_issued_at FROM users WHERE email = ?'
    ).bind(email).first();
    const throttled = user?.reset_token_issued_at &&
      Date.now() - new Date(user.reset_token_issued_at).getTime() < RESET_THROTTLE_SECONDS * 1000;
    if (user?.password_hash && !throttled) {
      const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
      const expires = new Date(Date.now() + RESET_MINUTES * 60000).toISOString();
      // Menimpa hash lama = token reset sebelumnya langsung tidak berlaku.
      await env.DB.prepare(
        'UPDATE users SET reset_token_hash = ?, reset_token_expires_at = ?, reset_token_issued_at = ?, updated_at = ? WHERE id = ?'
      ).bind(await tokenHash(token), expires, nowIso(), nowIso(), user.id).run();
      await sendResetEmail(env, request, url, email, user.name, token).catch(() => false);
    }
  }
  if (wantsJson(request)) return json({ ok: true, email_delivery_active: active, message });
  return html(forgotPasswordPage({ message, email }));
}

async function handleResetPassword(request, env) {
  const input = await readInput(request);
  const token = String(input.token || '');
  const password = String(input.password || '');
  const fail = (message, status = 400) => wantsJson(request)
    ? json({ ok: false, message }, status)
    : html(authCard({
        title: 'Reset kata sandi gagal', sub: message,
        inner: '<p class="trial switch"><a href="/forgot-password">Minta link baru</a> · <a href="/login">Masuk</a></p>',
      }), status);
  if (!token || token.length > 200) return fail('Link reset tidak lengkap. Minta link baru dari halaman lupa kata sandi.');
  if (password.length < 8) return fail('Kata sandi baru minimal 8 karakter, ya.');
  await ensureAccountSecuritySchema(env);
  const hash = await tokenHash(token);
  const user = await env.DB.prepare(
    'SELECT id, reset_token_expires_at FROM users WHERE reset_token_hash = ?'
  ).bind(hash).first();
  if (!user) return fail('Link reset tidak berlaku. Minta link baru dari halaman lupa kata sandi.');
  if (!user.reset_token_expires_at || new Date(user.reset_token_expires_at).getTime() <= Date.now()) {
    return fail('Link reset sudah kedaluwarsa (berlaku 1 jam). Minta link baru dari halaman lupa kata sandi.');
  }
  // Sekali pakai: UPDATE bersyarat hash+kedaluwarsa; kalau token sudah
  // terpakai/terganti di antara SELECT dan UPDATE, changes = 0 dan gagal.
  // Token yang sampai lewat email juga membuktikan kepemilikan email,
  // jadi email_verified_at diisi bila masih kosong.
  const nextHash = await hashPassword(password);
  const stamp = nowIso();
  const [, , res] = await env.DB.batch([
    env.DB.prepare(`DELETE FROM sessions WHERE user_id = ? AND EXISTS (
      SELECT 1 FROM users WHERE id = ? AND reset_token_hash = ? AND reset_token_expires_at > ?
    )`).bind(user.id, user.id, hash, stamp),
    // API key adalah kredensial bearer: reset kata sandi mencabut semuanya.
    env.DB.prepare(`DELETE FROM api_keys WHERE user_id = ? AND EXISTS (
      SELECT 1 FROM users WHERE id = ? AND reset_token_hash = ? AND reset_token_expires_at > ?
    )`).bind(user.id, user.id, hash, stamp),
    env.DB.prepare(
    `UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_token_expires_at = NULL,
       reset_token_issued_at = NULL, verify_token_hash = NULL, verify_token_expires_at = NULL, email_verified_at = COALESCE(email_verified_at, ?), updated_at = ?
     WHERE id = ? AND reset_token_hash = ? AND reset_token_expires_at > ?`
  ).bind(nextHash, stamp, stamp, user.id, hash, stamp)
  ]);
  if (!res?.meta?.changes) return fail('Link reset tidak berlaku. Minta link baru dari halaman lupa kata sandi.');
  const message = 'Kata sandi berhasil diganti, semua sesi lama dan kunci API dicabut. Silakan masuk dengan kata sandi baru.';
  if (wantsJson(request)) return json({ ok: true, message });
  return html(authCard({
    title: 'Kata sandi diganti', sub: message,
    inner: '<p class="trial switch"><a href="/login">Masuk</a></p>',
  }));
}

// --- Hapus akun ---

async function tableColumns(env, table) {
  const cols = await env.DB.prepare(`PRAGMA table_info(${table})`).all().catch(() => ({ results: [] }));
  return new Set((cols.results || []).map((c) => c.name));
}

// Menghapus seluruh data milik userId. Hanya dipanggil handler setelah
// sesi + konfirmasi 'hapus' + kata sandi (bila ada) terverifikasi.
// Mengembalikan peta nama tabel -> jumlah baris terhapus.
async function deleteAccountData(env, userId) {
  await ensureAccountSecuritySchema(env);
  const colsCache = new Map();
  const colsOf = async (table) => {
    if (!colsCache.has(table)) colsCache.set(table, await tableColumns(env, table));
    return colsCache.get(table);
  };
  const ownedWs = '(SELECT id FROM workspaces WHERE user_id = ?)';
  const hasWorkspaces = (await colsOf('workspaces')).has('user_id');
  // Syarat "milik user" untuk tabel berkolom pemilik; null bila tabel/kolom
  // pemilik belum ada di deployment ini (barisnya tidak bisa diatribusikan).
  async function ownedWhere(table, userCol = 'user_id') {
    const cols = await colsOf(table);
    if (!cols.size) return null;
    const parts = [];
    let binds = 0;
    if (cols.has(userCol)) { parts.push(`${userCol} = ?`); binds += 1; }
    if (cols.has('workspace_id') && hasWorkspaces) { parts.push(`workspace_id IN ${ownedWs}`); binds += 1; }
    return parts.length ? { where: parts.join(' OR '), binds } : null;
  }
  // Subquery id milik user di tabel lain, untuk menghapus tabel anaknya.
  async function ownedIds(table, userCol = 'user_id') {
    const owned = await ownedWhere(table, userCol);
    return owned ? { sql: `(SELECT id FROM ${table} WHERE ${owned.where})`, binds: owned.binds } : null;
  }

  const statements = [];
  const tables = [];
  const push = (table, where, binds) => {
    statements.push(env.DB.prepare(`DELETE FROM ${table} WHERE ${where}`)
      .bind(...Array(binds).fill(userId)));
    tables.push(table);
  };
  const pushStmt = (table, statement) => { statements.push(statement); tables.push(table); };

  // Objek R2 media upload dihapus lebih dulu; tanpa binding MEDIA akun
  // tidak dihapus (objek tidak boleh yatim tanpa jejak metadata).
  let r2Objects = 0;
  {
    const owned = await ownedWhere('media_assets');
    if (owned && (await colsOf('media_assets')).has('storage_key')) {
      const { results } = await env.DB.prepare(
        `SELECT storage_key FROM media_assets WHERE (${owned.where})
           AND storage_key IS NOT NULL AND storage_key != ''`
      ).bind(...Array(owned.binds).fill(userId)).all().catch(() => ({ results: [] }));
      const keys = (results || []).map((r) => r.storage_key).filter(Boolean);
      if (keys.length) {
        if (!env.MEDIA || typeof env.MEDIA.delete !== 'function') {
          throw Object.assign(
            new Error('Penyimpanan media (R2) belum terpasang, jadi file uploadmu belum bisa dihapus. Akun belum dihapus; hubungi admin.'),
            { code: 'media_storage_unavailable', status: 503 });
        }
        for (const key of keys) { await env.MEDIA.delete(key); r2Objects++; }
      }
    }
  }

  // Tabel anak dulu, sebelum induknya (posts/destinations/dll) terhapus.
  const childPlan = [
    ['deliveries', [['post_id', 'posts'], ['destination_id', 'destinations']]],
    ['idempotency', [['post_id', 'posts']]],
    ['automation_runs', [['automation_id', 'automations']]],
    ['link_clicks', [['link_id', 'links']]],
    ['connect_link_attempts', [['connect_link_id', 'connect_links', 'owner_user_id']]],
  ];
  for (const [table, refs] of childPlan) {
    const cols = await colsOf(table);
    if (!cols.size) continue;
    const parts = [];
    let binds = 0;
    for (const [col, parent, userCol] of refs) {
      if (!cols.has(col)) continue;
      const ids = await ownedIds(parent, userCol);
      if (ids) { parts.push(`${col} IN ${ids.sql}`); binds += ids.binds; }
    }
    if (parts.length) push(table, parts.join(' OR '), binds);
  }

  // Event inbox akun miliknya (payload pesan pihak ketiga): hanya bila
  // tidak ada destination user lain dengan account_id yang sama.
  {
    const cols = await colsOf('inbox_events');
    const destOwned = await ownedWhere('destinations');
    if (cols.has('account_id') && destOwned) {
      pushStmt('inbox_events', env.DB.prepare(
        `DELETE FROM inbox_events
          WHERE account_id IN (SELECT chat_id FROM destinations
                WHERE (${destOwned.where}) AND chat_id IS NOT NULL AND chat_id != '')
            AND NOT EXISTS (SELECT 1 FROM destinations d2
                WHERE d2.chat_id = inbox_events.account_id
                  AND NOT (${destOwned.where.replaceAll('user_id', 'd2.user_id').replaceAll('workspace_id', 'd2.workspace_id')}))`
      ).bind(...Array(destOwned.binds * 2).fill(userId)));
    }
  }

  for (const [table, userCol] of [
    ['ideas'], ['idea_columns'], ['links'], ['automations'],
    ['connect_links', 'owner_user_id'], ['media_assets'], ['affiliate_products'],
    ['posts'], ['destinations'], ['connections'],
  ]) {
    const owned = await ownedWhere(table, userCol);
    if (owned) push(table, owned.where, owned.binds);
  }
  // Tabel milik user tanpa workspace: kredensial, invoice, redemption,
  // webhook, idempotency, kuota, lock, event pembayaran, error log.
  for (const table of ['shopee_affiliate_credentials', 'qris_invoices',
    'billing_voucher_redemptions', 'webhooks', 'webhook_activity', 'hook_subscriptions', 'hook_attempts', 'hook_jobs', 'idempotency_keys',
    'quota_usage', 'account_quota_locks', 'qris_payment_events']) {
    if ((await colsOf(table)).has('user_id')) push(table, 'user_id = ?', 1);
  }
  {
    const owned = await ownedWhere('error_logs');
    if (owned) push('error_logs', owned.where, owned.binds);
  }
  if ((await colsOf('workspace_posting_times')).has('workspace_id') && hasWorkspaces) {
    push('workspace_posting_times', `workspace_id IN ${ownedWs}`, 1);
  }
  // Anonimkan (bukan hapus) klaim trial + audit + pembuat voucher.
  if ((await colsOf('trial_claims')).has('user_id')) {
    pushStmt('trial_claims_anonymized', env.DB.prepare(
      `UPDATE trial_claims
          SET claim_key = substr(claim_key, 1, length(claim_key) - length(?)) || 'deleted'
        WHERE user_id = ? AND kind = 'ip'`
    ).bind(userId, userId));
    pushStmt('trial_claims_anonymized', env.DB.prepare(
      "UPDATE trial_claims SET user_id = 'deleted' WHERE user_id = ?"
    ).bind(userId));
  }
  {
    const cols = await colsOf('admin_audit_logs');
    if (cols.size) {
      const userRow = await env.DB.prepare('SELECT email FROM users WHERE id = ?')
        .bind(userId).first().catch(() => null);
      const sets = [];
      const binds = [];
      if (cols.has('actor_user_id')) { sets.push("actor_user_id = CASE WHEN actor_user_id = ? THEN 'deleted' ELSE actor_user_id END"); binds.push(userId); }
      if (cols.has('actor_email') && userRow?.email) { sets.push("actor_email = CASE WHEN actor_email = ? THEN 'deleted' ELSE actor_email END"); binds.push(userRow.email); }
      if (cols.has('target_id')) { sets.push("target_id = CASE WHEN target_id = ? THEN 'deleted' ELSE target_id END"); binds.push(userId); }
      if (sets.length) {
        pushStmt('admin_audit_logs_anonymized', env.DB.prepare(
          `UPDATE admin_audit_logs SET ${sets.join(', ')}`
        ).bind(...binds));
      }
    }
  }
  if ((await colsOf('billing_vouchers')).has('created_by')) {
    pushStmt('billing_vouchers_anonymized', env.DB.prepare(
      "UPDATE billing_vouchers SET created_by = 'deleted' WHERE created_by = ?"
    ).bind(userId));
  }

  // Invite: milik workspace-nya, atau yang dia kirim/terima di workspace lain.
  {
    const cols = await colsOf('workspace_invites');
    const parts = [];
    let binds = 0;
    if (cols.has('workspace_id') && hasWorkspaces) { parts.push(`workspace_id IN ${ownedWs}`); binds += 1; }
    if (cols.has('invited_by')) { parts.push('invited_by = ?'); binds += 1; }
    if (cols.has('accepted_by')) { parts.push('accepted_by = ?'); binds += 1; }
    if (parts.length) push('workspace_invites', parts.join(' OR '), binds);
  }
  {
    const owned = await ownedWhere('workspace_members');
    if (owned) push('workspace_members', owned.where, owned.binds);
  }
  for (const table of ['api_keys', 'sessions']) {
    if ((await colsOf(table)).has('user_id')) push(table, 'user_id = ?', 1);
  }
  if (hasWorkspaces) push('workspaces', 'user_id = ?', 1);
  push('users', 'id = ?', 1);

  const results = typeof env.DB.batch === 'function'
    ? await env.DB.batch(statements)
    : await Promise.all(statements.map((s) => s.run()));
  const deleted = { r2_objects: r2Objects };
  tables.forEach((table, i) => {
    deleted[table] = (deleted[table] || 0) + (results[i]?.meta?.changes ?? 0);
  });
  return deleted;
}

async function handleDeleteAccount(request, env) {
  const user = await currentUser(env, request);
  if (!user) {
    if (wantsJson(request)) return json({ ok: false, code: 'unauthorized', message: 'Kamu harus masuk dulu untuk menghapus akun.' }, 401);
    return new Response(null, { status: 302, headers: { location: '/login' } });
  }
  const input = await readInput(request);
  const confirm = String(input.confirm ?? input.confirmation ?? '').trim().toLowerCase();
  const fail = (message, status, code) => wantsJson(request)
    ? json({ ok: false, code, message }, status)
    : html(authCard({
        title: 'Hapus akun gagal', sub: message,
        inner: '<p class="trial switch"><a href="/dashboard">Kembali ke dashboard</a></p>',
      }), status);
  if (confirm !== 'hapus') {
    return fail("Konfirmasi tidak cocok. Ketik persis 'hapus' untuk menghapus akun secara permanen.", 400, 'confirmation_mismatch');
  }
  await ensureAccountSecuritySchema(env);
  const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first();
  if (!row) return fail('Sesi tidak berlaku. Masuk lagi.', 401, 'unauthorized');
  if (row.password_hash) {
    const password = String(input.password || '');
    if (!password || !(await verifyPassword(password, row.password_hash))) {
      return fail('Kata sandi salah. Akun belum dihapus.', 403, 'wrong_password');
    }
  }
  let deleted;
  try { deleted = await deleteAccountData(env, user.id); }
  catch (e) {
    if (e.code === 'media_storage_unavailable') return fail('Penyimpanan media belum tersedia. Ulangi penghapusan nanti.',503,e.code);
    return fail('Penghapusan belum terkonfirmasi. Periksa akun sebelum mencoba lagi.', 500, 'delete_failed'); }
  const clearCookie = 'bk_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax';
  if (wantsJson(request)) {
    return json({ ok: true, message: 'Akun dan data terkait sudah dihapus permanen.', deleted }, 200, { 'set-cookie': clearCookie });
  }
  return new Response(null, { status: 302, headers: { location: '/login', 'set-cookie': clearCookie } });
}

// Handler utama untuk integrator index.js. Mengembalikan null bila path
// bukan rute keamanan akun, supaya routing lain tetap jalan.
export async function handleAccountSecurity(request, env, url, path) {
  const method = request.method;
  if (path === '/forgot-password' && method === 'GET') return html(forgotPasswordPage());
  if (path === '/forgot-password' && method === 'POST') return handleForgotPassword(request, env, url);
  if (path === '/reset-password' && method === 'GET') return html(resetPasswordPage());
  if (path === '/reset-password' && method === 'POST') return handleResetPassword(request, env);
  if (path === '/account/delete' && method === 'POST') return handleDeleteAccount(request, env);
  return null;
}
