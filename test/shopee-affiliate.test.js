import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  createAffiliateProduct, listAffiliateProducts, updateAffiliateProduct,
  deleteAffiliateProduct, affiliateProductStats, affiliateProductToPost,
  setShopeeCredentials, shopeeCredentialsStatus, shopeeProductOffers,
  shopeeGenerateShortLink, importShopeeOffer, shopeeConversionReport,
  parseShopeeProductIds, signShopeePayload,
} from '../apps/api/src/shopee-affiliate.js';
import { handleShortLink } from '../apps/api/src/links.js';

// Shim D1 minimal di atas SQLite bawaan Node.
function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return {
        _binds: [],
        bind(...args) { this._binds = args; return this; },
        async run() { const r = db.prepare(sql).run(...this._binds.map((v) => v ?? null)); return { success: true, meta: { changes: Number(r.changes) } }; },
        async first() { return db.prepare(sql).get(...this._binds.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._binds.map((v) => v ?? null)) }; },
      };
    },
  };
  return { DB, _db: db, ...extra };
}

const PRODUCT_URL = 'https://shopee.co.id/smartwatch-y68-i.123456.7890123';
const AFFILIATE_URL = 'https://s.shopee.co.id/AbC123xYz';

test('parseShopeeProductIds membaca pola URL Shopee', () => {
  assert.deepEqual(parseShopeeProductIds(PRODUCT_URL), { shop_id: '123456', item_id: '7890123' });
  assert.deepEqual(parseShopeeProductIds('https://shopee.co.id/product/111/222'),
    { shop_id: '111', item_id: '222' });
  assert.deepEqual(parseShopeeProductIds('https://s.shopee.co.id/abc'), { shop_id: null, item_id: null });
});

test('CRUD produk, estimasi komisi, link pendek, statistik klik, isolasi user', async () => {
  const env = makeEnv();
  const product = await createAffiliateProduct(env, 'user-a', {
    name: 'Smartwatch Y68', price_idr: 99000, commission_percent: 5,
    media_url: 'https://example.com/y68.jpg', product_url: PRODUCT_URL,
    affiliate_url: AFFILIATE_URL, sub_id: 'pinterest1',
  }, 'https://bereskonten.pages.dev');
  assert.equal(product.estimated_commission_idr, 4950);
  assert.equal(product.shop_id, '123456');
  assert.equal(product.affiliate_link_ready, true);
  assert.match(product.short_link.short_url, /^https:\/\/bereskonten\.pages\.dev\/l\//);

  const listed = await listAffiliateProducts(env, 'user-a', {});
  assert.equal(listed.total, 1);
  // User lain tidak melihat produk user-a di workspace utamanya.
  const otherList = await listAffiliateProducts(env, 'user-b', {});
  assert.equal(otherList.total, 0);
  await assert.rejects(
    () => updateAffiliateProduct(env, 'user-b', product.id, { name: 'Bajakan' }),
    (err) => err.status === 403);

  // Klik lewat link pendek tercatat lalu redirect ke Shopee.
  const slug = product.short_link.slug;
  const res = await handleShortLink(env, new Request(`https://bereskonten.pages.dev/l/${slug}`), slug);
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), AFFILIATE_URL);
  const stats = await affiliateProductStats(env, 'user-a', product.id, {});
  assert.equal(stats.total_clicks, 1);
  assert.equal(stats.daily.at(-1).clicks, 1);

  const updated = await updateAffiliateProduct(env, 'user-a', product.id, { price_idr: 120000 });
  assert.equal(updated.price_idr, 120000);

  const deleted = await deleteAffiliateProduct(env, 'user-a', product.id, {});
  assert.equal(deleted.ok, true);
  assert.equal(deleted.short_link_deleted, false);
});

test('validasi URL Shopee dan sub_id', async () => {
  const env = makeEnv();
  await assert.rejects(
    () => createAffiliateProduct(env, 'user-a', { name: 'X', product_url: 'https://tokopedia.com/produk' }),
    (err) => err.code === 'invalid_shopee_link');
  await assert.rejects(
    () => createAffiliateProduct(env, 'user-a', { name: 'X', product_url: PRODUCT_URL, sub_id: 'ada-strip' }),
    (err) => err.code === 'invalid_sub_id');
});

test('draft post multi-platform berisi disclosure dan link pendek; tanpa affiliate_url ditolak jujur', async () => {
  const env = makeEnv();
  const noLink = await createAffiliateProduct(env, 'user-a', {
    name: 'Smartwatch Y68', product_url: PRODUCT_URL,
  });
  assert.equal(noLink.affiliate_link_ready, false);
  await assert.rejects(
    () => affiliateProductToPost(env, 'user-a', noLink.id, {}),
    (err) => err.code === 'affiliate_link_missing');

  const product = await updateAffiliateProduct(env, 'user-a', noLink.id, {
    affiliate_url: AFFILIATE_URL, price_idr: 99000,
    media_url: 'https://example.com/y68.jpg',
  }, 'https://bereskonten.pages.dev');
  const { post } = await affiliateProductToPost(env, 'user-a', product.id, {},
    'https://bereskonten.pages.dev');
  assert.equal(post.status, 'draft');
  assert.equal(post.link_url, AFFILIATE_URL);
  assert.match(post.text, /#affiliate/);
  assert.match(post.text, /bereskonten\.pages\.dev\/l\//);
  assert.match(post.text, /Rp99\.000/);
});

test('secret OpenAPI ditolak tanpa TOKEN_ENCRYPTION_KEY, tersimpan terenkripsi bila ada', async () => {
  const plain = makeEnv();
  await assert.rejects(
    () => setShopeeCredentials(plain, 'user-a', { app_id: '1234567', secret: 'rahasia-sekali' }),
    (err) => err.status === 503 && err.code === 'token_encryption_key_missing');

  const key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  const env = makeEnv({ TOKEN_ENCRYPTION_KEY: key });
  const status = await setShopeeCredentials(env, 'user-a', { app_id: '1234567', secret: 'rahasia-sekali' });
  assert.equal(status.configured, true);
  assert.equal(status.app_id_hint, '…4567');
  assert.equal(JSON.stringify(status).includes('rahasia'), false);
  const row = env._db.prepare('SELECT secret_encrypted FROM shopee_affiliate_credentials').get();
  assert.match(row.secret_encrypted, /^enc:v1:/);
  assert.equal(row.secret_encrypted.includes('rahasia'), false);
  const again = await shopeeCredentialsStatus(env, 'user-a');
  assert.equal(again.configured, true);
});

test('client GraphQL: signature benar, productOfferV2, generateShortLink, conversionReport', async () => {
  const key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  const env = makeEnv({ TOKEN_ENCRYPTION_KEY: key });
  await setShopeeCredentials(env, 'user-a', { app_id: '1234567', secret: 'rahasia-sekali' });

  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const query = JSON.parse(init.body).query;
    let data;
    if (query.includes('productOfferV2')) {
      data = { productOfferV2: { nodes: [{
        itemId: 7890123, shopId: 123456, productName: 'Smartwatch Y68',
        imageUrl: 'https://example.com/y68.jpg', priceMin: '99000', priceMax: '129000',
        shopName: 'Toko Jam', productLink: PRODUCT_URL, offerLink: AFFILIATE_URL,
        commissionRate: '0.05', sales: 1000, ratingStar: '4.8',
      }], pageInfo: { page: 1, limit: 20, hasNextPage: false } } };
    } else if (query.includes('generateShortLink')) {
      data = { generateShortLink: { shortLink: AFFILIATE_URL } };
    } else if (query.includes('conversionReport')) {
      data = { conversionReport: { nodes: [{ estimatedTotalCommission: '4950', checkoutId: '1', purchaseTime: 1767225600 }],
        pageInfo: { scrollId: '', hasNextPage: false } } };
    }
    return { ok: true, status: 200, json: async () => ({ data }) };
  };

  const offers = await shopeeProductOffers(env, 'user-a', { keyword: 'smartwatch' }, { fetchImpl });
  assert.equal(offers.nodes[0].productName, 'Smartwatch Y68');

  // Header signature harus cocok dengan sha256(appId+ts+rawPayload+secret).
  const { init } = calls[0];
  const match = init.headers.authorization.match(/^SHA256 Credential=(\d+), Timestamp=(\d+), Signature=([0-9a-f]{64})$/);
  assert.ok(match, init.headers.authorization);
  const expected = await signShopeePayload(match[1], match[2], init.body, 'rahasia-sekali');
  assert.equal(match[3], expected);

  const link = await shopeeGenerateShortLink(env, 'user-a',
    { origin_url: PRODUCT_URL, sub_id: 'pinterest1' }, { fetchImpl });
  assert.equal(link.short_link, AFFILIATE_URL);
  assert.match(JSON.parse(calls[1].init.body).query, /subIds: \["pinterest1"\]/);

  const imported = await importShopeeOffer(env, 'user-a',
    { shop_id: 123456, item_id: 7890123, sub_id: 'pinterest1' }, { fetchImpl });
  assert.equal(imported.name, 'Smartwatch Y68');
  assert.equal(imported.commission_percent, 5);
  assert.equal(imported.estimated_commission_idr, 4950);
  assert.equal(imported.affiliate_url, AFFILIATE_URL);
  assert.ok(imported.short_link);

  const report = await shopeeConversionReport(env, 'user-a',
    { purchase_time_start: '2026-12-01', purchase_time_end: '2026-12-31' }, { fetchImpl });
  assert.equal(report.nodes[0].estimatedTotalCommission, '4950');
});

test('error OpenAPI belum dibuka diteruskan jujur dengan fallback manual', async () => {
  const key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  const env = makeEnv({ TOKEN_ENCRYPTION_KEY: key });
  await setShopeeCredentials(env, 'user-a', { app_id: '1234567', secret: 'rahasia-sekali' });
  const fetchImpl = async () => ({
    ok: true, status: 200,
    json: async () => ({ errors: [{ message: 'no permission', extensions: { code: 10035 } }] }),
  });
  await assert.rejects(
    () => shopeeProductOffers(env, 'user-a', { keyword: 'x' }, { fetchImpl }),
    (err) => err.status === 403 && err.code === 'shopee_openapi_not_enabled' && /manual/.test(err.message));
});
