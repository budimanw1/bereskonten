import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  ensureBillingVoucherSchema, syncBillingVoucherState, onQrisInvoicePaid,
  createVoucher, deactivateVoucher, listVouchers, quoteVoucher,
  computeVoucherDiscountIdr,
  createBillingInvoice, listBillingInvoices, getBillingInvoice,
  cancelBillingInvoice, expireBillingInvoices,
  isBillingVoucherPath, handleBillingVoucherRequest,
} from '../apps/api/src/billing-vouchers.js';
import { ensureQrisSchema, processQrisPaymentEvent } from '../apps/api/src/qris-payments.js';

// Shim D1 minimal di atas SQLite bawaan Node (sejalan test qris).
function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return {
        _binds: [],
        bind(...args) { this._binds = args; return this; },
        async run() {
          const info = db.prepare(sql).run(...this._binds.map((v) => v ?? null));
          return { success: true, meta: { changes: Number(info.changes) } };
        },
        async first() { return db.prepare(sql).get(...this._binds.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._binds.map((v) => v ?? null)) }; },
      };
    },
  };
  return { DB, _db: db, ...extra };
}

const NOW = Date.parse('2026-12-31T05:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();
const WHSEC = 'whsec_' + Buffer.from('kunci-uji-qris-listener-0123456789').toString('base64');
const makeBillingEnv = (extra = {}) => makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC, ...extra });

async function seedUser(env, id) {
  await ensureQrisSchema(env);
  env._db.prepare(
    'INSERT INTO users (id, email, created_at, updated_at) VALUES (?, ?, ?, ?)'
  ).run(id, `${id}@example.test`, iso(NOW), iso(NOW));
}

// Bayar invoice persis seperti webhook listener qris yang sah.
const payInvoice = (env, invoice, eventId, now = NOW) => processQrisPaymentEvent(env, {
  eventId, body: { amount_idr: invoice.amount_idr }, rawBody: '{}', scheme: 'standard_webhooks',
}, now);

test('voucher percent & fixed: quote, diskon invoice, webhook tetap cocok, redeemed', async () => {
  const env = makeBillingEnv();
  await seedUser(env, 'user-a');
  await seedUser(env, 'user-b');
  await createVoucher(env, { code: 'hemat10', kind: 'percent', value: 10 }, NOW);
  await createVoucher(env, { code: 'POTONG5RB', kind: 'fixed', value: 5000, plan: 'pro' }, NOW);

  const quote = await quoteVoucher(env, { code: 'HEMAT10', plan: 'starter', months: 1 }, NOW);
  assert.equal(quote.base_amount_idr, 9900);
  assert.equal(quote.discount_idr, 990);
  assert.equal(quote.final_base_amount_idr, 8910);
  // Quote tidak memesan kuota.
  assert.equal((await listVouchers(env)).data.find((v) => v.code === 'HEMAT10').used_count, 0);

  const { invoice, reused } = await createBillingInvoice(
    env, 'user-a', { plan: 'starter', voucher_code: 'hemat10' }, NOW
  );
  assert.equal(reused, false);
  assert.equal(invoice.voucher_code, 'HEMAT10');
  assert.equal(invoice.original_base_amount_idr, 9900);
  assert.equal(invoice.discount_idr, 990);
  assert.equal(invoice.base_amount_idr, 8910);
  assert.equal(invoice.amount_idr, 8910 + invoice.unique_code);
  // Minta lagi invoice sama + voucher sama: dipakai ulang, kuota tidak dobel.
  const again = await createBillingInvoice(
    env, 'user-a', { plan: 'starter', voucher_code: 'HEMAT10' }, NOW + 1000
  );
  assert.equal(again.reused, true);
  assert.equal(again.invoice.id, invoice.id);
  assert.equal((await listVouchers(env)).data.find((v) => v.code === 'HEMAT10').used_count, 1);

  const outcome = await payInvoice(env, invoice, 'evt-voucher-1');
  assert.equal(outcome.matched, true);
  assert.equal(env._db.prepare('SELECT plan FROM users WHERE id = ?').get('user-a').plan, 'starter');
  const hook = await onQrisInvoicePaid(env, invoice.id, NOW);
  assert.equal(hook.invoice_id, invoice.id);
  assert.equal(hook.redeemed_vouchers, 1);
  // Sync ulang idempoten: tidak ada finalisasi dobel.
  assert.equal((await syncBillingVoucherState(env, NOW)).redeemed_vouchers, 0);
  const redemption = env._db.prepare(
    'SELECT status FROM billing_voucher_redemptions WHERE invoice_id = ?'
  ).get(invoice.id);
  assert.equal(redemption.status, 'redeemed');
  // User yang sama tidak bisa memakai voucher yang sama lagi.
  await assert.rejects(
    createBillingInvoice(env, 'user-a', { plan: 'basic', voucher_code: 'HEMAT10' }, NOW),
    (e) => e.code === 'voucher_already_used'
  );

  const fixed = await createBillingInvoice(
    env, 'user-b', { plan: 'pro', voucher_code: 'POTONG5RB' }, NOW
  );
  assert.equal(fixed.invoice.discount_idr, 5000);
  assert.equal(fixed.invoice.base_amount_idr, 14900);
});

test('voucher: plan mismatch, kedaluwarsa, belum mulai, nonaktif, kuota, validasi buat', async () => {
  const env = makeBillingEnv();
  await seedUser(env, 'user-a');
  await seedUser(env, 'user-b');
  await createVoucher(env, { code: 'KHUSUSPRO', kind: 'percent', value: 50, plan: 'pro' }, NOW);
  await createVoucher(env, {
    code: 'BESOK', kind: 'percent', value: 10, starts_at: iso(NOW + 86400_000),
  }, NOW);
  await createVoucher(env, {
    code: 'SEBENTAR', kind: 'percent', value: 10, expires_at: iso(NOW + 3600_000),
  }, NOW);
  await createVoucher(env, { code: 'MATI', kind: 'fixed', value: 1000, active: false }, NOW);
  await createVoucher(env, { code: 'SATU', kind: 'percent', value: 10, quota: 1 }, NOW);

  await assert.rejects(quoteVoucher(env, { code: 'KHUSUSPRO', plan: 'starter' }, NOW),
    (e) => e.code === 'voucher_plan_mismatch');
  await assert.rejects(quoteVoucher(env, { code: 'BESOK', plan: 'starter' }, NOW),
    (e) => e.code === 'voucher_not_started');
  await assert.rejects(quoteVoucher(env, { code: 'SEBENTAR', plan: 'starter' }, NOW + 3600_001),
    (e) => e.code === 'voucher_expired');
  await assert.rejects(quoteVoucher(env, { code: 'MATI', plan: 'starter' }, NOW),
    (e) => e.code === 'voucher_inactive');
  await assert.rejects(quoteVoucher(env, { code: 'NGACO', plan: 'starter' }, NOW),
    (e) => e.status === 404 && e.code === 'voucher_not_found');

  // Kuota 1: user pertama memesan, user kedua ditolak walau belum terbayar.
  await createBillingInvoice(env, 'user-a', { plan: 'starter', voucher_code: 'SATU' }, NOW);
  await assert.rejects(
    createBillingInvoice(env, 'user-b', { plan: 'starter', voucher_code: 'SATU' }, NOW),
    (e) => e.code === 'voucher_quota_exhausted'
  );

  await deactivateVoucher(env, 'KHUSUSPRO', NOW);
  await assert.rejects(quoteVoucher(env, { code: 'KHUSUSPRO', plan: 'pro' }, NOW),
    (e) => e.code === 'voucher_inactive');
  await assert.rejects(deactivateVoucher(env, 'NGACO', NOW), (e) => e.code === 'voucher_not_found');

  await assert.rejects(createVoucher(env, { code: 'SATU', kind: 'percent', value: 5 }, NOW),
    (e) => e.status === 409 && e.code === 'voucher_code_exists');
  await assert.rejects(createVoucher(env, { code: 'X', kind: 'percent', value: 5 }, NOW),
    (e) => e.code === 'invalid_voucher_code');
  await assert.rejects(createVoucher(env, { code: 'LEBIH', kind: 'percent', value: 101 }, NOW),
    (e) => e.code === 'invalid_voucher_value');
  await assert.rejects(createVoucher(env, { code: 'NOL', kind: 'fixed', value: 0 }, NOW),
    (e) => e.code === 'invalid_voucher_value');
  await assert.rejects(createVoucher(env, { code: 'PAKET', kind: 'percent', value: 5, plan: 'kreator' }, NOW),
    (e) => e.code === 'invalid_plan');
  await assert.rejects(createVoucher(env, { code: 'KUOTA', kind: 'percent', value: 5, quota: 0 }, NOW),
    (e) => e.code === 'invalid_voucher_quota');
  await assert.rejects(createVoucher(env, {
    code: 'LEWAT', kind: 'percent', value: 5, expires_at: iso(NOW - 1000),
  }, NOW), (e) => e.code === 'invalid_voucher_expires_at');
});

test('computeVoucherDiscountIdr: percent floor, fixed, dan batas base minimum', () => {
  assert.equal(computeVoucherDiscountIdr(9900, { kind: 'percent', value: 10 }), 990);
  assert.equal(computeVoucherDiscountIdr(27621, { kind: 'percent', value: 7 }), 1933);
  assert.equal(computeVoucherDiscountIdr(9900, { kind: 'fixed', value: 5000 }), 5000);
  // 100% / fixed raksasa dipotong agar base akhir tetap Rp1.000.
  assert.equal(computeVoucherDiscountIdr(9900, { kind: 'percent', value: 100 }), 8900);
  assert.equal(computeVoucherDiscountIdr(9900, { kind: 'fixed', value: 999999 }), 8900);
  assert.equal(computeVoucherDiscountIdr(0, { kind: 'percent', value: 10 }), 0);
});

test('invoice list/get terisolasi, filter status, delegasi tanpa voucher', async () => {
  const env = makeBillingEnv();
  await seedUser(env, 'user-a');
  await seedUser(env, 'user-b');
  const { invoice } = await createBillingInvoice(env, 'user-a', { plan: 'basic' }, NOW);
  assert.equal(invoice.voucher_code, null);
  assert.equal(invoice.discount_idr, 0);
  assert.equal(invoice.original_base_amount_idr, 14900);

  assert.equal((await listBillingInvoices(env, 'user-a', {}, NOW)).data.length, 1);
  assert.equal((await listBillingInvoices(env, 'user-b', {}, NOW)).data.length, 0);
  assert.equal((await listBillingInvoices(env, 'user-a', { status: 'pending' }, NOW)).data.length, 1);
  assert.equal((await listBillingInvoices(env, 'user-a', { status: 'paid' }, NOW)).data.length, 0);
  assert.equal((await getBillingInvoice(env, 'user-a', invoice.id, NOW)).id, invoice.id);
  assert.equal(await getBillingInvoice(env, 'user-b', invoice.id, NOW), null);
});

test('cancel: kuota voucher kembali, tidak bisa dibayar, idempoten, paid ditolak', async () => {
  const env = makeBillingEnv();
  await seedUser(env, 'user-a');
  await seedUser(env, 'user-b');
  await createVoucher(env, { code: 'SATU', kind: 'percent', value: 10, quota: 1 }, NOW);
  const { invoice } = await createBillingInvoice(
    env, 'user-a', { plan: 'starter', voucher_code: 'SATU' }, NOW
  );

  await assert.rejects(cancelBillingInvoice(env, 'user-b', invoice.id, NOW),
    (e) => e.status === 404 && e.code === 'not_found');
  const cancelled = await cancelBillingInvoice(env, 'user-a', invoice.id, NOW);
  assert.equal(cancelled.cancelled, true);
  assert.equal(cancelled.invoice.status, 'cancelled');
  assert.equal(cancelled.invoice.voucher_code, 'SATU');
  const again = await cancelBillingInvoice(env, 'user-a', invoice.id, NOW);
  assert.equal(again.cancelled, false);
  assert.equal(again.invoice.status, 'cancelled');
  assert.equal((await listBillingInvoices(env, 'user-a', { status: 'cancelled' }, NOW)).data.length, 1);

  // Nominal invoice cancelled tidak dicocokkan webhook.
  const outcome = await payInvoice(env, invoice, 'evt-cancelled');
  assert.equal(outcome.matched, false);
  assert.equal(env._db.prepare('SELECT plan FROM users WHERE id = ?').get('user-a').plan, null);

  // Kuota bebas lagi: user lain bisa memakai voucher yang sama.
  assert.equal((await listVouchers(env)).data[0].used_count, 0);
  const other = await createBillingInvoice(
    env, 'user-b', { plan: 'starter', voucher_code: 'SATU' }, NOW
  );
  assert.equal(other.invoice.status, 'pending');
  await payInvoice(env, other.invoice, 'evt-other-paid');
  await assert.rejects(cancelBillingInvoice(env, 'user-b', other.invoice.id, NOW),
    (e) => e.status === 409 && e.code === 'invoice_not_cancellable');
});

test('expire: sweep membebaskan kuota voucher dan status terlihat di list/get', async () => {
  const env = makeBillingEnv();
  await seedUser(env, 'user-a');
  await createVoucher(env, { code: 'SATU', kind: 'fixed', value: 1000, quota: 1 }, NOW);
  const { invoice } = await createBillingInvoice(env, 'user-a', {
    plan: 'starter', voucher_code: 'SATU', expires_in_minutes: 5,
  }, NOW);
  const later = NOW + 6 * 60 * 1000;
  const swept = await expireBillingInvoices(env, later);
  assert.equal(swept.expired, 1);
  assert.equal(swept.released_vouchers, 1);
  assert.equal((await getBillingInvoice(env, 'user-a', invoice.id, later)).status, 'expired');
  assert.equal((await listVouchers(env)).data[0].used_count, 0);
  // User yang sama boleh mencoba voucher lagi setelah reservasi terlepas.
  const retry = await createBillingInvoice(
    env, 'user-a', { plan: 'starter', voucher_code: 'SATU' }, later
  );
  assert.equal(retry.invoice.status, 'pending');
  // Lazy-expire lewat list juga bekerja tanpa sweep eksplisit.
  const muchLater = later + 61 * 60 * 1000;
  const listed = await listBillingInvoices(env, 'user-a', { status: 'expired' }, muchLater);
  assert.equal(listed.data.length, 2);
});

test('invoice pending polos menghalangi voucher untuk paket sama sampai dibatalkan', async () => {
  const env = makeBillingEnv();
  await seedUser(env, 'user-a');
  await createVoucher(env, { code: 'HEMAT', kind: 'percent', value: 10 }, NOW);
  const plain = await createBillingInvoice(env, 'user-a', { plan: 'starter' }, NOW);
  await assert.rejects(
    createBillingInvoice(env, 'user-a', { plan: 'starter', voucher_code: 'HEMAT' }, NOW),
    (e) => e.status === 409 && e.code === 'pending_invoice_exists'
  );
  await cancelBillingInvoice(env, 'user-a', plain.invoice.id, NOW);
  const discounted = await createBillingInvoice(
    env, 'user-a', { plan: 'starter', voucher_code: 'HEMAT' }, NOW
  );
  assert.equal(discounted.invoice.base_amount_idr, 8910);
});

test('REST handler: voucher validate, invoice CRUD + cancel, path asing null', async () => {
  const env = makeBillingEnv();
  await seedUser(env, 'user-a');
  await seedUser(env, 'user-b');
  await createVoucher(env, { code: 'HEMAT', kind: 'percent', value: 10 }, NOW);
  const call = (userId, method, path, body = {}, query = {}) =>
    handleBillingVoucherRequest(env, { userId, method, path, body, query }, NOW);

  assert.equal(isBillingVoucherPath('/v1/billing/invoices'), true);
  assert.equal(isBillingVoucherPath('/v1/billing/invoices/abc/cancel'), true);
  assert.equal(isBillingVoucherPath('/v1/billing/vouchers/validate'), true);
  assert.equal(isBillingVoucherPath('/v1/billing/qris-invoices'), false);
  assert.equal(await call('user-a', 'GET', '/v1/posts'), null);
  assert.equal((await call(null, 'GET', '/v1/billing/invoices')).status, 403);

  const quote = await call('user-a', 'POST', '/v1/billing/vouchers/validate',
    { code: 'HEMAT', plan: 'starter' });
  assert.equal(quote.status, 200);
  assert.equal((await quote.json()).data.final_base_amount_idr, 8910);

  const created = await call('user-a', 'POST', '/v1/billing/invoices',
    { plan: 'starter', voucher_code: 'HEMAT' });
  assert.equal(created.status, 201);
  const { data: invoice } = await created.json();
  assert.equal(invoice.base_amount_idr, 8910);

  const list = await call('user-a', 'GET', '/v1/billing/invoices');
  assert.equal((await list.json()).data.length, 1);
  const foreign = await call('user-b', 'GET', `/v1/billing/invoices/${invoice.id}`);
  assert.equal(foreign.status, 404);
  const own = await call('user-a', 'GET', `/v1/billing/invoices/${invoice.id}`);
  assert.equal(own.status, 200);
  assert.equal((await own.json()).data.id, invoice.id);

  await payInvoice(env, invoice, 'evt-rest-pay');
  const paidList = await call('user-a', 'GET', '/v1/billing/invoices', {}, { status: 'paid' });
  assert.equal((await paidList.json()).data.length, 1);

  const second = await call('user-a', 'POST', '/v1/billing/invoices', { plan: 'basic' });
  const { data: secondInvoice } = await second.json();
  const cancel = await call('user-a', 'POST', `/v1/billing/invoices/${secondInvoice.id}/cancel`);
  assert.equal(cancel.status, 200);
  assert.equal((await cancel.json()).data.status, 'cancelled');
});

test('referral ditunda: rute tidak ada, tabel tidak dibuat, referral_code diabaikan', async () => {
  const env = makeBillingEnv();
  await seedUser(env, 'user-a');
  await ensureBillingVoucherSchema(env);
  const tables = env._db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table'"
  ).all().map((r) => r.name);
  for (const name of ['referral_codes', 'referral_attributions', 'referral_commissions']) {
    assert.ok(!tables.includes(name), `tabel ${name} tidak dibuat`);
  }
  for (const [method, path] of [
    ['GET', '/v1/billing/referral'],
    ['POST', '/v1/billing/referral/code'],
    ['POST', '/v1/billing/referral/attribute'],
    ['GET', '/v1/billing/referral/commissions'],
  ]) {
    assert.equal(isBillingVoucherPath(path), false, path);
    assert.equal(
      await handleBillingVoucherRequest(env, { userId: 'user-a', method, path }, NOW),
      null, path
    );
  }
  // referral_code sisa klien lama tidak menghalangi checkout dan tidak
  // mencatat apa pun.
  const { invoice } = await createBillingInvoice(
    env, 'user-a', { plan: 'starter', referral_code: 'BK-APAAPA12' }, NOW
  );
  assert.equal(invoice.status, 'pending');
  assert.equal(invoice.base_amount_idr, 9900);
  const outcome = await syncBillingVoucherState(env, NOW);
  assert.deepEqual(Object.keys(outcome).sort(),
    ['expired_invoices', 'redeemed_vouchers', 'released_vouchers']);
});

test('skema idempoten dan aman di atas tabel qris/users yang sudah ada', async () => {
  const env = makeBillingEnv();
  await seedUser(env, 'user-a');
  await ensureBillingVoucherSchema(env);
  await ensureBillingVoucherSchema(env);
  const tables = env._db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
  ).all().map((r) => r.name);
  for (const name of [
    'qris_invoices', 'billing_vouchers', 'billing_voucher_redemptions',
  ]) assert.ok(tables.includes(name), `tabel ${name} ada`);
});
