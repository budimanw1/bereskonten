import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  shopeeSellerStatus, shopeeSign, shopeeAuthUrl, saveShopeeSellerShop,
  listShopeeSellerShops, getShopeeSellerShop, callShopeeSeller,
  refreshShopeeSellerToken, SHOPEE_SELLER_OPERATIONS,
} from '../apps/api/src/shopee-seller.js';
import { API_OPERATIONS } from '../apps/api/src/openapi.js';

const ENC = Buffer.alloc(32, 7).toString('base64');
function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return { _b: [], bind(...a) { this._b = a; return this; },
        async run() { const i = db.prepare(sql).run(...this._b.map((v) => v ?? null)); return { meta: { changes: Number(i.changes) } }; },
        async first() { return db.prepare(sql).get(...this._b.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._b.map((v) => v ?? null)) }; } };
    },
  };
  return { DB, _db: db, TOKEN_ENCRYPTION_KEY: ENC, ...extra };
}
const configured = () => makeEnv({
  SHOPEE_SELLER_PARTNER_ID: '123456', SHOPEE_SELLER_PARTNER_KEY: 'partner-secret',
  SHOPEE_SELLER_ENV: 'sandbox',
});

test('env kosong jujur belum dikonfigurasi', async () => {
  const env = makeEnv();
  const status = shopeeSellerStatus(env, []);
  assert.equal(status.configured, false);
  assert.equal(status.status, 'not_configured');
  assert.equal(status.connect_path, null);
  await assert.rejects(() => shopeeAuthUrl(env, 'https://example.test/callback'),
    (e) => e.status === 503 && e.code === 'shopee_seller_not_configured');
});

test('signing HMAC SHA256 dan auth URL sandbox sesuai kontrak v2', async () => {
  const expected = createHmac('sha256', 'partner-secret')
    .update('123456/api/v2/shop/auth_partner1700000000').digest('hex');
  assert.equal(await shopeeSign('partner-secret',
    '123456/api/v2/shop/auth_partner1700000000'), expected);
  const url = new URL(await shopeeAuthUrl(configured(),
    'https://bereskonten.pages.dev/auth/shopee-seller/callback', 1700000000));
  assert.equal(url.origin, 'https://partner.test-stable.shopeemobile.com');
  assert.equal(url.pathname, '/api/v2/shop/auth_partner');
  assert.equal(url.searchParams.get('sign'), expected);
  assert.equal(url.searchParams.get('partner_id'), '123456');
});

test('token toko terenkripsi, isolasi user/workspace, refresh berotasi', async () => {
  const env = configured();
  const saved = await saveShopeeSellerShop(env, { user_id: 'u1', workspace_id: 'w1' }, 999,
    { access_token: 'access-1', refresh_token: 'refresh-1', expire_in: 14400 },
    { shop_name: 'Toko Uji', region: 'ID' });
  const row = await getShopeeSellerShop(env, 'u1', saved.id, []);
  assert.notEqual(row.access_token, 'access-1');
  assert.notEqual(row.refresh_token, 'refresh-1');
  assert.equal((await listShopeeSellerShops(env, 'u2', [])).length, 0);
  assert.equal((await listShopeeSellerShops(env, 'u2', ['w1'])).length, 1);
  assert.equal(await getShopeeSellerShop(env, 'u2', saved.id, []), null);

  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /\/api\/v2\/auth\/access_token\/get\?/);
    assert.deepEqual(JSON.parse(init.body),
      { partner_id: 123456, shop_id: 999, refresh_token: 'refresh-1' });
    return Response.json({ access_token: 'access-2', refresh_token: 'refresh-2', expire_in: 14400 });
  };
  try {
    assert.equal(await refreshShopeeSellerToken(env, row), 'access-2');
  } finally { globalThis.fetch = original; }
  const fresh = await getShopeeSellerShop(env, 'u1', saved.id, []);
  assert.notEqual(fresh.access_token, row.access_token);
  assert.notEqual(fresh.refresh_token, 'refresh-2');
});

test('kategori resmi memakai path v2 dan tanda tangan shop', async () => {
  const env = configured();
  const saved = await saveShopeeSellerShop(env, { user_id: 'u1', workspace_id: 'w1' }, 999,
    { access_token: 'access-1', refresh_token: 'refresh-1', expire_in: 14400 });
  const row = await getShopeeSellerShop(env, 'u1', saved.id, []);
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(String(url)), init });
    return Response.json({ error: '', message: '', response: { ok: true, shop_name: 'Toko Uji', region: 'ID' } });
  };
  try {
    for (const key of ['shop/info', 'products/list', 'products/stock', 'orders/list',
      'logistics/ship', 'payment/escrow-detail', 'discounts/list', 'returns/list']) {
      const result = await callShopeeSeller(env, row, key,
        SHOPEE_SELLER_OPERATIONS[key].method === 'GET' ? { page_size: 10 } : { item_id: 1 });
      assert.equal(result.data.ok, true);
    }
  } finally { globalThis.fetch = original; }
  assert.equal(calls.length, 8);
  for (const call of calls) {
    const ts = call.url.searchParams.get('timestamp');
    const expected = createHmac('sha256', 'partner-secret')
      .update(`123456${call.url.pathname}${ts}access-1999`).digest('hex');
    assert.equal(call.url.searchParams.get('sign'), expected);
    assert.equal(call.url.searchParams.get('shop_id'), '999');
  }
  assert.ok(calls.some((c) => c.url.pathname === '/api/v2/product/update_stock'));
  assert.ok(calls.some((c) => c.url.pathname === '/api/v2/payment/get_escrow_detail'));
});

test('OpenAPI memuat operasi Shopee Seller', () => {
  const paths = API_OPERATIONS.map((op) => `${op.method} ${op.path}`);
  assert.ok(paths.includes('get /v1/shopee-seller/status'));
  assert.ok(paths.includes('post /v1/shopee-seller/shops/{id}/products/stock'));
  assert.ok(paths.includes('get /v1/shopee-seller/shops/{id}/returns/list'));
  assert.equal(Object.keys(SHOPEE_SELLER_OPERATIONS).length, 47);
});
