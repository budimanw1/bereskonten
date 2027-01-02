// Shopee Seller Open Platform API v2 (Partner App, multi toko).
// Terpisah dari Shopee Affiliate. Partner key tidak pernah dikirim ke browser.
import { decryptToken, encryptTokenValue, tokenEncryptionKeyValid } from '../../../packages/shared/src/security.js';

const HOSTS = {
  production: 'https://partner.shopeemobile.com',
  sandbox: 'https://partner.test-stable.shopeemobile.com',
};
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });
const nowIso = () => new Date().toISOString();
const clean = (v, max = 300) => typeof v === 'string' ? v.trim().slice(0, max) : '';

export function shopeeSellerConfig(env = {}) {
  const partnerIdRaw = clean(String(env.SHOPEE_SELLER_PARTNER_ID || ''), 32);
  const partnerId = /^\d+$/.test(partnerIdRaw) ? Number(partnerIdRaw) : null;
  const partnerKey = typeof env.SHOPEE_SELLER_PARTNER_KEY === 'string' ? env.SHOPEE_SELLER_PARTNER_KEY : '';
  const environment = env.SHOPEE_SELLER_ENV === 'sandbox' ? 'sandbox' : 'production';
  return { partnerId, partnerKey, environment, host: HOSTS[environment],
    configured: Boolean(partnerId && partnerKey) };
}
export function shopeeSellerStatus(env = {}, shops = []) {
  const config = shopeeSellerConfig(env);
  return {
    configured: config.configured,
    status: !config.configured ? 'not_configured' : shops.length ? 'connected' : 'not_connected',
    status_label: !config.configured ? 'Shopee Seller belum dikonfigurasi'
      : shops.length ? `${shops.length} toko Shopee tersambung` : 'Shopee Seller belum tersambung',
    environment: config.environment,
    token_storage_ready: tokenEncryptionKeyValid(env),
    shop_count: shops.length,
    connect_path: config.configured ? '/auth/shopee-seller/start' : null,
    callback_path: '/auth/shopee-seller/callback',
    categories: [...new Set(Object.values(SHOPEE_SELLER_OPERATIONS).map((op) => op.category))],
    note: config.configured ? null
      : 'Isi SHOPEE_SELLER_PARTNER_ID dan SHOPEE_SELLER_PARTNER_KEY di Worker setelah Partner App disetujui. Kategori app menentukan izin API yang tersedia.',
  };
}
function requireConfig(env) {
  const config = shopeeSellerConfig(env);
  if (!config.configured) throw fail(503, 'shopee_seller_not_configured',
    'Shopee Seller belum dikonfigurasi. Partner ID dan Partner Key belum dipasang.');
  return config;
}

export async function shopeeSign(partnerKey, baseString) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(partnerKey),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(baseString));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function shopeeAuthUrl(env, redirectUri, timestamp = Math.floor(Date.now() / 1000)) {
  const { partnerId, partnerKey, host } = requireConfig(env);
  const path = '/api/v2/shop/auth_partner';
  const sign = await shopeeSign(partnerKey, `${partnerId}${path}${timestamp}`);
  return `${host}${path}?${new URLSearchParams({
    partner_id: String(partnerId), timestamp: String(timestamp), sign, redirect: redirectUri,
  })}`;
}

const schemaReadyDbs = new WeakSet();
export async function ensureShopeeSellerSchema(env) {
  if (schemaReadyDbs.has(env.DB)) return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shopee_seller_shops (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, workspace_id TEXT,
    shop_id TEXT NOT NULL, shop_name TEXT, region TEXT, status TEXT,
    access_token TEXT NOT NULL, refresh_token TEXT,
    expires_at TEXT, refresh_expires_at TEXT, auth_expires_at TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    UNIQUE(user_id, shop_id))`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_shopee_seller_workspace
    ON shopee_seller_shops(workspace_id)`).run();
  schemaReadyDbs.add(env.DB);
}
const publicShop = (row) => row && ({
  id: row.id, shop_id: row.shop_id, shop_name: row.shop_name, region: row.region,
  status: row.status, workspace_id: row.workspace_id, expires_at: row.expires_at,
  refresh_expires_at: row.refresh_expires_at, auth_expires_at: row.auth_expires_at,
  connected_at: row.created_at, updated_at: row.updated_at,
});
export async function listShopeeSellerShops(env, userId, workspaceIds = []) {
  await ensureShopeeSellerSchema(env);
  const { results } = await env.DB.prepare(
    'SELECT * FROM shopee_seller_shops ORDER BY created_at').all().catch(() => ({ results: [] }));
  return (results || [])
    .filter((row) => row.user_id === userId || (row.workspace_id && workspaceIds.includes(row.workspace_id)))
    .map(publicShop);
}
export async function getShopeeSellerShop(env, userId, id, workspaceIds = []) {
  await ensureShopeeSellerSchema(env);
  const row = await env.DB.prepare('SELECT * FROM shopee_seller_shops WHERE id=? OR shop_id=?')
    .bind(String(id || ''), String(id || '')).first().catch(() => null);
  if (!row) return null;
  return row.user_id === userId || (row.workspace_id && workspaceIds.includes(row.workspace_id)) ? row : null;
}

async function shopeeFetch(env, path, { method = 'GET', query = {}, body, accessToken, shopId } = {}) {
  const { partnerId, partnerKey, host } = requireConfig(env);
  const timestamp = Math.floor(Date.now() / 1000);
  const base = accessToken && shopId
    ? `${partnerId}${path}${timestamp}${accessToken}${shopId}`
    : `${partnerId}${path}${timestamp}`;
  const sign = await shopeeSign(partnerKey, base);
  const url = new URL(host + path);
  url.searchParams.set('partner_id', String(partnerId));
  url.searchParams.set('timestamp', String(timestamp));
  url.searchParams.set('sign', sign);
  if (accessToken) url.searchParams.set('access_token', accessToken);
  if (shopId) url.searchParams.set('shop_id', String(shopId));
  for (const [key, value] of Object.entries(query || {})) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) for (const item of value.slice(0, 100)) url.searchParams.append(key, String(item));
    else url.searchParams.set(key, String(value));
  }
  let response;
  try {
    response = await fetch(url, {
      method, redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw fail(502, 'shopee_seller_unreachable', 'Shopee Seller tidak terjangkau; hasil belum pasti.');
  }
  const type = response.headers.get('content-type') || '';
  if (!type.includes('json')) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!response.ok) throw fail(response.status, 'shopee_seller_failed', 'Shopee Seller menolak permintaan.');
    let binary = '';
    for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { content_type: type || 'application/octet-stream', content_base64: btoa(binary), size: bytes.length };
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result || result.error) {
    const message = clean(result?.message || result?.error, 300);
    if (response.status === 429 || /rate|too many/i.test(message)) {
      throw fail(429, 'rate_limited', 'Shopee Seller membatasi permintaan; coba lagi setelah jeda.');
    }
    if (/token|auth|permission|unauthor/i.test(message) || [401, 403].includes(response.status)) {
      throw fail(401, 'shopee_seller_needs_reauth', message || 'Izin Shopee Seller belum cukup atau token kedaluwarsa; sambungkan ulang.');
    }
    throw fail(response.status >= 400 && response.status < 600 ? response.status : 502,
      'shopee_seller_failed', message || 'Shopee Seller menolak permintaan.');
  }
  return result.response ?? result;
}

export async function exchangeShopeeSellerCode(env, code, shopId) {
  const { partnerId } = requireConfig(env);
  const data = await shopeeFetch(env, '/api/v2/auth/token/get', { method: 'POST',
    body: { code, shop_id: Number(shopId), partner_id: partnerId } });
  if (!data.access_token) throw fail(502, 'shopee_seller_failed', 'Shopee tidak mengembalikan access token toko.');
  return data;
}
export async function saveShopeeSellerShop(env, owner, shopId, data, info = {}) {
  await ensureShopeeSellerSchema(env);
  const stamp = nowIso();
  const expiresIn = Number(data.expire_in) > 0 ? Number(data.expire_in) : 14400;
  const expires = new Date(Date.now() + Math.min(expiresIn, 86400) * 1000).toISOString();
  const refreshExpires = new Date(Date.now() + 30 * 86400000).toISOString();
  const access = await encryptTokenValue(env, data.access_token);
  const refresh = data.refresh_token ? await encryptTokenValue(env, data.refresh_token) : null;
  const existing = await env.DB.prepare('SELECT * FROM shopee_seller_shops WHERE user_id=? AND shop_id=?')
    .bind(owner.user_id, String(shopId)).first().catch(() => null);
  const id = existing?.id || crypto.randomUUID();
  await env.DB.prepare(`INSERT INTO shopee_seller_shops
    (id,user_id,workspace_id,shop_id,shop_name,region,status,access_token,refresh_token,expires_at,refresh_expires_at,auth_expires_at,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(user_id,shop_id) DO UPDATE SET
      workspace_id=excluded.workspace_id, shop_name=COALESCE(excluded.shop_name,shop_name),
      region=COALESCE(excluded.region,region), status=COALESCE(excluded.status,status),
      access_token=excluded.access_token, refresh_token=excluded.refresh_token,
      expires_at=excluded.expires_at, refresh_expires_at=excluded.refresh_expires_at,
      auth_expires_at=COALESCE(excluded.auth_expires_at,auth_expires_at), updated_at=excluded.updated_at`)
    .bind(id, owner.user_id, owner.workspace_id || null, String(shopId),
      clean(info.shop_name, 200) || null, clean(info.region, 20) || null,
      clean(info.status, 50) || null, access, refresh, expires, refreshExpires,
      info.expire_time ? new Date(Number(info.expire_time) * 1000).toISOString() : null,
      existing?.created_at || stamp, stamp).run();
  return publicShop(await env.DB.prepare('SELECT * FROM shopee_seller_shops WHERE id=?').bind(id).first());
}

export async function refreshShopeeSellerToken(env, row) {
  const { partnerId } = requireConfig(env);
  if (!row.refresh_token) throw fail(401, 'shopee_seller_needs_reauth', 'Refresh token Shopee tidak ada; sambungkan ulang toko.');
  const refresh = await decryptToken(env, row.refresh_token);
  const data = await shopeeFetch(env, '/api/v2/auth/access_token/get', { method: 'POST',
    body: { partner_id: partnerId, shop_id: Number(row.shop_id), refresh_token: refresh } });
  if (!data.access_token) throw fail(401, 'shopee_seller_needs_reauth', 'Token Shopee tidak dapat diperbarui; sambungkan ulang toko.');
  const expiresIn = Number(data.expire_in) > 0 ? Number(data.expire_in) : 14400;
  const updated = await env.DB.prepare(`UPDATE shopee_seller_shops
    SET access_token=?, refresh_token=?, expires_at=?, refresh_expires_at=?, updated_at=?
    WHERE id=? AND access_token IS ?`)
    .bind(await encryptTokenValue(env, data.access_token),
      await encryptTokenValue(env, data.refresh_token || refresh),
      new Date(Date.now() + Math.min(expiresIn, 86400) * 1000).toISOString(),
      new Date(Date.now() + 30 * 86400000).toISOString(), nowIso(), row.id, row.access_token ?? null).run();
  if ((updated?.meta?.changes ?? 0) === 1) return data.access_token;
  const fresh = await env.DB.prepare('SELECT * FROM shopee_seller_shops WHERE id=?').bind(row.id).first().catch(() => null);
  if (fresh?.access_token && Date.parse(fresh.expires_at || '') > Date.now()) return decryptToken(env, fresh.access_token);
  throw fail(409, 'shopee_seller_changed', 'Koneksi toko Shopee berubah; coba lagi.');
}
async function shopToken(env, row) {
  requireConfig(env);
  if (row.expires_at && Date.parse(row.expires_at) <= Date.now() + 300000) {
    return refreshShopeeSellerToken(env, row);
  }
  return decryptToken(env, row.access_token);
}

const op = (category, method, path, label) => ({ category, method, path, label });
export const SHOPEE_SELLER_OPERATIONS = {
  'shop/info': op('shop', 'GET', '/api/v2/shop/get_shop_info', 'Info toko'),
  'shop/profile': op('shop', 'GET', '/api/v2/shop/get_profile', 'Profil toko'),
  'products/list': op('product', 'GET', '/api/v2/product/get_item_list', 'Daftar produk'),
  'products/detail': op('product', 'GET', '/api/v2/product/get_item_base_info', 'Detail produk'),
  'products/extra': op('product', 'GET', '/api/v2/product/get_item_extra_info', 'Info tambahan produk'),
  'products/models': op('product', 'GET', '/api/v2/product/get_model_list', 'Model produk'),
  'products/search': op('product', 'GET', '/api/v2/product/search_item', 'Cari produk'),
  'products/add': op('product', 'POST', '/api/v2/product/add_item', 'Tambah produk'),
  'products/update': op('product', 'POST', '/api/v2/product/update_item', 'Ubah produk'),
  'products/delete': op('product', 'POST', '/api/v2/product/delete_item', 'Hapus produk'),
  'products/unlist': op('product', 'POST', '/api/v2/product/unlist_item', 'Tampilkan atau sembunyikan produk'),
  'products/stock': op('product', 'POST', '/api/v2/product/update_stock', 'Ubah stok'),
  'products/price': op('product', 'POST', '/api/v2/product/update_price', 'Ubah harga'),
  'orders/list': op('order', 'GET', '/api/v2/order/get_order_list', 'Daftar order'),
  'orders/detail': op('order', 'GET', '/api/v2/order/get_order_detail', 'Detail order'),
  'orders/shipment-list': op('order', 'GET', '/api/v2/order/get_shipment_list', 'Daftar pengiriman'),
  'orders/cancel': op('order', 'POST', '/api/v2/order/cancel_order', 'Batalkan order'),
  'orders/note': op('order', 'POST', '/api/v2/order/set_note', 'Catatan order'),
  'logistics/channels': op('logistics', 'GET', '/api/v2/logistics/get_channel_list', 'Kanal logistik'),
  'logistics/addresses': op('logistics', 'GET', '/api/v2/logistics/get_address_list', 'Alamat logistik'),
  'logistics/shipping-parameter': op('logistics', 'GET', '/api/v2/logistics/get_shipping_parameter', 'Parameter pengiriman'),
  'logistics/ship': op('logistics', 'POST', '/api/v2/logistics/ship_order', 'Atur pengiriman'),
  'logistics/tracking-number': op('logistics', 'GET', '/api/v2/logistics/get_tracking_number', 'Nomor resi'),
  'logistics/tracking-info': op('logistics', 'GET', '/api/v2/logistics/get_tracking_info', 'Info pelacakan'),
  'logistics/document-parameter': op('logistics', 'POST', '/api/v2/logistics/get_shipping_document_parameter', 'Parameter dokumen pengiriman'),
  'logistics/document-create': op('logistics', 'POST', '/api/v2/logistics/create_shipping_document', 'Buat dokumen pengiriman'),
  'logistics/document-result': op('logistics', 'POST', '/api/v2/logistics/get_shipping_document_result', 'Hasil dokumen pengiriman'),
  'logistics/document-download': op('logistics', 'POST', '/api/v2/logistics/download_shipping_document', 'Unduh dokumen pengiriman'),
  'payment/escrow-detail': op('payment', 'GET', '/api/v2/payment/get_escrow_detail', 'Detail escrow order'),
  'payment/escrow-list': op('payment', 'GET', '/api/v2/payment/get_escrow_list', 'Daftar escrow'),
  'payment/payout-detail': op('payment', 'GET', '/api/v2/payment/get_payout_detail', 'Detail payout'),
  'payment/wallet-transactions': op('payment', 'GET', '/api/v2/payment/get_wallet_transaction_list', 'Transaksi dompet'),
  'payment/methods': op('payment', 'GET', '/api/v2/payment/get_payment_method_list', 'Metode pembayaran'),
  'discounts/list': op('discount', 'GET', '/api/v2/discount/get_discount_list', 'Daftar diskon'),
  'discounts/detail': op('discount', 'GET', '/api/v2/discount/get_discount', 'Detail diskon'),
  'discounts/add': op('discount', 'POST', '/api/v2/discount/add_discount', 'Buat diskon'),
  'discounts/add-item': op('discount', 'POST', '/api/v2/discount/add_discount_item', 'Tambah item diskon'),
  'discounts/update': op('discount', 'POST', '/api/v2/discount/update_discount', 'Ubah diskon'),
  'discounts/update-item': op('discount', 'POST', '/api/v2/discount/update_discount_item', 'Ubah item diskon'),
  'discounts/delete': op('discount', 'POST', '/api/v2/discount/delete_discount', 'Hapus diskon'),
  'discounts/delete-item': op('discount', 'POST', '/api/v2/discount/delete_discount_item', 'Hapus item diskon'),
  'discounts/end': op('discount', 'POST', '/api/v2/discount/end_discount', 'Akhiri diskon'),
  'returns/list': op('returns', 'GET', '/api/v2/returns/get_return_list', 'Daftar retur'),
  'returns/detail': op('returns', 'GET', '/api/v2/returns/get_return_detail', 'Detail retur'),
  'returns/confirm': op('returns', 'POST', '/api/v2/returns/confirm', 'Konfirmasi retur'),
  'returns/dispute': op('returns', 'POST', '/api/v2/returns/dispute', 'Sanggah retur'),
  'returns/accept-offer': op('returns', 'POST', '/api/v2/returns/accept_offer', 'Terima tawaran retur'),
};

function safeInput(value, depth = 0) {
  if (depth > 6) throw fail(400, 'invalid_input', 'Input Shopee terlalu dalam.');
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
    if (typeof value === 'string' && value.length > 20000) throw fail(400, 'invalid_input', 'Input Shopee terlalu panjang.');
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length > 200) throw fail(400, 'invalid_input', 'Input Shopee terlalu banyak.');
    return value.map((item) => safeInput(item, depth + 1));
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length > 100) throw fail(400, 'invalid_input', 'Input Shopee terlalu banyak.');
    return Object.fromEntries(entries.map(([key, item]) => {
      if (!/^[a-zA-Z0-9_]+$/.test(key)) throw fail(400, 'invalid_input', 'Nama field Shopee tidak valid.');
      return [key, safeInput(item, depth + 1)];
    }));
  }
  throw fail(400, 'invalid_input', 'Input Shopee tidak valid.');
}

export async function callShopeeSeller(env, row, operationKey, input = {}) {
  const operation = SHOPEE_SELLER_OPERATIONS[operationKey];
  if (!operation) throw fail(404, 'shopee_seller_operation_not_found', 'Operasi Shopee Seller tidak dikenal.');
  const token = await shopToken(env, row);
  const safe = safeInput(input || {});
  const data = operation.method === 'GET'
    ? await shopeeFetch(env, operation.path, { query: safe, accessToken: token, shopId: row.shop_id })
    : await shopeeFetch(env, operation.path, { method: 'POST', body: safe, accessToken: token, shopId: row.shop_id });
  if (operationKey === 'shop/info' && data && typeof data === 'object') {
    await env.DB.prepare(`UPDATE shopee_seller_shops SET shop_name=COALESCE(?,shop_name),
      region=COALESCE(?,region), status=COALESCE(?,status), updated_at=? WHERE id=?`)
      .bind(clean(data.shop_name, 200) || null, clean(data.region, 20) || null,
        clean(data.status, 50) || null, nowIso(), row.id).run().catch(() => null);
  }
  return { operation: operationKey, category: operation.category, data };
}
export async function disconnectShopeeSellerShop(env, row) {
  await ensureShopeeSellerSchema(env);
  await env.DB.prepare('DELETE FROM shopee_seller_shops WHERE id=?').bind(row.id).run();
  return { ok: true, disconnected: true, note: 'Token lokal dihapus. Cabut otorisasi app dari Seller Centre bila ingin memutus izin di Shopee.' };
}
