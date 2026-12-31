import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHmac } from 'node:crypto';
import {
  QRIS_PLAN_PRICES_IDR, qrisBaseAmountIdr, qrisListenerConfigured,
  ensureQrisSchema, createQrisInvoice, listQrisInvoices, getQrisInvoice,
  parseAmountIdr, verifyQrisListenerSignature, processQrisPaymentEvent,
  handleQrisListenerWebhook, handleQrisBillingRequest,
} from '../apps/api/src/qris-payments.js';
import { effectivePlan } from '../packages/shared/src/backend-hardening.js';

// Shim D1 minimal di atas SQLite bawaan Node (sejalan test lain).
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
// Secret uji lokal saja, bukan secret produksi.
const WHSEC = 'whsec_' + Buffer.from('kunci-uji-qris-listener-0123456789').toString('base64');
const GENERIC_SECRET = 'kunci-uji-generik-0123456789abcdef';

async function seedUser(env, id = 'user-a', extra = {}) {
  await ensureQrisSchema(env);
  env._db.prepare(
    'INSERT INTO users (id, email, plan, plan_expires_at, trial_ends_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, `${id}@example.test`, extra.plan ?? null, extra.plan_expires_at ?? null,
    extra.trial_ends_at ?? null, iso(NOW), iso(NOW));
}

function standardHeaders(secret, eventId, rawBody, tsSec = Math.floor(NOW / 1000)) {
  const key = secret.startsWith('whsec_')
    ? Buffer.from(secret.slice(6), 'base64')
    : Buffer.from(secret);
  const sig = createHmac('sha256', key).update(`${eventId}.${tsSec}.${rawBody}`).digest('base64');
  return {
    'webhook-id': eventId,
    'webhook-timestamp': String(tsSec),
    'webhook-signature': `v1,${sig}`,
  };
}

function genericHeaders(secret, rawBody, ts = Math.floor(NOW / 1000)) {
  const sig = createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex');
  return { 'x-qris-timestamp': String(ts), 'x-qris-signature': `sha256=${sig}` };
}

const webhookRequest = (rawBody, headers) => new Request('https://example.test/webhooks/qris-listener', {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: rawBody,
});

test('harga paket dan diskon periode mengikuti halaman billing', () => {
  assert.deepEqual({ ...QRIS_PLAN_PRICES_IDR }, { starter: 9900, basic: 14900, pro: 19900, agency: 99000 });
  assert.equal(qrisBaseAmountIdr('starter', 1), 9900);
  assert.equal(qrisBaseAmountIdr('starter', 3), 27621); // -7%
  assert.equal(qrisBaseAmountIdr('pro', 12), 198204); // -17%
  assert.equal(qrisBaseAmountIdr('kreator', 1), null);
  assert.equal(qrisBaseAmountIdr('pro', 2), null);
});

test('tanpa secret: tidak terkonfigurasi, invoice ditolak jujur, webhook 503', async () => {
  const env = makeEnv();
  await seedUser(env);
  assert.equal(qrisListenerConfigured(env), false);
  assert.equal(qrisListenerConfigured({ QRIS_LISTENER_WEBHOOK_SECRET: 'pendek' }), false);
  assert.equal(qrisListenerConfigured({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC }), true);
  await assert.rejects(createQrisInvoice(env, 'user-a', { plan: 'starter' }, NOW),
    (e) => e.status === 503 && e.code === 'qris_listener_not_configured');
  const res = await handleQrisListenerWebhook(env, webhookRequest('{"event_id":"e1","amount_idr":9901}', {}), NOW);
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.equal(body.error.code, 'qris_listener_not_configured');
  assert.match(body.error.message, /belum dipasang/);
});

test('buat invoice: kode unik 1-499, nominal = harga + kode, expiry, pakai ulang pending sama', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC });
  await seedUser(env);
  await seedUser(env, 'user-b');
  const { invoice, reused } = await createQrisInvoice(env, 'user-a', { plan: 'starter' }, NOW);
  assert.equal(reused, false);
  assert.ok(invoice.unique_code >= 1 && invoice.unique_code <= 499);
  assert.equal(invoice.amount_idr, 9900 + invoice.unique_code);
  assert.equal(invoice.status, 'pending');
  assert.equal(invoice.expires_at, iso(NOW + 60 * 60 * 1000));

  const again = await createQrisInvoice(env, 'user-a', { plan: 'starter' }, NOW + 1000);
  assert.equal(again.reused, true);
  assert.equal(again.invoice.id, invoice.id);

  const other = await createQrisInvoice(env, 'user-b', { plan: 'starter' }, NOW);
  assert.notEqual(other.invoice.unique_code, invoice.unique_code);
  assert.notEqual(other.invoice.amount_idr, invoice.amount_idr);

  await assert.rejects(createQrisInvoice(env, 'user-a', { plan: 'kreator' }, NOW),
    (e) => e.code === 'invalid_plan');
  await assert.rejects(createQrisInvoice(env, 'user-a', { plan: 'pro', months: 2 }, NOW),
    (e) => e.code === 'invalid_months');
});

test('kode unik yang sudah dipakai semua invoice pending -> 409, bebas lagi setelah expiry', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC });
  await seedUser(env);
  // Isi pool 1-499 dengan invoice pending user lain (nominal berbeda-beda).
  const insert = env._db.prepare(
    `INSERT INTO qris_invoices (id, user_id, plan, months, base_amount_idr, unique_code, amount_idr, status, expires_at, created_at, updated_at)
     VALUES (?, 'user-lain', 'starter', 1, 9900, ?, ?, 'pending', ?, ?, ?)`
  );
  for (let code = 1; code <= 499; code++) {
    insert.run(`inv-${code}`, code, 9900 + code, iso(NOW + 3600_000), iso(NOW), iso(NOW));
  }
  await assert.rejects(createQrisInvoice(env, 'user-a', { plan: 'pro' }, NOW),
    (e) => e.status === 409 && e.code === 'unique_code_exhausted');
  // Lewat expiry semua: sweep membebaskan pool.
  const { invoice } = await createQrisInvoice(env, 'user-a', { plan: 'pro' }, NOW + 3600_001);
  assert.equal(invoice.status, 'pending');
  const expired = env._db.prepare("SELECT COUNT(*) AS n FROM qris_invoices WHERE status = 'expired'").get();
  assert.equal(expired.n, 499);
});

test('Standard Webhooks whsec: cocok persis mengaktifkan paket + expiry', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC });
  await seedUser(env);
  const { invoice } = await createQrisInvoice(env, 'user-a', { plan: 'pro', months: 3 }, NOW);
  const raw = JSON.stringify({ type: 'payment.received', amount_idr: invoice.amount_idr, source: 'qris-listener' });
  const res = await handleQrisListenerWebhook(
    env, webhookRequest(raw, standardHeaders(WHSEC, 'evt-std-1', raw)), NOW
  );
  assert.equal(res.status, 200);
  const outcome = await res.json();
  assert.equal(outcome.matched, true);
  assert.equal(outcome.scheme, 'standard_webhooks');
  assert.equal(outcome.plan, 'pro');
  // 31 Des + 3 bulan kalender = 31 Mar.
  assert.equal(outcome.plan_expires_at, '2027-03-31T05:00:00.000Z');
  const user = env._db.prepare('SELECT plan, plan_expires_at FROM users WHERE id = ?').get('user-a');
  assert.equal(user.plan, 'pro');
  assert.equal(user.plan_expires_at, outcome.plan_expires_at);
  const stored = await getQrisInvoice(env, 'user-a', invoice.id, NOW);
  assert.equal(stored.status, 'paid');
  assert.equal(stored.plan_expires_at, outcome.plan_expires_at);
});

test('payload asli qris-listener payment.paid data.invoice.payable cocok', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC });
  await seedUser(env);
  const { invoice } = await createQrisInvoice(env, 'user-a', { plan: 'starter' }, NOW);
  const raw = JSON.stringify({
    id: 'evt_listener_paid', type: 'payment.paid', livemode: true,
    data: { invoice: { id: 'inv_listener', payable: invoice.amount_idr, status: 'paid' } },
  });
  const res = await handleQrisListenerWebhook(
    env, webhookRequest(raw, standardHeaders(WHSEC, 'evt_listener_paid', raw)), NOW
  );
  assert.equal(res.status, 200);
  const outcome = await res.json();
  assert.equal(outcome.matched, true);
  assert.equal(outcome.amount_idr, invoice.amount_idr);
});

test('event duplikat dicatat, tidak mengaktifkan dua kali', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC });
  await seedUser(env);
  const { invoice } = await createQrisInvoice(env, 'user-a', { plan: 'starter' }, NOW);
  const raw = JSON.stringify({ amount_idr: invoice.amount_idr });
  const headers = standardHeaders(WHSEC, 'evt-dup-1', raw);
  const first = await (await handleQrisListenerWebhook(env, webhookRequest(raw, headers), NOW)).json();
  assert.equal(first.matched, true);
  const expiryAfterFirst = env._db.prepare('SELECT plan_expires_at FROM users WHERE id = ?').get('user-a').plan_expires_at;
  // Retry listener: timestamp baru, webhook-id sama.
  const retryHeaders = standardHeaders(WHSEC, 'evt-dup-1', raw, Math.floor(NOW / 1000) + 60);
  const second = await (await handleQrisListenerWebhook(env, webhookRequest(raw, retryHeaders), NOW + 60_000)).json();
  assert.equal(second.duplicate, true);
  assert.equal(second.matched, true);
  const event = env._db.prepare('SELECT * FROM qris_payment_events WHERE event_id = ?').get('evt-dup-1');
  assert.equal(event.duplicate_count, 1);
  assert.ok(event.last_duplicate_at);
  assert.equal(
    env._db.prepare('SELECT plan_expires_at FROM users WHERE id = ?').get('user-a').plan_expires_at,
    expiryAfterFirst
  );
});

test('nominal tidak cocok / invoice kedaluwarsa -> unmatched tercatat, paket tidak berubah', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC });
  await seedUser(env);
  const { invoice } = await createQrisInvoice(env, 'user-a', { plan: 'starter', expires_in_minutes: 5 }, NOW);

  const wrongRaw = JSON.stringify({ amount_idr: invoice.amount_idr + 1000 });
  const wrong = await (await handleQrisListenerWebhook(
    env, webhookRequest(wrongRaw, standardHeaders(WHSEC, 'evt-wrong', wrongRaw)), NOW
  )).json();
  assert.equal(wrong.matched, false);
  assert.equal(wrong.status, 'unmatched');
  assert.equal(wrong.reason, 'no_pending_invoice_for_amount');

  // Nominal benar tapi invoice sudah lewat expiry.
  const lateMs = NOW + 6 * 60 * 1000;
  const lateRaw = JSON.stringify({ amount_idr: invoice.amount_idr });
  const late = await (await handleQrisListenerWebhook(
    env,
    webhookRequest(lateRaw, standardHeaders(WHSEC, 'evt-late', lateRaw, Math.floor(lateMs / 1000))),
    lateMs
  )).json();
  assert.equal(late.matched, false);
  assert.equal((await getQrisInvoice(env, 'user-a', invoice.id, lateMs)).status, 'expired');
  assert.equal(env._db.prepare('SELECT plan FROM users WHERE id = ?').get('user-a').plan, null);
  const events = env._db.prepare('SELECT status, reason FROM qris_payment_events ORDER BY received_at, event_id').all();
  assert.deepEqual(events.map((e) => e.status), ['unmatched', 'unmatched']);
});

test('tanda tangan salah, timestamp basi, dan tanpa tanda tangan ditolak 401', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC });
  await seedUser(env);
  const raw = JSON.stringify({ amount_idr: 9901 });

  const badSig = standardHeaders(WHSEC, 'evt-bad', raw);
  badSig['webhook-signature'] = 'v1,' + Buffer.from('x'.repeat(32)).toString('base64');
  assert.equal((await handleQrisListenerWebhook(env, webhookRequest(raw, badSig), NOW)).status, 401);

  const stale = standardHeaders(WHSEC, 'evt-stale', raw, Math.floor(NOW / 1000) - 3600);
  const staleRes = await handleQrisListenerWebhook(env, webhookRequest(raw, stale), NOW);
  assert.equal(staleRes.status, 401);
  assert.equal((await staleRes.json()).error.code, 'timestamp_out_of_tolerance');

  assert.equal((await handleQrisListenerWebhook(env, webhookRequest(raw, {}), NOW)).status, 401);
  // Tidak ada event yang tercatat dari request tak bertanda tangan valid.
  assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM qris_payment_events').get().n, 0);
});

test('HMAC generik x-qris-* juga diterima; header Standard rusak tidak fallback', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: GENERIC_SECRET });
  await seedUser(env);
  const { invoice } = await createQrisInvoice(env, 'user-a', { plan: 'basic' }, NOW);
  const raw = JSON.stringify({ event_id: 'evt-generic-1', amount: `Rp${invoice.amount_idr.toLocaleString('id-ID')}` });
  const res = await handleQrisListenerWebhook(env, webhookRequest(raw, genericHeaders(GENERIC_SECRET, raw)), NOW);
  const outcome = await res.json();
  assert.equal(outcome.matched, true);
  assert.equal(outcome.scheme, 'hmac_generic');

  // Header Standard ada tapi signature salah + generik benar: tetap ditolak.
  const mixed = { ...genericHeaders(GENERIC_SECRET, raw), ...standardHeaders(GENERIC_SECRET, 'evt-mixed', raw) };
  mixed['webhook-signature'] = 'v1,' + Buffer.from('y'.repeat(32)).toString('base64');
  assert.equal((await handleQrisListenerWebhook(env, webhookRequest(raw, mixed), NOW)).status, 401);
});

test('verifyQrisListenerSignature: secret whsec didekode, generik pakai string apa adanya', async () => {
  const raw = '{"amount_idr":9901}';
  const std = await verifyQrisListenerSignature(
    { QRIS_LISTENER_WEBHOOK_SECRET: WHSEC }, raw, standardHeaders(WHSEC, 'evt-v', raw), NOW
  );
  assert.deepEqual(std, { ok: true, scheme: 'standard_webhooks', event_id: 'evt-v' });
  const gen = await verifyQrisListenerSignature(
    { QRIS_LISTENER_WEBHOOK_SECRET: WHSEC }, raw, genericHeaders(WHSEC, raw), NOW
  );
  assert.equal(gen.ok, true);
  assert.equal(gen.scheme, 'hmac_generic');
});

test('parseAmountIdr: format notifikasi Indonesia, tolak pecahan/tebakan', () => {
  assert.equal(parseAmountIdr(9901), 9901);
  assert.equal(parseAmountIdr('Rp10.123'), 10123);
  assert.equal(parseAmountIdr('10.123,00'), 10123);
  assert.equal(parseAmountIdr('10123'), 10123);
  assert.equal(parseAmountIdr('10.123,50'), null);
  assert.equal(parseAmountIdr(9900.5), null);
  assert.equal(parseAmountIdr('sepuluh ribu'), null);
  assert.equal(parseAmountIdr(0), null);
  assert.equal(parseAmountIdr(null), null);
});

test('perpanjang paket sama dari expiry lama; paket berbeda mulai sekarang', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC });
  await seedUser(env, 'user-a', { plan: 'starter', plan_expires_at: iso(NOW + 10 * 86400_000) });
  const { invoice } = await createQrisInvoice(env, 'user-a', { plan: 'starter' }, NOW);
  const outcome = await processQrisPaymentEvent(env, {
    eventId: 'evt-renew', body: { amount_idr: invoice.amount_idr }, rawBody: '{}', scheme: 'standard_webhooks',
  }, NOW);
  assert.equal(outcome.matched, true);
  // 10 Jan 2027 + 1 bulan = 10 Feb 2027.
  assert.equal(outcome.plan_expires_at, '2027-02-10T05:00:00.000Z');

  const upgrade = await createQrisInvoice(env, 'user-a', { plan: 'pro' }, NOW);
  const up = await processQrisPaymentEvent(env, {
    eventId: 'evt-upgrade', body: { amount_idr: upgrade.invoice.amount_idr }, rawBody: '{}', scheme: 'standard_webhooks',
  }, NOW);
  assert.equal(up.plan, 'pro');
  assert.equal(up.plan_expires_at, '2027-01-31T05:00:00.000Z');
});

test('REST billing: create/list/get terisolasi per user', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC });
  await seedUser(env);
  await seedUser(env, 'user-b');
  const created = await handleQrisBillingRequest(env, {
    userId: 'user-a', method: 'POST', path: '/v1/billing/qris-invoices', body: { plan: 'starter' },
  }, NOW);
  assert.equal(created.status, 201);
  const { data: invoice } = await created.json();

  const list = await handleQrisBillingRequest(env, {
    userId: 'user-a', method: 'GET', path: '/v1/billing/qris-invoices', query: {},
  }, NOW);
  assert.equal((await list.json()).data.length, 1);
  assert.equal((await listQrisInvoices(env, 'user-b', {}, NOW)).data.length, 0);

  const own = await handleQrisBillingRequest(env, {
    userId: 'user-a', method: 'GET', path: `/v1/billing/qris-invoices/${invoice.id}`,
  }, NOW);
  assert.equal(own.status, 200);
  const foreign = await handleQrisBillingRequest(env, {
    userId: 'user-b', method: 'GET', path: `/v1/billing/qris-invoices/${invoice.id}`,
  }, NOW);
  assert.equal(foreign.status, 404);
  assert.equal(await handleQrisBillingRequest(env, {
    userId: 'user-a', method: 'GET', path: '/v1/posts',
  }, NOW), null);
});

test('skema aman di tabel users lama tanpa kolom plan', async () => {
  const env = makeEnv({ QRIS_LISTENER_WEBHOOK_SECRET: WHSEC });
  env._db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE, name TEXT,
    picture TEXT, provider TEXT, trial_ends_at TEXT, created_at TEXT, updated_at TEXT)`);
  env._db.exec(`INSERT INTO users (id, email, created_at) VALUES ('user-lama', 'lama@example.test', '${iso(NOW)}')`);
  await ensureQrisSchema(env);
  await ensureQrisSchema(env); // idempoten
  const cols = env._db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  assert.ok(cols.includes('plan') && cols.includes('plan_expires_at'));
  const { invoice } = await createQrisInvoice(env, 'user-lama', { plan: 'starter' }, NOW);
  const outcome = await processQrisPaymentEvent(env, {
    eventId: 'evt-lama', body: { amount_idr: invoice.amount_idr }, rawBody: '{}', scheme: 'standard_webhooks',
  }, NOW);
  assert.equal(outcome.matched, true);
  assert.equal(env._db.prepare('SELECT plan FROM users WHERE id = ?').get('user-lama').plan, 'starter');
});

test('effectivePlan menghormati plan_expires_at, null berarti tanpa expiry', () => {
  const active = effectivePlan({ plan: 'pro', plan_expires_at: iso(NOW + 1000) }, NOW);
  assert.equal(active.plan, 'pro');
  const expired = effectivePlan({ plan: 'pro', plan_expires_at: iso(NOW - 1000) }, NOW);
  assert.equal(expired.plan, 'free');
  assert.equal(expired.downgraded, true);
  const legacy = effectivePlan({ plan: 'pro', plan_expires_at: null }, NOW);
  assert.equal(legacy.plan, 'pro');
  // Trial masih jalan sesudah paket berbayar kedaluwarsa: trial yang menang.
  const trial = effectivePlan(
    { plan: 'pro', plan_expires_at: iso(NOW - 1000), trial_ends_at: iso(NOW + 86400_000) }, NOW
  );
  assert.equal(trial.plan, 'pro_trial');
});
