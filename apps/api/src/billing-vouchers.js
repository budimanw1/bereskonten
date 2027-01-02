// Voucher dan pengelolaan invoice di atas skema QRIS yang sudah ada
// (qris-payments.js). Modul ini TIDAK mengubah alur webhook listener:
// invoice berdiskon voucher tetap ditulis ke tabel qris_invoices yang
// sama dengan nominal akhir = base_amount_idr (setelah diskon) +
// unique_code, sehingga processQrisPaymentEvent mencocokkan nominal
// persis dan mengaktifkan paket seperti biasa.
//
// Karena webhook QRIS tidak memanggil modul ini, finalisasi voucher
// dicatat lewat syncBillingVoucherState(): idempoten, aman dipanggil
// berulang, dan dipanggil otomatis (lazy) oleh fungsi baca/tulis di
// modul ini. Integrasi di index.js cukup memanggilnya setelah
// handleQrisListenerWebhook, atau mengandalkan lazy-sync saat user
// membuka daftar invoice.
//
// Status invoice tambahan: 'cancelled' (pembatalan oleh pemilik saat
// masih pending). Webhook hanya mencocokkan status 'pending', jadi
// invoice cancelled tidak akan pernah terbayar/teraktivasi, dan kode
// uniknya bebas karena indeks unik qris hanya untuk baris pending.

import {
  QRIS_PLAN_PRICES_IDR,
  QRIS_UNIQUE_CODE_MIN,
  QRIS_UNIQUE_CODE_MAX,
  QRIS_INVOICE_DEFAULT_TTL_MINUTES,
  QRIS_MAX_PENDING_PER_USER,
  ensureQrisSchema,
  expireStaleQrisInvoices,
  qrisBaseAmountIdr,
  qrisListenerConfigured,
  createQrisInvoice,
} from './qris-payments.js';

// Base akhir invoice tidak boleh di bawah ini: voucher 100%/fixed besar
// dipotong sampai batas ini agar tetap ada pembayaran QRIS nyata yang
// bisa dicocokkan listener (bukan invoice Rp0 yang menggantung).
export const VOUCHER_MIN_PAYABLE_BASE_IDR = 1000;
export const BILLING_INVOICE_STATUSES = Object.freeze(['pending', 'paid', 'expired', 'cancelled']);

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

// ------------------------------------------------------------------ skema

export async function ensureBillingVoucherSchema(env) {
  await ensureQrisSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS billing_vouchers (
    code TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    value INTEGER NOT NULL,
    plan TEXT,
    quota INTEGER,
    used_count INTEGER NOT NULL DEFAULT 0,
    starts_at TEXT,
    expires_at TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`).run();
  // Reservasi voucher terikat satu invoice: 'reserved' saat invoice
  // pending, 'redeemed' setelah terbayar, 'released' bila invoice
  // dibatalkan/kedaluwarsa (kuota dikembalikan, user boleh mencoba lagi).
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS billing_voucher_redemptions (
    id TEXT PRIMARY KEY,
    voucher_code TEXT NOT NULL,
    user_id TEXT NOT NULL,
    invoice_id TEXT NOT NULL UNIQUE,
    discount_idr INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'reserved',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare(
    'CREATE INDEX IF NOT EXISTS idx_voucher_redemptions_user ON billing_voucher_redemptions(user_id, voucher_code, status)'
  ).run();
  // Satu reservasi aktif/terbayar per user+voucher. Gagal dibuat bila data
  // lama punya duplikat; insert bersyarat di bawah tetap mencegah baru.
  await env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_voucher_redemption_one_active
    ON billing_voucher_redemptions(user_id, voucher_code)
    WHERE status IN ('reserved', 'redeemed')`).run().catch(() => {});
}

async function requireUser(env, userId) {
  if (!userId) throw fail(403, 'api_key_not_bound_to_user', 'Hanya untuk user yang terautentikasi');
  const user = await env.DB.prepare('SELECT id, is_admin, status FROM users WHERE id = ?').bind(userId).first().catch(async () => env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(userId).first());
  if (!user) throw fail(404, 'user_not_found', 'User tidak ditemukan');
  return user;
}

// ---------------------------------------------------------- sync voucher

async function releaseRedemptionsForDeadInvoices(env, nowMs) {
  // Transisi + RETURNING dalam satu statement: hanya baris yang benar-benar
  // diubah panggilan ini yang mengurangi used_count, jadi sync bersamaan
  // tidak mengurangi kuota dua kali.
  const { results } = await env.DB.prepare(
    `UPDATE billing_voucher_redemptions SET status = 'released', updated_at = ?
      WHERE status = 'reserved'
        AND invoice_id IN (SELECT id FROM qris_invoices WHERE status IN ('expired', 'cancelled'))
      RETURNING voucher_code`
  ).bind(iso(nowMs)).all();
  if (!results?.length) return 0;
  const byCode = new Map();
  for (const row of results) byCode.set(row.voucher_code, (byCode.get(row.voucher_code) || 0) + 1);
  for (const [code, n] of byCode) {
    await env.DB.prepare(
      `UPDATE billing_vouchers
          SET used_count = MAX(0, used_count - ?), updated_at = ?
        WHERE code = ?`
    ).bind(n, iso(nowMs), code).run();
  }
  return results.length;
}

export async function onQrisInvoicePaid(env, invoiceId, now) {
  const outcome = await syncBillingVoucherState(env, now);
  return { invoice_id: invoiceId || null, ...outcome };
}

// Satu pintu penyelarasan: kedaluwarsakan invoice pending basi,
// bebaskan reservasi voucher invoice mati, lalu finalisasi voucher
// invoice terbayar.
export async function syncBillingVoucherState(env, now) {
  await ensureBillingVoucherSchema(env);
  const nowMs = toMs(now);
  const expired = await expireStaleQrisInvoices(env, nowMs);
  const released = await releaseRedemptionsForDeadInvoices(env, nowMs);
  const finalized = await env.DB.prepare(
    `UPDATE billing_voucher_redemptions SET status = 'redeemed', updated_at = ?
      WHERE status = 'reserved'
        AND invoice_id IN (SELECT id FROM qris_invoices WHERE status = 'paid')`
  ).bind(iso(nowMs)).run();
  return {
    expired_invoices: expired,
    released_vouchers: released,
    redeemed_vouchers: finalized?.meta?.changes ?? 0,
  };
}

// ----------------------------------------------------------------- voucher

export function normalizeVoucherCode(code) {
  return String(code || '').trim().toUpperCase();
}

// Diskon murni dari base: percent dibulatkan ke bawah, fixed apa adanya,
// keduanya dipotong agar base akhir >= VOUCHER_MIN_PAYABLE_BASE_IDR.
export function computeVoucherDiscountIdr(baseAmountIdr, voucher) {
  const base = Number(baseAmountIdr);
  if (!Number.isInteger(base) || base <= 0 || !voucher) return 0;
  const raw = voucher.kind === 'percent'
    ? Math.floor((base * Number(voucher.value)) / 100)
    : Number(voucher.value);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.max(0, Math.min(Math.floor(raw), base - VOUCHER_MIN_PAYABLE_BASE_IDR));
}

const publicVoucher = (row) => (row ? {
  code: row.code,
  kind: row.kind,
  value: row.value,
  plan: row.plan || null,
  quota: row.quota ?? null,
  used_count: row.used_count,
  quota_remaining: row.quota == null ? null : Math.max(0, row.quota - row.used_count),
  starts_at: row.starts_at || null,
  expires_at: row.expires_at || null,
  active: row.active === 1 || row.active === true,
  created_at: row.created_at,
} : null);

// Buat voucher (aksi admin; tidak diekspos di handler user di bawah).
// kind 'percent' value 1-100, kind 'fixed' value nominal IDR > 0.
// plan null = semua paket; quota null = tanpa batas; expires_at null =
// tanpa kedaluwarsa.
export async function createVoucher(env, input = {}, now) {
  await ensureBillingVoucherSchema(env);
  const nowMs = toMs(now);
  const code = normalizeVoucherCode(input.code);
  if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code)) {
    throw fail(400, 'invalid_voucher_code',
      'Kode voucher harus 3-32 karakter huruf/angka/-/_ dan diawali huruf atau angka');
  }
  const kind = String(input.kind || '').trim().toLowerCase();
  if (!['percent', 'fixed'].includes(kind)) {
    throw fail(400, 'invalid_voucher_kind', "kind voucher harus 'percent' atau 'fixed'");
  }
  const value = Number(input.value);
  if (kind === 'percent' && (!Number.isInteger(value) || value < 1 || value > 100)) {
    throw fail(400, 'invalid_voucher_value', 'Voucher percent harus bilangan bulat 1-100');
  }
  if (kind === 'fixed' && (!Number.isInteger(value) || value <= 0)) {
    throw fail(400, 'invalid_voucher_value', 'Voucher fixed harus nominal IDR bilangan bulat > 0');
  }
  const plan = input.plan == null || input.plan === ''
    ? null
    : String(input.plan).trim().toLowerCase();
  if (plan && !QRIS_PLAN_PRICES_IDR[plan]) {
    throw fail(400, 'invalid_plan',
      `Paket tidak dikenal: ${input.plan}. Pilihan: ${Object.keys(QRIS_PLAN_PRICES_IDR).join(', ')}`);
  }
  const quota = input.quota == null ? null : Number(input.quota);
  if (quota !== null && (!Number.isInteger(quota) || quota <= 0)) {
    throw fail(400, 'invalid_voucher_quota', 'quota harus bilangan bulat > 0 atau null (tanpa batas)');
  }
  const startsAt = input.starts_at ? Date.parse(input.starts_at) : null;
  if (input.starts_at && !Number.isFinite(startsAt)) {
    throw fail(400, 'invalid_voucher_starts_at', 'starts_at harus tanggal ISO yang valid');
  }
  const expiresAt = input.expires_at ? Date.parse(input.expires_at) : null;
  if (input.expires_at && !Number.isFinite(expiresAt)) {
    throw fail(400, 'invalid_voucher_expires_at', 'expires_at harus tanggal ISO yang valid');
  }
  if (expiresAt !== null && expiresAt <= nowMs) {
    throw fail(400, 'invalid_voucher_expires_at', 'expires_at voucher sudah lewat');
  }
  if (startsAt !== null && expiresAt !== null && startsAt >= expiresAt) {
    throw fail(400, 'invalid_voucher_window', 'starts_at harus sebelum expires_at');
  }
  const row = {
    code, kind, value, plan, quota,
    used_count: 0,
    starts_at: startsAt === null ? null : iso(startsAt),
    expires_at: expiresAt === null ? null : iso(expiresAt),
    active: input.active === false ? 0 : 1,
    created_by: input.created_by ? String(input.created_by).slice(0, 120) : null,
    created_at: iso(nowMs),
    updated_at: iso(nowMs),
  };
  try {
    await env.DB.prepare(
      `INSERT INTO billing_vouchers
         (code, kind, value, plan, quota, used_count, starts_at, expires_at,
          active, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(row.code, row.kind, row.value, row.plan, row.quota, row.used_count,
      row.starts_at, row.expires_at, row.active, row.created_by,
      row.created_at, row.updated_at).run();
  } catch (err) {
    if (/unique|constraint/i.test(String(err?.message || err))) {
      throw fail(409, 'voucher_code_exists', `Voucher ${code} sudah ada`);
    }
    throw err;
  }
  return publicVoucher(row);
}

export async function deactivateVoucher(env, code, now) {
  await ensureBillingVoucherSchema(env);
  const normalized = normalizeVoucherCode(code);
  const res = await env.DB.prepare(
    'UPDATE billing_vouchers SET active = 0, updated_at = ? WHERE code = ?'
  ).bind(iso(toMs(now)), normalized).run();
  if ((res?.meta?.changes ?? 0) !== 1) throw fail(404, 'voucher_not_found', 'Voucher tidak ditemukan');
  const row = await env.DB.prepare(
    'SELECT * FROM billing_vouchers WHERE code = ?'
  ).bind(normalized).first();
  return publicVoucher(row);
}

export async function listVouchers(env, { limit } = {}) {
  await ensureBillingVoucherSchema(env);
  const lim = Math.min(200, Math.max(1, Number(limit) || 50));
  const { results } = await env.DB.prepare(
    'SELECT * FROM billing_vouchers ORDER BY created_at DESC LIMIT ?'
  ).bind(lim).all();
  return { data: (results || []).map(publicVoucher) };
}

// Periksa voucher untuk paket/periode tertentu tanpa memesan kuota.
// Mengembalikan baris voucher + hitungan diskon, atau melempar error
// berkode jelas (tidak dikenal/nonaktif/belum mulai/kedaluwarsa/
// paket tidak cocok/kuota habis).
async function checkVoucher(env, code, plan, months, nowMs) {
  const normalized = normalizeVoucherCode(code);
  if (!normalized) throw fail(400, 'voucher_code_required', 'Kode voucher wajib diisi');
  const voucher = await env.DB.prepare(
    'SELECT * FROM billing_vouchers WHERE code = ?'
  ).bind(normalized).first();
  if (!voucher) throw fail(404, 'voucher_not_found', 'Voucher tidak dikenal');
  if (!voucher.active) throw fail(409, 'voucher_inactive', 'Voucher sudah dinonaktifkan');
  if (voucher.starts_at && Date.parse(voucher.starts_at) > nowMs) {
    throw fail(409, 'voucher_not_started', `Voucher baru berlaku mulai ${voucher.starts_at}`);
  }
  if (voucher.expires_at && Date.parse(voucher.expires_at) <= nowMs) {
    throw fail(409, 'voucher_expired', 'Voucher sudah kedaluwarsa');
  }
  if (voucher.plan && voucher.plan !== plan) {
    throw fail(409, 'voucher_plan_mismatch',
      `Voucher ini hanya untuk paket ${voucher.plan}, bukan ${plan}`);
  }
  if (voucher.quota != null && voucher.used_count >= voucher.quota) {
    throw fail(409, 'voucher_quota_exhausted', 'Kuota voucher sudah habis');
  }
  const baseAmount = qrisBaseAmountIdr(plan, months);
  const discount = computeVoucherDiscountIdr(baseAmount, voucher);
  return { voucher, baseAmount, discount, finalBase: baseAmount - discount };
}

// Pratinjau harga dengan voucher (tanpa reservasi kuota).
export async function quoteVoucher(env, { code, plan, months = 1 } = {}, now) {
  await ensureBillingVoucherSchema(env);
  const cleanPlan = String(plan || '').trim().toLowerCase();
  if (!QRIS_PLAN_PRICES_IDR[cleanPlan]) {
    throw fail(400, 'invalid_plan',
      `Paket tidak dikenal: ${plan || '(kosong)'}. Pilihan: ${Object.keys(QRIS_PLAN_PRICES_IDR).join(', ')}`);
  }
  const cleanMonths = Number(months);
  if (qrisBaseAmountIdr(cleanPlan, cleanMonths) === null) {
    throw fail(400, 'invalid_months', 'Periode harus salah satu dari 1, 3, 6, atau 12 bulan');
  }
  const { voucher, baseAmount, discount, finalBase } =
    await checkVoucher(env, code, cleanPlan, cleanMonths, toMs(now));
  return {
    voucher: publicVoucher(voucher),
    plan: cleanPlan,
    months: cleanMonths,
    base_amount_idr: baseAmount,
    discount_idr: discount,
    final_base_amount_idr: finalBase,
    note: 'Nominal bayar akhir = final_base_amount_idr + kode unik 1-499 pada invoice.',
  };
}

// ----------------------------------------------------------------- invoice

function publicBillingInvoice(row, env) {
  if (!row) return null;
  const discount = row.discount_idr || 0;
  return {
    id: row.id,
    plan: row.plan,
    months: row.months,
    original_base_amount_idr: row.base_amount_idr + discount,
    voucher_code: row.voucher_code || null,
    discount_idr: discount,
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

const INVOICE_SELECT = `
  SELECT i.*, r.voucher_code AS voucher_code, r.discount_idr AS discount_idr
    FROM qris_invoices i
    LEFT JOIN billing_voucher_redemptions r
      ON r.invoice_id = i.id AND r.status IN ('reserved', 'redeemed')`;

export async function fetchInvoiceRow(env, userId, id) {
  return env.DB.prepare(`${INVOICE_SELECT} WHERE i.id = ? AND i.user_id = ?`)
    .bind(String(id || ''), userId).first();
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

// Buat invoice paket; opsional voucher_code untuk diskon. Tanpa voucher,
// pembuatan didelegasikan ke createQrisInvoice agar perilaku lama persis sama.
// Dengan voucher, invoice ditulis ke tabel qris_invoices yang sama
// dengan base setelah diskon; kuota voucher dipesan atomik dan
// dibebaskan lagi bila invoice dibatalkan/kedaluwarsa.
export async function createBillingInvoice(env, userId, input = {}, now) {
  if (!userId) throw fail(403, 'api_key_not_bound_to_user', 'Invoice hanya bisa dibuat untuk user yang terautentikasi');
  await ensureBillingVoucherSchema(env);
  const billingUser = await requireUser(env, userId);
  if (Number(billingUser?.is_admin) === 1 && billingUser?.status !== 'disabled') {
    throw fail(409, 'owner_permanent_plan', 'Akun pemilik adalah Agency permanen tanpa pembayaran; invoice tidak diperlukan');
  }
  const nowMs = toMs(now);
  if (!input.voucher_code) {
    const { invoice, reused } = await createQrisInvoice(env, userId, input, nowMs);
    const row = await fetchInvoiceRow(env, userId, invoice.id);
    return { invoice: publicBillingInvoice(row, env), reused };
  }

  if (!qrisListenerConfigured(env)) {
    throw fail(503, 'qris_listener_not_configured',
      'Pembayaran QRIS otomatis belum aktif: secret webhook QRIS_LISTENER_WEBHOOK_SECRET ' +
      'belum dipasang di server BeresKonten, jadi konfirmasi pembayaran belum bisa berjalan. ' +
      'Invoice tidak dibuat agar tidak ada pembayaran yang menggantung tanpa konfirmasi.');
  }
  const plan = String(input.plan || '').trim().toLowerCase();
  if (!QRIS_PLAN_PRICES_IDR[plan]) {
    throw fail(400, 'invalid_plan',
      `Paket tidak dikenal: ${input.plan || '(kosong)'}. Pilihan: ${Object.keys(QRIS_PLAN_PRICES_IDR).join(', ')}`);
  }
  const months = input.months === undefined ? 1 : Number(input.months);
  if (qrisBaseAmountIdr(plan, months) === null) {
    throw fail(400, 'invalid_months', 'Periode harus salah satu dari 1, 3, 6, atau 12 bulan');
  }
  const ttl = input.expires_in_minutes === undefined
    ? QRIS_INVOICE_DEFAULT_TTL_MINUTES
    : Number(input.expires_in_minutes);
  if (!Number.isInteger(ttl) || ttl < 5 || ttl > 1440) {
    throw fail(400, 'invalid_expiry', 'expires_in_minutes harus bilangan bulat 5 sampai 1440');
  }

  await syncBillingVoucherState(env, nowMs);
  const { voucher, discount, finalBase } =
    await checkVoucher(env, input.voucher_code, plan, months, nowMs);

  // Invoice pending sama (user+paket+periode): pakai ulang hanya bila
  // vouchernya sama; nominal invoice lama tidak diubah diam-diam.
  const existing = await env.DB.prepare(
    `${INVOICE_SELECT}
      WHERE i.user_id = ? AND i.plan = ? AND i.months = ?
        AND i.status = 'pending' AND i.expires_at > ?
      ORDER BY i.created_at DESC LIMIT 1`
  ).bind(userId, plan, months, iso(nowMs)).first();
  if (existing) {
    if (existing.voucher_code === voucher.code) {
      return { invoice: publicBillingInvoice(existing, env), reused: true };
    }
    throw fail(409, 'pending_invoice_exists',
      'Masih ada invoice pending untuk paket dan periode yang sama dengan nominal berbeda. ' +
      'Bayar atau batalkan invoice itu dulu sebelum memakai voucher ini');
  }

  // Satu user satu kali pakai voucher yang sama (reservasi aktif atau
  // sudah terbayar); reservasi yang terlepas boleh dicoba lagi.
  const priorUse = await env.DB.prepare(
    `SELECT id FROM billing_voucher_redemptions
      WHERE user_id = ? AND voucher_code = ? AND status IN ('reserved', 'redeemed') LIMIT 1`
  ).bind(userId, voucher.code).first();
  if (priorUse) {
    throw fail(409, 'voucher_already_used', 'Voucher ini sudah pernah dipakai akun ini');
  }

  const pending = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM qris_invoices WHERE user_id = ? AND status = 'pending'`
  ).bind(userId).first();
  if ((pending?.n || 0) >= QRIS_MAX_PENDING_PER_USER) {
    throw fail(409, 'too_many_pending_invoices',
      `Masih ada ${pending.n} invoice pending. Bayar, batalkan, atau tunggu kedaluwarsa dulu sebelum membuat invoice baru`);
  }

  // Pesan kuota secara atomik: update bersyarat kuota, bukan baca-lalu-tulis.
  const reserve = await env.DB.prepare(
    `UPDATE billing_vouchers SET used_count = used_count + 1, updated_at = ?
      WHERE code = ? AND active = 1 AND (quota IS NULL OR used_count < quota)`
  ).bind(iso(nowMs), voucher.code).run();
  if ((reserve?.meta?.changes ?? 0) !== 1) {
    throw fail(409, 'voucher_quota_exhausted', 'Kuota voucher sudah habis');
  }
  const releaseQuota = () => env.DB.prepare(
    `UPDATE billing_vouchers SET used_count = MAX(0, used_count - 1), updated_at = ?
      WHERE code = ?`
  ).bind(iso(nowMs), voucher.code).run().catch(() => {});

  try {
    for (let attempt = 0; attempt < 12; attempt++) {
      const { results } = await env.DB.prepare(
        `SELECT unique_code FROM qris_invoices WHERE status = 'pending'`
      ).all();
      const usedCodes = new Set((results || []).map((r) => r.unique_code));
      const { results: recent } = await env.DB.prepare(
        `SELECT amount_idr FROM qris_invoices WHERE status != 'pending' AND updated_at >= ?`
      ).bind(iso(nowMs - 24 * 3600000)).all().catch(() => ({ results: [] }));
      for (const r of recent || []) { const c = Number(r.amount_idr) - finalBase; if (c >= 1 && c <= 499) usedCodes.add(c); }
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
        base_amount_idr: finalBase,
        unique_code: code,
        amount_idr: finalBase + code,
        currency: 'IDR',
        status: 'pending',
        expires_at: iso(nowMs + ttl * 60 * 1000),
        created_at: iso(nowMs),
        updated_at: iso(nowMs),
      };
      // Invoice + redemption satu batch atomik. Invoice bersyarat cap
      // pending + tidak ada pending sama; redemption bersyarat invoice
      // ada + belum ada reservasi aktif user ini untuk voucher yang sama.
      const insertInvoice = env.DB.prepare(
        `INSERT INTO qris_invoices
           (id, user_id, plan, months, base_amount_idr, unique_code, amount_idr,
            currency, status, expires_at, created_at, updated_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
          WHERE (SELECT COUNT(*) FROM qris_invoices
                  WHERE user_id = ? AND status = 'pending') < ?
            AND NOT EXISTS (SELECT 1 FROM qris_invoices
                  WHERE user_id = ? AND plan = ? AND months = ?
                    AND status = 'pending' AND expires_at > ?)
            AND NOT EXISTS (SELECT 1 FROM billing_voucher_redemptions
                  WHERE user_id = ? AND voucher_code = ?
                    AND status IN ('reserved', 'redeemed'))`
      ).bind(row.id, row.user_id, row.plan, row.months, row.base_amount_idr,
        row.unique_code, row.amount_idr, row.currency, row.status,
        row.expires_at, row.created_at, row.updated_at,
        userId, QRIS_MAX_PENDING_PER_USER, userId, plan, months, iso(nowMs), userId, voucher.code);
      const insertRedemption = env.DB.prepare(
        `INSERT INTO billing_voucher_redemptions
           (id, voucher_code, user_id, invoice_id, discount_idr, status, created_at, updated_at)
         SELECT ?, ?, ?, ?, ?, 'reserved', ?, ?
          WHERE EXISTS (SELECT 1 FROM qris_invoices WHERE id = ?)
            AND NOT EXISTS (SELECT 1 FROM billing_voucher_redemptions
                  WHERE user_id = ? AND voucher_code = ?
                    AND status IN ('reserved', 'redeemed'))`
      ).bind(crypto.randomUUID(), voucher.code, userId, row.id, discount,
        iso(nowMs), iso(nowMs), row.id, userId, voucher.code);
      let batchResults;
      try {
        batchResults = typeof env.DB.batch === 'function'
          ? await env.DB.batch([insertInvoice, insertRedemption])
          : [await insertInvoice.run(), await insertRedemption.run()];
      } catch (err) {
        // Tabrakan kode unik/nominal pending (race): pilih kode lain.
        if (/unique|constraint/i.test(String(err?.message || err))) continue;
        throw err;
      }
      const invoiceInserted = (batchResults?.[0]?.meta?.changes ?? 0) === 1;
      const redemptionInserted = (batchResults?.[1]?.meta?.changes ?? 0) === 1;
      if (!invoiceInserted || !redemptionInserted) {
        if (invoiceInserted) {
          await env.DB.prepare("DELETE FROM qris_invoices WHERE id = ? AND status = 'pending'")
            .bind(row.id).run().catch(() => {});
        }
        const winner = await env.DB.prepare(
          `${INVOICE_SELECT}
            WHERE i.user_id = ? AND i.plan = ? AND i.months = ?
              AND i.status = 'pending' AND i.expires_at > ?
            ORDER BY i.created_at DESC LIMIT 1`
        ).bind(userId, plan, months, iso(nowMs)).first().catch(() => null);
        if (winner?.voucher_code === voucher.code) {
          await releaseQuota();
          return { invoice: publicBillingInvoice(winner, env), reused: true };
        }
        throw fail(409, winner ? 'pending_invoice_exists' : 'voucher_already_used',
          winner
            ? 'Masih ada invoice pending untuk paket dan periode yang sama. Bayar atau batalkan dulu.'
            : 'Voucher ini sudah pernah dipakai akun ini');
      }
      const stored = await fetchInvoiceRow(env, userId, row.id);
      return { invoice: publicBillingInvoice(stored, env), reused: false };
    }
    throw fail(409, 'unique_code_exhausted', 'Kode unik tidak berhasil dialokasikan, coba lagi sebentar lagi');
  } catch (err) {
    await releaseQuota();
    throw err;
  }
}

export async function listBillingInvoices(env, userId, { status, limit } = {}, now) {
  await syncBillingVoucherState(env, now);
  const lim = Math.min(100, Math.max(1, Number(limit) || 20));
  const wanted = BILLING_INVOICE_STATUSES.includes(String(status || '').toLowerCase())
    ? String(status).toLowerCase()
    : null;
  const { results } = wanted
    ? await env.DB.prepare(
        `${INVOICE_SELECT} WHERE i.user_id = ? AND i.status = ?
          ORDER BY i.created_at DESC LIMIT ?`
      ).bind(userId, wanted, lim).all()
    : await env.DB.prepare(
        `${INVOICE_SELECT} WHERE i.user_id = ? ORDER BY i.created_at DESC LIMIT ?`
      ).bind(userId, lim).all();
  return { data: (results || []).map((row) => publicBillingInvoice(row, env)) };
}

export async function getBillingInvoice(env, userId, id, now) {
  await syncBillingVoucherState(env, now);
  const row = await fetchInvoiceRow(env, userId, id);
  return row ? publicBillingInvoice(row, env) : null;
}

// Batalkan invoice pending milik sendiri. Idempoten untuk yang sudah
// cancelled; invoice paid/expired ditolak 409; milik user lain 404.
export async function cancelBillingInvoice(env, userId, id, now) {
  await syncBillingVoucherState(env, now);
  const nowMs = toMs(now);
  const row = await fetchInvoiceRow(env, userId, id);
  if (!row) throw fail(404, 'not_found', 'Invoice tidak ditemukan');
  if (row.status === 'cancelled') {
    return { invoice: publicBillingInvoice(row, env), cancelled: false, reused: true };
  }
  if (row.status !== 'pending') {
    throw fail(409, 'invoice_not_cancellable',
      `Invoice berstatus ${row.status} tidak bisa dibatalkan`);
  }
  const claim = await env.DB.prepare(
    `UPDATE qris_invoices SET status = 'cancelled', updated_at = ?
      WHERE id = ? AND user_id = ? AND status = 'pending' AND expires_at > ?`
  ).bind(iso(nowMs), row.id, userId, iso(nowMs)).run();
  if ((claim?.meta?.changes ?? 0) !== 1) {
    const fresh = await fetchInvoiceRow(env, userId, id);
    if (fresh?.status === 'cancelled') {
      return { invoice: publicBillingInvoice(fresh, env), cancelled: false, reused: true };
    }
    throw fail(409, 'invoice_not_cancellable',
      `Invoice berstatus ${fresh?.status || 'tidak diketahui'} tidak bisa dibatalkan`);
  }
  await releaseRedemptionsForDeadInvoices(env, nowMs);
  const stored = await fetchInvoiceRow(env, userId, id);
  // Reservasi terlepas tidak lagi ikut JOIN, jadi tampilkan voucher
  // yang tadi dipakai dari baris sebelum pembatalan.
  return {
    invoice: {
      ...publicBillingInvoice(stored, env),
      voucher_code: row.voucher_code || null,
      discount_idr: row.discount_idr || 0,
      original_base_amount_idr: stored.base_amount_idr + (row.discount_idr || 0),
    },
    cancelled: true,
    reused: false,
  };
}

// Kedaluwarsakan semua invoice pending yang lewat expiry (untuk cron/
// admin) sekalian membebaskan reservasi vouchernya. Fungsi baca di
// modul ini juga melakukannya secara lazy lewat sync.
export async function expireBillingInvoices(env, now) {
  const outcome = await syncBillingVoucherState(env, now);
  return {
    expired: outcome.expired_invoices,
    released_vouchers: outcome.released_vouchers,
  };
}

// -------------------------------------------------------------- REST handler

export const isBillingVoucherPath = (path) =>
  path === '/v1/billing/invoices' || path.startsWith('/v1/billing/invoices/')
  || path === '/v1/billing/vouchers/validate';

// Handler REST untuk user terautentikasi (sesi dashboard atau API key
// terikat user; pemanggil yang mengautentikasi, sama seperti
// handleQrisBillingRequest). Semua path di bawah /v1/billing/ sehingga
// route-permissions yang ada sudah memetakannya ke billing:manage.
// Pembuatan/penonaktifan voucher SENGAJA tidak ada di sini: itu aksi
// admin lewat createVoucher/deactivateVoucher/listVouchers.
export async function handleBillingVoucherRequest(env, { userId, method, path, body = {}, query = {} } = {}, now) {
  if (!isBillingVoucherPath(path)) return null;
  try {
    if (!userId) throw fail(403, 'api_key_not_bound_to_user', 'Billing hanya untuk user terautentikasi');
    const m = String(method || 'GET').toUpperCase();

    if (path === '/v1/billing/vouchers/validate' && m === 'POST') {
      return json({ data: await quoteVoucher(env, body, now) });
    }
    if (path === '/v1/billing/invoices' && m === 'POST') {
      const { invoice, reused } = await createBillingInvoice(env, userId, body, now);
      return json({ data: invoice, reused }, reused ? 200 : 201);
    }
    if (path === '/v1/billing/invoices' && m === 'GET') {
      return json(await listBillingInvoices(env, userId, query, now));
    }
    const cancelMatch = path.match(/^\/v1\/billing\/invoices\/([^/]+)\/cancel$/);
    if (cancelMatch && m === 'POST') {
      const { invoice, cancelled } = await cancelBillingInvoice(
        env, userId, decodeURIComponent(cancelMatch[1]), now
      );
      return json({ data: invoice, cancelled });
    }
    const getMatch = path.match(/^\/v1\/billing\/invoices\/([^/]+)$/);
    if (getMatch && m === 'GET') {
      const invoice = await getBillingInvoice(env, userId, decodeURIComponent(getMatch[1]), now);
      if (!invoice) throw fail(404, 'not_found', 'Invoice tidak ditemukan');
      return json({ data: invoice });
    }
    throw fail(404, 'not_found', 'Endpoint billing tidak ditemukan');
  } catch (err) {
    return json(
      { error: { code: err.code || 'billing_voucher_failed', message: err.message } },
      err.status || 500
    );
  }
}
