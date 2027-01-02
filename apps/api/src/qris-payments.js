// Pembayaran paket via QRIS + listener notifikasi merchant (qris-listener).
//
// Ini BUKAN payment gateway: BeresKonten tidak memproses uang dan tidak
// terhubung ke bank. Alurnya: invoice dibuat dengan nominal unik
// (harga paket + kode unik 1-499), user membayar QRIS merchant milik
// pemilik BeresKonten, aplikasi Android NotificationListener di HP
// merchant membaca notifikasi pembayaran masuk, server qris-listener
// meneruskannya sebagai webhook bertanda tangan ke endpoint di sini,
// lalu nominal yang cocok persis dengan invoice pending mengaktifkan
// paket user. Lihat docs/qris-listener-payment.md untuk risiko & batasnya.
//
// Keamanan webhook (dua skema, satu secret env QRIS_LISTENER_WEBHOOK_SECRET):
// 1. Standard Webhooks (dipakai qris-listener): header webhook-id,
//    webhook-timestamp (detik), webhook-signature "v1,<base64 HMAC-SHA256>"
//    atas "<id>.<timestamp>.<body mentah>"; secret berbentuk whsec_<base64>
//    didekode dulu sebelum jadi kunci HMAC.
// 2. HMAC generik (fallback pengirim lain): header x-qris-timestamp
//    (detik atau milidetik) dan x-qris-signature "sha256=<hex HMAC-SHA256>"
//    atas "<timestamp>.<body mentah>", kunci = string secret apa adanya.
// Keduanya: toleransi timestamp 5 menit (anti-replay jendela pendek) dan
// event_id unik di tabel event (anti-replay/idempotency jangka panjang).
// Bila header Standard Webhooks ada, skema itu wajib valid; tidak ada
// fallback diam-diam ke skema generik (anti downgrade).

export const QRIS_PLAN_PRICES_IDR = Object.freeze({
  starter: 9900,
  basic: 14900,
  pro: 19900,
  agency: 99000,
});
// Diskon periode sama dengan halaman billing (account-views.js).
export const QRIS_PERIOD_DISCOUNTS = Object.freeze({ 1: 0, 3: 7, 6: 10, 12: 17 });
export const QRIS_UNIQUE_CODE_MIN = 1;
export const QRIS_UNIQUE_CODE_MAX = 499;
export const QRIS_INVOICE_DEFAULT_TTL_MINUTES = 60;
export const QRIS_MAX_PENDING_PER_USER = 5;
const TIMESTAMP_TOLERANCE_MS = 5 * 60 * 1000;
const MAX_WEBHOOK_BODY_BYTES = 64 * 1024;

const fail = (status, code, message) => Object.assign(new Error(message), { status, code });
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8' },
});
const iso = (ms) => new Date(ms).toISOString();
const toMs = (now) => {
  if (now == null) return Date.now();
  const ms = now instanceof Date ? now.getTime() : Number(now);
  return Number.isFinite(ms) ? ms : Date.now();
};

// ------------------------------------------------------------- konfigurasi

function decodeStandardSecret(secret) {
  // whsec_<base64> -> byte kunci; selain itu string apa adanya (UTF-8).
  if (typeof secret === 'string' && secret.startsWith('whsec_')) {
    try {
      const bin = atob(secret.slice('whsec_'.length));
      return Uint8Array.from(bin, (c) => c.charCodeAt(0));
    } catch {
      return null;
    }
  }
  return new TextEncoder().encode(String(secret || ''));
}

// Terkonfigurasi hanya bila secret cukup panjang; secret lemah/pendek
// diperlakukan sama seperti belum dipasang (jujur, tidak pura-pura aman).
export function qrisListenerConfigured(env) {
  const secret = env?.QRIS_LISTENER_WEBHOOK_SECRET;
  if (!secret || typeof secret !== 'string' || secret.length < 16) return false;
  const key = decodeStandardSecret(secret);
  return !!key && key.length >= 16;
}

const NOT_CONFIGURED_MESSAGE =
  'Pembayaran QRIS otomatis belum aktif: secret webhook QRIS_LISTENER_WEBHOOK_SECRET ' +
  'belum dipasang di server BeresKonten, jadi konfirmasi pembayaran belum bisa berjalan. ' +
  'Invoice tidak dibuat agar tidak ada pembayaran yang menggantung tanpa konfirmasi.';

// ------------------------------------------------------------------ skema

export async function ensureQrisSchema(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS qris_invoices (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    plan TEXT NOT NULL,
    months INTEGER NOT NULL DEFAULT 1,
    base_amount_idr INTEGER NOT NULL,
    unique_code INTEGER NOT NULL,
    amount_idr INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'IDR',
    status TEXT NOT NULL DEFAULT 'pending',
    expires_at TEXT NOT NULL,
    paid_at TEXT,
    paid_event_id TEXT,
    plan_expires_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`).run();
  // Kode unik dan nominal total hanya boleh dipakai satu invoice pending.
  await env.DB.prepare(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_qris_invoices_pending_code
       ON qris_invoices(unique_code) WHERE status = 'pending'`
  ).run();
  await env.DB.prepare(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_qris_invoices_pending_amount
       ON qris_invoices(amount_idr) WHERE status = 'pending'`
  ).run();
  await env.DB.prepare(
    'CREATE INDEX IF NOT EXISTS idx_qris_invoices_user ON qris_invoices(user_id, created_at DESC)'
  ).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS qris_payment_events (
    event_id TEXT PRIMARY KEY,
    amount_idr INTEGER,
    status TEXT NOT NULL DEFAULT 'received',
    reason TEXT,
    invoice_id TEXT,
    user_id TEXT,
    source TEXT,
    merchant_id TEXT,
    payload_hash TEXT,
    duplicate_count INTEGER NOT NULL DEFAULT 0,
    received_at TEXT NOT NULL,
    processed_at TEXT,
    last_duplicate_at TEXT
  )`).run();
  // users: buat bentuk minimal bila belum ada (auth akan menambah kolomnya
  // sendiri), lalu tambah kolom paket yang belum ada secara aman.
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, email TEXT UNIQUE, name TEXT, picture TEXT, provider TEXT,
    trial_ends_at TEXT, plan TEXT, plan_expires_at TEXT,
    created_at TEXT, updated_at TEXT)`).run();
  const cols = await env.DB.prepare('PRAGMA table_info(users)').all().catch(() => ({ results: [] }));
  const have = new Set((cols.results || []).map((c) => c.name));
  for (const [name, type] of [['plan','TEXT'],['plan_expires_at','TEXT'],
      ['is_admin','INTEGER DEFAULT 0'],['status',"TEXT NOT NULL DEFAULT 'active'"]]) {
    if (!have.has(name)) {
      await env.DB.prepare(`ALTER TABLE users ADD COLUMN ${name} ${type}`).run().catch(() => {});
      have.add(name);
    }
  }
  return have;
}

// Invoice pending yang lewat expiry ditandai expired agar kode uniknya
// bebas dipakai lagi dan tidak bisa lagi dicocokkan webhook.
export async function expireStaleQrisInvoices(env, now) {
  const res = await env.DB.prepare(
    `UPDATE qris_invoices SET status = 'expired', updated_at = ?
      WHERE status = 'pending' AND expires_at <= ?`
  ).bind(iso(toMs(now)), iso(toMs(now))).run();
  return res?.meta?.changes ?? 0;
}

// ----------------------------------------------------------------- invoice

export function qrisBaseAmountIdr(plan, months) {
  const price = Object.hasOwn(QRIS_PLAN_PRICES_IDR, plan) ? QRIS_PLAN_PRICES_IDR[plan] : null;
  const discount = Object.hasOwn(QRIS_PERIOD_DISCOUNTS, months) ? QRIS_PERIOD_DISCOUNTS[months] : undefined;
  if (!price || discount === undefined) return null;
  return Math.round((price * months * (100 - discount)) / 100);
}

function publicInvoice(row, env) {
  if (!row) return null;
  return {
    id: row.id,
    plan: row.plan,
    months: row.months,
    base_amount_idr: row.base_amount_idr,
    unique_code: row.unique_code,
    amount_idr: row.amount_idr,
    currency: row.currency || 'IDR',
    status: row.status,
    expires_at: row.expires_at,
    paid_at: row.paid_at || null,
    plan_expires_at: row.plan_expires_at || null,
    created_at: row.created_at,
    payment_method: 'qris_listener',
    qris_listener_configured: qrisListenerConfigured(env),
    payment_instructions:
      `Bayar QRIS tepat Rp${Number(row.amount_idr).toLocaleString('id-ID')} ` +
      `(termasuk kode unik ${row.unique_code}) sebelum ${row.expires_at}. ` +
      'Nominal harus persis sama; nominal berbeda tidak terkonfirmasi otomatis. QR merchant hanya tampil di detail invoice dashboard; jika QR tidak tampil atau nama merchant berbeda, jangan bayar.',
  };
}

function randomUnusedCode(used) {
  const free = [];
  for (let code = QRIS_UNIQUE_CODE_MIN; code <= QRIS_UNIQUE_CODE_MAX; code++) {
    if (!used.has(code)) free.push(code);
  }
  if (!free.length) return null;
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return free[buf[0] % free.length];
}

export async function createQrisInvoice(env, userId, input = {}, now) {
  if (!userId) throw fail(403, 'api_key_not_bound_to_user', 'Invoice hanya bisa dibuat untuk user yang terautentikasi');
  await ensureQrisSchema(env).catch(() => {});
  const ownerRow = await env.DB.prepare('SELECT is_admin, status, plan, plan_expires_at FROM users WHERE id = ?').bind(userId).first().catch(() => null);
  if (Number(ownerRow?.is_admin) === 1 && ownerRow?.status !== 'disabled') {
    throw fail(409, 'owner_permanent_plan', 'Akun pemilik adalah Agency permanen tanpa pembayaran; invoice tidak diperlukan');
  }
  if (!qrisListenerConfigured(env)) throw fail(503, 'qris_listener_not_configured', NOT_CONFIGURED_MESSAGE);
  const plan = String(input.plan || '').trim().toLowerCase();
  if (!Object.hasOwn(QRIS_PLAN_PRICES_IDR, plan)) {
    throw fail(400, 'invalid_plan', `Paket tidak dikenal: ${input.plan || '(kosong)'}. Pilihan: ${Object.keys(QRIS_PLAN_PRICES_IDR).join(', ')}`);
  }
  const months = input.months === undefined ? 1 : Number(input.months);
  const rank = { starter: 1, basic: 2, pro: 3, agency: 4 };
  const currentExpiry = ownerRow?.plan_expires_at ? Date.parse(ownerRow.plan_expires_at) : NaN;
  if (rank[ownerRow?.plan] > rank[plan] && (!ownerRow.plan_expires_at || currentExpiry > toMs(now))) {
    throw fail(409, 'higher_plan_active', 'Paket yang lebih tinggi masih aktif. Paket lebih rendah tidak dijual untuk memperpanjang paket tinggi; tunggu paket aktif berakhir atau beli paket yang sama/lebih tinggi.');
  }
  if (!Object.hasOwn(QRIS_PERIOD_DISCOUNTS, months)) {
    throw fail(400, 'invalid_months', 'Periode harus salah satu dari 1, 3, 6, atau 12 bulan');
  }
  const ttl = input.expires_in_minutes === undefined
    ? QRIS_INVOICE_DEFAULT_TTL_MINUTES
    : Number(input.expires_in_minutes);
  if (!Number.isInteger(ttl) || ttl < 5 || ttl > 1440) {
    throw fail(400, 'invalid_expiry', 'expires_in_minutes harus bilangan bulat 5 sampai 1440');
  }

  await ensureQrisSchema(env);
  const nowMs = toMs(now);
  await expireStaleQrisInvoices(env, nowMs);

  // Invoice pending yang sama (user+paket+periode) dipakai ulang, bukan
  // membuat kode unik baru yang menghabiskan pool 1-499.
  const existing = await env.DB.prepare(
    `SELECT * FROM qris_invoices
      WHERE user_id = ? AND plan = ? AND months = ? AND status = 'pending' AND expires_at > ?
      ORDER BY created_at DESC LIMIT 1`
  ).bind(userId, plan, months, iso(nowMs)).first();
  if (existing) return { invoice: publicInvoice(existing, env), reused: true };

  const pending = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM qris_invoices WHERE user_id = ? AND status = 'pending'`
  ).bind(userId).first();
  if ((pending?.n || 0) >= QRIS_MAX_PENDING_PER_USER) {
    throw fail(409, 'too_many_pending_invoices',
      `Masih ada ${pending.n} invoice pending. Bayar atau tunggu kedaluwarsa dulu sebelum membuat invoice baru`);
  }

  const baseAmount = qrisBaseAmountIdr(plan, months);
  // Coba beberapa kali: tabrakan indeks unik (race antar-request) memilih
  // kode lain, bukan gagal ke user.
  for (let attempt = 0; attempt < 12; attempt++) {
    const { results } = await env.DB.prepare(
      `SELECT unique_code FROM qris_invoices WHERE status = 'pending'`
    ).all();
    const usedCodes = new Set((results || []).map((r) => r.unique_code));
    // Karantina nominal 24 jam: pembayaran telat tidak boleh mengaktifkan
    // invoice baru yang nominalnya diterbitkan ulang.
    const { results: recent } = await env.DB.prepare(
      `SELECT amount_idr FROM qris_invoices WHERE status != 'pending' AND updated_at >= ?`
    ).bind(iso(nowMs - 24 * 3600000)).all().catch(() => ({ results: [] }));
    for (const r of recent || []) { const c = Number(r.amount_idr) - baseAmount; if (c >= 1 && c <= 499) usedCodes.add(c); }
    const code = randomUnusedCode(usedCodes);
    if (code === null) {
      throw fail(409, 'unique_code_exhausted',
        'Semua kode unik 1-499 sedang dipakai invoice pending. Coba lagi setelah sebagian kedaluwarsa');
    }
    const row = {
      id: crypto.randomUUID(),
      user_id: userId,
      plan,
      months,
      base_amount_idr: baseAmount,
      unique_code: code,
      amount_idr: baseAmount + code,
      currency: 'IDR',
      status: 'pending',
      expires_at: iso(nowMs + ttl * 60 * 1000),
      created_at: iso(nowMs),
      updated_at: iso(nowMs),
    };
    try {
      // Insert bersyarat cap pending + tidak ada invoice pending sama:
      // request bersamaan tidak melewati cap dan tidak membuat duplikat.
      const inserted = await env.DB.prepare(
        `INSERT INTO qris_invoices
           (id, user_id, plan, months, base_amount_idr, unique_code, amount_idr,
            currency, status, expires_at, created_at, updated_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
          WHERE (SELECT COUNT(*) FROM qris_invoices
                  WHERE user_id = ? AND status = 'pending') < ?
            AND NOT EXISTS (SELECT 1 FROM qris_invoices
                  WHERE user_id = ? AND plan = ? AND months = ?
                    AND status = 'pending' AND expires_at > ?)`
      ).bind(row.id, row.user_id, row.plan, row.months, row.base_amount_idr,
        row.unique_code, row.amount_idr, row.currency, row.status,
        row.expires_at, row.created_at, row.updated_at,
        userId, QRIS_MAX_PENDING_PER_USER, userId, plan, months, iso(nowMs)).run();
      if ((inserted?.meta?.changes ?? 0) !== 1) {
        const winner = await env.DB.prepare(
          `SELECT * FROM qris_invoices
            WHERE user_id = ? AND plan = ? AND months = ? AND status = 'pending' AND expires_at > ?
            ORDER BY created_at DESC LIMIT 1`
        ).bind(userId, plan, months, iso(nowMs)).first();
        if (winner) return { invoice: publicInvoice(winner, env), reused: true };
        throw fail(409, 'too_many_pending_invoices',
          'Terlalu banyak invoice pending. Bayar atau tunggu kedaluwarsa dulu sebelum membuat invoice baru');
      }
      return { invoice: publicInvoice(row, env), reused: false };
    } catch (err) {
      if (!/unique|constraint/i.test(String(err?.message || err))) throw err;
    }
  }
  throw fail(409, 'unique_code_exhausted', 'Kode unik tidak berhasil dialokasikan, coba lagi sebentar lagi');
}

export async function listQrisInvoices(env, userId, { status, limit } = {}, now) {
  await ensureQrisSchema(env);
  await expireStaleQrisInvoices(env, now);
  const lim = Math.min(100, Math.max(1, Number(limit) || 20));
  const wanted = ['pending', 'paid', 'expired'].includes(String(status || '').toLowerCase())
    ? String(status).toLowerCase()
    : null;
  const { results } = wanted
    ? await env.DB.prepare(
        'SELECT * FROM qris_invoices WHERE user_id = ? AND status = ? ORDER BY created_at DESC LIMIT ?'
      ).bind(userId, wanted, lim).all()
    : await env.DB.prepare(
        'SELECT * FROM qris_invoices WHERE user_id = ? ORDER BY created_at DESC LIMIT ?'
      ).bind(userId, lim).all();
  return { data: (results || []).map((row) => publicInvoice(row, env)) };
}

export async function getQrisInvoice(env, userId, id, now) {
  await ensureQrisSchema(env);
  await expireStaleQrisInvoices(env, now);
  const row = await env.DB.prepare(
    'SELECT * FROM qris_invoices WHERE id = ? AND user_id = ?'
  ).bind(String(id || ''), userId).first();
  return row ? publicInvoice(row, env) : null;
}

// ------------------------------------------------------------ tanda tangan

function headerValue(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(name);
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return null;
}

async function hmacSha256(keyBytes, text) {
  const key = await crypto.subtle.importKey(
    'raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)));
}

const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));

function timingSafeEqual(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

function parseTimestampMs(value, { allowMillis }) {
  const text = String(value || '').trim();
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  // Standard Webhooks selalu detik. Skema generik menerima detik/milidetik.
  return allowMillis && n > 1e11 ? n : n * 1000;
}

const sigFail = (code, message) => ({ ok: false, status: 401, code, message });

// Verifikasi tanda tangan webhook listener. Mengembalikan
// { ok, scheme, event_id } atau { ok:false, status, code, message }.
export async function verifyQrisListenerSignature(env, rawBody, headers, now) {
  if (!qrisListenerConfigured(env)) {
    return { ok: false, status: 503, code: 'qris_listener_not_configured', message: NOT_CONFIGURED_MESSAGE };
  }
  const secret = env.QRIS_LISTENER_WEBHOOK_SECRET;
  const nowMs = toMs(now);
  const stdId = headerValue(headers, 'webhook-id');
  const stdTs = headerValue(headers, 'webhook-timestamp');
  const stdSig = headerValue(headers, 'webhook-signature');

  if (stdId || stdTs || stdSig) {
    // Standard Webhooks (qris-listener). Ketiganya wajib ada.
    if (!stdId || !stdTs || !stdSig) {
      return sigFail('signature_incomplete', 'Header Standard Webhooks tidak lengkap (webhook-id, webhook-timestamp, webhook-signature)');
    }
    const tsMs = parseTimestampMs(stdTs, { allowMillis: false });
    if (tsMs === null || Math.abs(nowMs - tsMs) > TIMESTAMP_TOLERANCE_MS) {
      return sigFail('timestamp_out_of_tolerance', 'Timestamp webhook di luar toleransi 5 menit (anti-replay)');
    }
    const expected = toBase64(await hmacSha256(
      decodeStandardSecret(secret), `${stdId}.${stdTs}.${rawBody}`
    ));
    const given = String(stdSig).split(/\s+/)
      .map((part) => part.trim())
      .filter((part) => part.startsWith('v1,'))
      .map((part) => part.slice(3));
    if (!given.some((candidate) => timingSafeEqual(candidate, expected))) {
      return sigFail('signature_mismatch', 'Tanda tangan webhook tidak cocok');
    }
    return { ok: true, scheme: 'standard_webhooks', event_id: String(stdId) };
  }

  const genTs = headerValue(headers, 'x-qris-timestamp');
  const genSig = headerValue(headers, 'x-qris-signature')
    || headerValue(headers, 'x-webhook-signature');
  if (!genTs || !genSig) {
    return sigFail('signature_required',
      'Tanda tangan webhook wajib: Standard Webhooks (webhook-id/timestamp/signature) atau HMAC generik (x-qris-timestamp + x-qris-signature)');
  }
  const tsMs = parseTimestampMs(genTs, { allowMillis: true });
  if (tsMs === null || Math.abs(nowMs - tsMs) > TIMESTAMP_TOLERANCE_MS) {
    return sigFail('timestamp_out_of_tolerance', 'Timestamp webhook di luar toleransi 5 menit (anti-replay)');
  }
  const expected = toHex(await hmacSha256(
    new TextEncoder().encode(secret), `${genTs}.${rawBody}`
  ));
  const given = String(genSig).trim().toLowerCase().replace(/^sha256=/, '');
  if (!timingSafeEqual(given, expected)) {
    return sigFail('signature_mismatch', 'Tanda tangan webhook tidak cocok');
  }
  return { ok: true, scheme: 'hmac_generic', event_id: null };
}

// ------------------------------------------------------------------ webhook

// Nominal rupiah bulat dari angka atau teks notifikasi ("Rp10.123",
// "10123", "10.123,00"). Selain itu null (tidak ditebak).
export function parseAmountIdr(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 ? value : null;
  }
  if (typeof value !== 'string') return null;
  let text = value.trim().replace(/^rp\.?\s*/i, '').replace(/\s+/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d{2})?$/.test(text)) text = text.replace(/\./g, '');
  if (/^\d+,\d{2}$/.test(text)) {
    if (!text.endsWith(',00')) return null;
    text = text.slice(0, -3);
  }
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function pickField(body, names) {
  // Payload asli qris-listener: payment.paid -> data.invoice.payable,
  // payment.unmatched -> data.amount. Keduanya harus terbaca.
  const scopes = [body, body?.data, body?.data?.invoice, body?.data?.payment, body?.invoice, body?.payment];
  for (const name of names) {
    for (const scope of scopes) {
      if (scope?.[name] !== undefined && scope?.[name] !== null && scope?.[name] !== '') return scope[name];
    }
  }
  return null;
}

const cleanText = (value, max = 120) => {
  const text = String(value ?? '').trim().slice(0, max);
  return text || null;
};

function addMonthsClamped(ms, months) {
  const d = new Date(ms);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.getTime();
}

// Aktifkan/perpanjang paket user dari invoice yang terbayar. Paket yang
// sama dan masih aktif diperpanjang dari expiry lama; paket berbeda
// berlaku segera dari sekarang (sisa paket lama tidak ditumpuk).
const PLAN_RANK = { free: 0, starter: 1, basic: 2, pro: 3, agency: 4 };
async function activatePlan(env, invoice, nowMs, userCols) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const user = await env.DB.prepare(
      'SELECT id, plan, plan_expires_at, trial_ends_at, is_admin, status FROM users WHERE id = ?'
    ).bind(invoice.user_id).first();
    if (!user) return null;
    if (Number(user.is_admin) === 1 && user.status !== 'disabled') return null;
    const currentExpiry = user.plan_expires_at ? Date.parse(user.plan_expires_at) : NaN;
    const currentActive = PLAN_RANK[user.plan] > 0 && (!user.plan_expires_at || currentExpiry > nowMs);
    // Grant tanpa expiry tidak diubah jadi berbatas.
    if (currentActive && !user.plan_expires_at && PLAN_RANK[user.plan] >= PLAN_RANK[invoice.plan]) return null;
    // Invoice lama/race paket lebih rendah tidak boleh memperpanjang paket
    // tinggi sebulan penuh. Nilainya dikonversi proporsional harga paket
    // aktif (mis. Starter ke Agency sekitar 3 hari), bukan durasi penuh.
    const keepHigher = currentActive && PLAN_RANK[user.plan] > PLAN_RANK[invoice.plan];
    const targetPlan = keepHigher ? user.plan : invoice.plan;
    const startMs = currentActive && Number.isFinite(currentExpiry) && currentExpiry > nowMs
      && (keepHigher || user.plan === invoice.plan) ? currentExpiry : nowMs;
    let expiryMs = keepHigher
      ? startMs + Math.round((Number(invoice.base_amount_idr || 0) / QRIS_PLAN_PRICES_IDR[user.plan]) * 30 * 86400000)
      : addMonthsClamped(startMs, invoice.months);
    const trialEnd = user.trial_ends_at ? Date.parse(user.trial_ends_at) : NaN;
    if (Number.isFinite(trialEnd) && trialEnd > expiryMs && PLAN_RANK[targetPlan] < PLAN_RANK.pro) expiryMs = trialEnd;
    const planExpiresAt = iso(expiryMs);
    const sets = ['plan = ?', 'plan_expires_at = ?'];
    const binds = [targetPlan, planExpiresAt];
    if (userCols.has('updated_at')) { sets.push('updated_at = ?'); binds.push(iso(nowMs)); }
    binds.push(invoice.user_id, user.plan ?? null, user.plan_expires_at ?? null);
    const res = await env.DB.prepare(
      `UPDATE users SET ${sets.join(', ')} WHERE id = ? AND plan IS ? AND plan_expires_at IS ?`
    ).bind(...binds).run();
    if ((res?.meta?.changes ?? 0) === 1) return planExpiresAt;
  }
  throw Object.assign(new Error('Aktivasi paket bersamaan gagal, perlu rekonsiliasi'), { code: 'plan_activation_conflict' });
}

// Proses satu event pembayaran dari listener. Dipisah dari handler HTTP
// agar bisa dites tanpa Request. Semua event bertanda tangan valid
// dicatat; hanya nominal persis + invoice pending belum kedaluwarsa
// yang mengaktifkan paket.
export async function processQrisPaymentEvent(env, { eventId, body, rawBody, scheme, _reprocessed = false } = {}, now) {
  const nowMs = toMs(now);
  const userCols = await ensureQrisSchema(env);
  await expireStaleQrisInvoices(env, nowMs);

  const actualAmount = parseAmountIdr(pickField(body, ['amount', 'nominal', 'total_idr', 'total']));
  const payableAmount = parseAmountIdr(pickField(body, ['payable', 'amount_idr']));
  const amountMismatch = actualAmount !== null && payableAmount !== null && actualAmount !== payableAmount;
  const amount = actualAmount ?? payableAmount;
  const type = cleanText(pickField(body, ['type', 'event', 'event_type']), 80);
  const source = cleanText(pickField(body, ['source', 'app', 'package_name', 'provider']));
  const merchantId = cleanText(pickField(body, ['merchant_id', 'merchantId']));
  const payloadHash = toHex(new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawBody || JSON.stringify(body || {})))
  ));

  // Klaim event_id lebih dulu: pengiriman ulang (retry listener) dengan
  // event_id sama tidak pernah diproses dua kali.
  try {
    await env.DB.prepare(
      `INSERT INTO qris_payment_events
         (event_id, amount_idr, status, source, merchant_id, payload_hash, received_at)
       VALUES (?, ?, 'received', ?, ?, ?, ?)`
    ).bind(eventId, amount, source, merchantId, payloadHash, iso(nowMs)).run();
  } catch (err) {
    if (!/unique|constraint/i.test(String(err?.message || err))) throw err;
    const prior = await env.DB.prepare(
      'SELECT * FROM qris_payment_events WHERE event_id = ?'
    ).bind(eventId).first();
    // Event menggantung 'received' (Worker mati di tengah) boleh diproses
    // ulang sekali setelah basi; klaim invoice atomik mencegah dobel.
    const pendingActivation = prior?.status === 'received' && !prior.processed_at
      ? await env.DB.prepare("SELECT id FROM qris_invoices WHERE paid_event_id = ? AND status = 'paid_pending_activation'").bind(eventId).first().catch(() => null)
      : null;
    if (!_reprocessed && prior?.status === 'received' && !prior.processed_at
        && (pendingActivation || Date.parse(prior.received_at) < nowMs - 5 * 60_000)) {
      const del = await env.DB.prepare(
        "DELETE FROM qris_payment_events WHERE event_id=? AND status='received' AND processed_at IS NULL AND received_at=?"
      ).bind(eventId, prior.received_at).run();
      if ((del?.meta?.changes ?? 0) === 1) {
        return processQrisPaymentEvent(env, { eventId, body, rawBody, scheme, _reprocessed: true }, now);
      }
    }
    await env.DB.prepare(
      `UPDATE qris_payment_events
          SET duplicate_count = duplicate_count + 1, last_duplicate_at = ?
        WHERE event_id = ?`
    ).bind(iso(nowMs), eventId).run();
    return {
      ok: true,
      duplicate: true,
      matched: prior?.status === 'matched',
      status: prior?.status || 'duplicate',
      invoice_id: prior?.invoice_id || null,
      scheme,
      message: 'Event sudah pernah diterima; tidak diproses ulang',
    };
  }

  const finish = async (status, reason, invoiceId = null, userId = null, extra = {}) => {
    await env.DB.prepare(
      `UPDATE qris_payment_events
          SET status = ?, reason = ?, invoice_id = ?, user_id = ?, processed_at = ?
        WHERE event_id = ?`
    ).bind(status, reason, invoiceId, userId, iso(nowMs), eventId).run();
    return { ok: true, duplicate: false, matched: status === 'matched', status, reason, invoice_id: invoiceId, scheme, ...extra };
  };

  if (type && !['payment.paid', 'payment.unmatched', 'payment.received'].includes(type)) {
    return finish('unmatched', 'unsupported_event_type');
  }
  const livemode = pickField(body, ['livemode', 'live_mode']);
  if (livemode === false || livemode === 'false' || livemode === 0) {
    return finish('unmatched', 'test_mode_event');
  }
  const invoiceStatus = cleanText(body?.data?.invoice?.status || body?.invoice?.status, 40);
  if (type === 'payment.paid' && invoiceStatus && invoiceStatus !== 'paid') {
    return finish('unmatched', 'invoice_not_paid');
  }
  const expectedMerchant = env.QRIS_MERCHANT_ID || null;
  if (expectedMerchant && String(merchantId || '') !== String(expectedMerchant)) {
    return finish('unmatched', 'merchant_mismatch');
  }
  if (amountMismatch) return finish('unmatched', 'amount_mismatch');
  if (amount === null) return finish('unmatched', 'invalid_amount');

  const invoice = await env.DB.prepare(
    `SELECT * FROM qris_invoices
      WHERE amount_idr = ? AND ((status = 'pending' AND expires_at > ?)
        OR (status = 'paid_pending_activation' AND paid_event_id = ?))
      ORDER BY CASE WHEN status = 'paid_pending_activation' THEN 0 ELSE 1 END, created_at ASC LIMIT 1`
  ).bind(amount, iso(nowMs), eventId).first();
  if (!invoice) return finish('unmatched', 'no_pending_invoice_for_amount');

  const user = await env.DB.prepare('SELECT id FROM users WHERE id = ?')
    .bind(invoice.user_id).first();
  if (!user) return finish('unmatched', 'invoice_user_not_found', invoice.id, invoice.user_id);

  // Klaim invoice secara atomik: hanya satu event yang bisa membayarnya.
  if (invoice.status === 'pending') {
    const claim = await env.DB.prepare(
      `UPDATE qris_invoices
          SET status = 'paid_pending_activation', paid_at = ?, paid_event_id = ?, updated_at = ?
        WHERE id = ? AND status = 'pending' AND expires_at > ?`
    ).bind(iso(nowMs), eventId, iso(nowMs), invoice.id, iso(nowMs)).run();
    if ((claim?.meta?.changes ?? 0) !== 1) {
      return finish('unmatched', 'invoice_no_longer_pending', invoice.id, invoice.user_id);
    }
  }
  // Bila aktivasi gagal, invoice tetap paid_pending_activation dan event
  // tetap received: retry listener memproses ulang aktivasi, bukan unmatched.
  const planExpiresAt = await activatePlan(env, invoice, nowMs, userCols);
  await env.DB.prepare(
    "UPDATE qris_invoices SET status = 'paid', plan_expires_at = ?, updated_at = ? WHERE id = ? AND status = 'paid_pending_activation' AND paid_event_id = ?"
  ).bind(planExpiresAt, iso(nowMs), invoice.id, eventId).run();
  return finish('matched', null, invoice.id, invoice.user_id, {
    plan: invoice.plan,
    plan_expires_at: planExpiresAt,
    amount_idr: amount,
  });
}

export async function handleQrisListenerWebhook(env, request, now) {
  if (!qrisListenerConfigured(env)) {
    return json({ error: { code: 'qris_listener_not_configured', message: NOT_CONFIGURED_MESSAGE } }, 503);
  }
  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).length > MAX_WEBHOOK_BODY_BYTES) {
    return json({ error: { code: 'payload_too_large', message: 'Body webhook terlalu besar' } }, 413);
  }
  const check = await verifyQrisListenerSignature(env, rawBody, request.headers, now);
  if (!check.ok) return json({ error: { code: check.code, message: check.message } }, check.status);

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: { code: 'invalid_json', message: 'Body webhook bukan JSON' } }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ error: { code: 'invalid_payload', message: 'Body webhook harus objek JSON' } }, 400);
  }
  const eventId = cleanText(
    check.event_id || pickField(body, ['event_id', 'id', 'transaction_id', 'reference_id']), 200
  );
  if (!eventId) {
    return json({
      error: {
        code: 'event_id_required',
        message: 'event_id wajib ada (atau header webhook-id) agar pengiriman ulang tidak diproses dua kali',
      },
    }, 400);
  }
  try {
    const outcome = await processQrisPaymentEvent(
      env, { eventId, body, rawBody, scheme: check.scheme }, now
    );
    // 200 untuk matched/unmatched/duplicate: event sudah dicatat, retry
    // listener tidak akan mengubah hasil. Unmatched direkonsiliasi manual.
    return json(outcome, 200);
  } catch (err) {
    return json({
      error: { code: 'qris_webhook_failed', message: 'Event pembayaran gagal diproses, silakan kirim ulang' },
    }, 500);
  }
}

// -------------------------------------------------------------- REST billing

export const isQrisBillingPath = (path) =>
  path === '/v1/billing/qris-invoices' || path.startsWith('/v1/billing/qris-invoices/');

// Handler REST invoice; userId sudah terautentikasi pemanggil (sesi
// dashboard atau API key terikat user). Mengembalikan null bila path
// bukan billing QRIS.
export async function handleQrisBillingRequest(env, { userId, method, path, body = {}, query = {} } = {}, now) {
  if (!isQrisBillingPath(path)) return null;
  try {
    if (!userId) throw fail(403, 'api_key_not_bound_to_user', 'Invoice hanya untuk user terautentikasi');
    if (path === '/v1/billing/qris-invoices' && method === 'POST') {
      const { invoice, reused } = await createQrisInvoice(env, userId, body, now);
      return json({ data: invoice, reused }, reused ? 200 : 201);
    }
    if (path === '/v1/billing/qris-invoices' && method === 'GET') {
      return json(await listQrisInvoices(env, userId, query, now));
    }
    const match = path.match(/^\/v1\/billing\/qris-invoices\/([^/]+)$/);
    if (match && method === 'GET') {
      const invoice = await getQrisInvoice(env, userId, decodeURIComponent(match[1]), now);
      if (!invoice) throw fail(404, 'not_found', 'Invoice tidak ditemukan');
      return json({ data: invoice });
    }
    throw fail(404, 'not_found', 'Endpoint billing QRIS tidak ditemukan');
  } catch (err) {
    return json(
      { error: { code: err.code || 'qris_billing_failed', message: err.message } },
      err.status || 500
    );
  }
}
