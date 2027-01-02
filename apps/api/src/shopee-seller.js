// Shopee Seller Open Platform API v2 (Partner App, multi toko).
// Terpisah dari Shopee Affiliate. Partner key tidak pernah dikirim ke browser.
import { sellerAllowed, tenantConflict } from './tenant-access.js';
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
  const chatPermission = ['1','true','yes'].includes(String(env.SHOPEE_SELLER_CHAT_ENABLED || '').toLowerCase());
  return { partnerId, partnerKey, environment, host: HOSTS[environment], chatPermission,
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
    chat: shopeeSellerChatStatus(env),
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
export async function listShopeeSellerShops(env,userId,spaces=[]) {
  await ensureShopeeSellerSchema(env);
  const ids=spaces.filter(w=>['admin','owner'].includes(w.role)).map(w=>w.id);
  const {results}=await env.DB.prepare(`SELECT id,user_id,workspace_id,shop_id,shop_name,region,status,
    expires_at,refresh_expires_at,auth_expires_at,created_at,updated_at FROM shopee_seller_shops
    WHERE (workspace_id IS NULL AND user_id=?) OR workspace_id IN (SELECT value FROM json_each(?))
    ORDER BY created_at`).bind(userId,JSON.stringify(ids)).all();
  return results.filter(row=>sellerAllowed(userId,spaces,row,'accounts:read')).map(publicShop);
}
export async function getShopeeSellerShop(env,userId,id,spaces=[],permission='accounts:read') {
  await ensureShopeeSellerSchema(env);
  const {results}=await env.DB.prepare('SELECT * FROM shopee_seller_shops WHERE id=? OR shop_id=? LIMIT 2')
    .bind(String(id),String(id)).all();
  if (results.length!==1 || !sellerAllowed(userId,spaces,results[0],permission)) return null;
  return results[0];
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
    if (url.searchParams.has(key)) throw fail(400,'invalid_input','Parameter koneksi Shopee tidak dapat ditimpa.');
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
    if (/chat|sellerchat/i.test(path) && /permission|not.*allow|unauthor|forbidden/i.test(message)) {
      throw fail(503, 'shopee_seller_chat_permission_pending', 'Izin Chat API Shopee belum aktif untuk Partner App ini.');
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
  if (data.shop_id!=null && String(data.shop_id)!==String(shopId))
    throw fail(409,'shop_mismatch','Toko tidak sesuai dengan otorisasi.');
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
  const saved=await env.DB.prepare(`INSERT INTO shopee_seller_shops
    (id,user_id,workspace_id,shop_id,shop_name,region,status,access_token,refresh_token,expires_at,refresh_expires_at,auth_expires_at,created_at,updated_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?
    WHERE NOT EXISTS(SELECT 1 FROM shopee_seller_shops WHERE shop_id=?
      AND (user_id<>? OR workspace_id IS NOT ?))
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
      existing?.created_at || stamp, stamp,String(shopId),owner.user_id,owner.workspace_id || null).run();
  if (saved.meta?.changes!==1) throw tenantConflict();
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
    const entries = Object.entries(value).filter(([, item]) => item !== undefined);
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


// Seller Chat memakai izin terpisah. Flag hanya dinyalakan operator setelah
// Shopee menyetujui Chat API dan Webchat Push untuk Partner App ini.
export function shopeeSellerChatStatus(env = {}) {
  const config = shopeeSellerConfig(env);
  const ready = config.configured && config.chatPermission;
  return {
    configured: config.configured,
    permission_configured: config.chatPermission,
    ready,
    status: !config.configured ? 'not_configured' : ready ? 'ready' : 'permission_pending',
    status_label: !config.configured ? 'Chat Shopee belum dikonfigurasi'
      : ready ? 'Chat Shopee siap' : 'Izin Chat API Shopee belum aktif',
    webhook_path: '/webhooks/shopee-seller',
    webhook_code: 10,
    human_approval_required: true,
    message_types: ['text', 'image', 'item', 'order'],
    note: ready ? null
      : 'Aktifkan SHOPEE_SELLER_CHAT_ENABLED=1 hanya setelah Shopee menyetujui Chat API dan Webchat Push. Operasi chat menjawab 503 sampai saat itu.',
  };
}
function requireChat(env) {
  requireConfig(env);
  if (!shopeeSellerConfig(env).chatPermission) {
    throw fail(503, 'shopee_seller_chat_permission_pending',
      'Izin Chat API Shopee belum aktif. Balasan chat belum dapat dikirim dari BeresKonten.');
  }
}
export async function ensureShopeeSellerChatSchema(env) {
  await ensureShopeeSellerSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shopee_chat_conversations (
    id TEXT PRIMARY KEY, shop_row_id TEXT NOT NULL, shop_id TEXT NOT NULL,
    conversation_id TEXT NOT NULL, buyer_id TEXT, buyer_name TEXT,
    last_message TEXT, last_message_at TEXT, unread_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'open', raw_json TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    UNIQUE(shop_row_id, conversation_id))`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shopee_chat_messages (
    id TEXT PRIMARY KEY, shop_row_id TEXT NOT NULL, conversation_id TEXT NOT NULL,
    message_id TEXT, direction TEXT, message_type TEXT, content_json TEXT,
    sender_id TEXT, sent_at TEXT, source TEXT, created_at TEXT NOT NULL,
    UNIQUE(shop_row_id, message_id))`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shopee_chat_events (
    id TEXT PRIMARY KEY, event_hash TEXT UNIQUE NOT NULL, shop_id TEXT,
    code INTEGER, status TEXT, payload_json TEXT, created_at TEXT NOT NULL)`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shopee_chat_drafts (
    id TEXT PRIMARY KEY, shop_row_id TEXT NOT NULL, conversation_id TEXT,
    to_id TEXT NOT NULL, message_type TEXT NOT NULL, content_json TEXT NOT NULL,
    status TEXT DEFAULT 'pending_approval', source TEXT, created_by TEXT,
    approved_by TEXT, provider_result_json TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`).run();
}
const parseJson = (v, fallback = null) => { try { return JSON.parse(v); } catch { return fallback; } };
const epochIso = (v) => {
  const n = Number(v); if (!Number.isFinite(n) || n <= 0) return clean(v, 50) || null;
  return new Date(n < 1e12 ? n * 1000 : n).toISOString();
};
function conversationFields(raw = {}) {
  const last = raw.latest_message_content || raw.last_message_content || raw.latest_message || {};
  return {
    conversation_id: String(raw.conversation_id || raw.id || ''),
    buyer_id: raw.to_id || raw.buyer_id || raw.user_id || raw.from_id || null,
    buyer_name: clean(raw.to_name || raw.buyer_name || raw.user_name || raw.from_name, 200) || null,
    last_message: clean(typeof last === 'string' ? last : last.text || raw.last_message || raw.latest_message_text, 1000) || null,
    last_message_at: epochIso(raw.last_message_time || raw.latest_message_time || raw.updated_time || raw.timestamp),
    unread_count: Math.max(0, Number(raw.unread_count || 0) || 0),
  };
}
async function upsertShopeeConversation(env, row, raw) {
  const f = conversationFields(raw);
  if (!f.conversation_id) return null;
  await ensureShopeeSellerChatSchema(env);
  const stamp = nowIso();
  const existing = await env.DB.prepare(
    'SELECT id,status FROM shopee_chat_conversations WHERE shop_row_id=? AND conversation_id=?')
    .bind(row.id, f.conversation_id).first().catch(() => null);
  const id = existing?.id || crypto.randomUUID();
  await env.DB.prepare(`INSERT INTO shopee_chat_conversations
    (id,shop_row_id,shop_id,conversation_id,buyer_id,buyer_name,last_message,last_message_at,unread_count,status,raw_json,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,'open',?,?,?)
    ON CONFLICT(shop_row_id,conversation_id) DO UPDATE SET buyer_id=COALESCE(excluded.buyer_id,buyer_id),
      buyer_name=COALESCE(excluded.buyer_name,buyer_name), last_message=COALESCE(excluded.last_message,last_message),
      last_message_at=COALESCE(excluded.last_message_at,last_message_at), unread_count=excluded.unread_count,
      status=CASE WHEN excluded.unread_count>0 THEN 'open' ELSE status END,
      raw_json=excluded.raw_json, updated_at=excluded.updated_at`)
    .bind(id, row.id, row.shop_id, f.conversation_id,
      f.buyer_id == null ? null : String(f.buyer_id), f.buyer_name, f.last_message,
      f.last_message_at, f.unread_count, JSON.stringify(raw).slice(0, 20000), stamp, stamp).run();
  return publicShopeeConversation(await env.DB.prepare(
    'SELECT * FROM shopee_chat_conversations WHERE id=?').bind(id).first());
}
const publicShopeeConversation = (row) => row && ({
  id: row.id, shop_row_id: row.shop_row_id, shop_id: row.shop_id,
  conversation_id: row.conversation_id, buyer_id: row.buyer_id,
  buyer_name: row.buyer_name, last_message: row.last_message,
  last_message_at: row.last_message_at, unread_count: row.unread_count,
  status: row.status, created_at: row.created_at, updated_at: row.updated_at,
});
const publicShopeeMessage = (row) => row && ({
  id: row.id, conversation_id: row.conversation_id, message_id: row.message_id,
  direction: row.direction, message_type: row.message_type,
  content: parseJson(row.content_json, {}), sender_id: row.sender_id,
  sent_at: row.sent_at, source: row.source, created_at: row.created_at,
});
async function saveShopeeMessage(env, row, conversationId, raw, source) {
  await ensureShopeeSellerChatSchema(env);
  const messageId = String(raw.message_id || raw.id || crypto.randomUUID());
  const content = raw.content && typeof raw.content === 'object' ? raw.content
    : { text: clean(raw.text || raw.message, 5000) };
  await env.DB.prepare(`INSERT OR IGNORE INTO shopee_chat_messages
    (id,shop_row_id,conversation_id,message_id,direction,message_type,content_json,sender_id,sent_at,source,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(crypto.randomUUID(), row.id, String(conversationId), messageId,
      clean(raw.direction || (String(raw.from_shop_id || '') === String(row.shop_id) ? 'outbound' : 'inbound'), 20),
      clean(raw.message_type || raw.type || 'text', 30), JSON.stringify(content).slice(0, 20000),
      raw.from_id == null ? null : String(raw.from_id),
      epochIso(raw.created_time || raw.timestamp || raw.sent_at), source, nowIso()).run();
}
export async function listShopeeSellerChatConversations(env, row, input = {}, { sync = true } = {}) {
  await ensureShopeeSellerChatSchema(env);
  let provider = null;
  if (sync) {
    requireChat(env);
    const token = await shopToken(env, row);
    provider = await shopeeFetch(env, '/api/v2/sellerchat/get_conversation_list', {
      query: safeInput({ direction: input.direction || 'latest', type: input.type || 'all',
        next_cursor: input.next_cursor || input.cursor || undefined, page_size: Math.min(100, Math.max(1, Number(input.page_size || input.limit || 25) || 25)) }),
      accessToken: token, shopId: row.shop_id,
    });
    const list = provider?.conversation_list || provider?.conversations || provider?.list || [];
    for (const item of Array.isArray(list) ? list.slice(0, 100) : []) await upsertShopeeConversation(env, row, item);
  }
  const { results } = await env.DB.prepare(
    'SELECT * FROM shopee_chat_conversations WHERE shop_row_id=? ORDER BY COALESCE(last_message_at,updated_at) DESC LIMIT 100')
    .bind(row.id).all().catch(() => ({ results: [] }));
  return { chat: shopeeSellerChatStatus(env), conversations: (results || []).map(publicShopeeConversation),
    next_cursor: provider?.next_cursor || provider?.cursor || null, synced: Boolean(sync) };
}
export async function listShopeeSellerChatMessages(env, row, conversationId, input = {}, { sync = true } = {}) {
  await ensureShopeeSellerChatSchema(env);
  let provider = null;
  if (sync) {
    requireChat(env);
    const token = await shopToken(env, row);
    provider = await shopeeFetch(env, '/api/v2/sellerchat/get_message', {
      query: safeInput({ conversation_id: String(conversationId),
        offset: Math.max(0, Number(input.offset || 0) || 0),
        page_size: Math.min(100, Math.max(1, Number(input.page_size || input.limit || 25) || 25)) }),
      accessToken: token, shopId: row.shop_id,
    });
    const list = provider?.message_list || provider?.messages || provider?.list || [];
    for (const item of Array.isArray(list) ? list.slice(0, 100) : []) {
      await saveShopeeMessage(env, row, conversationId, item, 'api_sync');
    }
  }
  const { results } = await env.DB.prepare(
    'SELECT * FROM shopee_chat_messages WHERE shop_row_id=? AND conversation_id=? ORDER BY COALESCE(sent_at,created_at) DESC LIMIT 100')
    .bind(row.id, String(conversationId)).all().catch(() => ({ results: [] }));
  return { chat: shopeeSellerChatStatus(env), conversation_id: String(conversationId),
    messages: (results || []).map(publicShopeeMessage), synced: Boolean(sync) };
}
export function normalizeShopeeChatMessage(input = {}) {
  const type = clean(input.message_type || input.type || 'text', 20).toLowerCase();
  const toId = String(input.to_id || input.buyer_id || '').trim();
  if (!/^\d+$/.test(toId)) throw fail(400, 'invalid_input', 'to_id pembeli Shopee wajib berupa angka.');
  const content = input.content && typeof input.content === 'object' ? input.content : input;
  if (type === 'text') {
    const text = clean(content.text || input.text, 5000);
    if (!text) throw fail(400, 'invalid_input', 'Teks balasan Shopee wajib diisi.');
    return { to_id: Number(toId), message_type: 'text', content: { text } };
  }
  if (type === 'image') {
    const imageUrl = clean(content.image_url || input.image_url, 2000);
    let parsed; try { parsed = new URL(imageUrl); } catch {}
    if (!parsed || parsed.protocol !== 'https:') throw fail(400, 'invalid_input', 'image_url Shopee wajib HTTPS.');
    return { to_id: Number(toId), message_type: 'image', content: { image_url: imageUrl } };
  }
  if (type === 'item' || type === 'product') {
    const itemId = String(content.item_id || input.item_id || '').trim();
    if (!/^\d+$/.test(itemId)) throw fail(400, 'invalid_input', 'item_id kartu produk wajib berupa angka.');
    return { to_id: Number(toId), message_type: 'item', content: { item_id: Number(itemId) } };
  }
  if (type === 'order') {
    const orderSn = clean(content.order_sn || input.order_sn, 100);
    if (!orderSn) throw fail(400, 'invalid_input', 'order_sn kartu order wajib diisi.');
    return { to_id: Number(toId), message_type: 'order', content: { order_sn: orderSn } };
  }
  throw fail(400, 'invalid_input', 'Jenis pesan Shopee hanya text, image, item, atau order.');
}
export async function sendShopeeSellerChatMessage(env, row, input = {}, actor = {}) {
  requireChat(env);
  if (input.human_approved !== true && actor.human_approved !== true) {
    throw fail(403, 'human_approval_required',
      'Balasan Shopee wajib disetujui manusia. Buat draf lalu setujui, atau kirim human_approved=true dari tindakan manual.');
  }
  const payload = normalizeShopeeChatMessage(input);
  const token = await shopToken(env, row);
  const data = await shopeeFetch(env, '/api/v2/sellerchat/send_message', {
    method: 'POST', body: payload, accessToken: token, shopId: row.shop_id,
  });
  const conversationId = String(input.conversation_id || data?.conversation_id || '');
  if (conversationId) await saveShopeeMessage(env, row, conversationId, {
    message_id: data?.message_id, direction: 'outbound', message_type: payload.message_type,
    content: payload.content, from_id: row.shop_id, timestamp: Date.now(),
  }, 'bereskonten');
  return { ok: true, sent: true, human_approved: true, message: payload, provider: data };
}
const publicShopeeDraft = (row) => row && ({
  id: row.id, shop_row_id: row.shop_row_id, conversation_id: row.conversation_id,
  to_id: row.to_id, message_type: row.message_type, content: parseJson(row.content_json, {}),
  status: row.status, source: row.source, created_by: row.created_by,
  approved_by: row.approved_by, provider_result: parseJson(row.provider_result_json),
  created_at: row.created_at, updated_at: row.updated_at,
});
export async function createShopeeSellerChatDraft(env, row, input = {}, actor = {}) {
  await ensureShopeeSellerChatSchema(env);
  const payload = normalizeShopeeChatMessage(input);
  const id = crypto.randomUUID(); const stamp = nowIso();
  await env.DB.prepare(`INSERT INTO shopee_chat_drafts
    (id,shop_row_id,conversation_id,to_id,message_type,content_json,status,source,created_by,created_at,updated_at)
    VALUES (?,?,?,?,?,?,'pending_approval',?,?,?,?)`)
    .bind(id, row.id, clean(input.conversation_id, 200) || null, String(payload.to_id),
      payload.message_type, JSON.stringify(payload.content),
      clean(input.source || 'manual', 50), clean(actor.user_id, 200) || null, stamp, stamp).run();
  return { chat: shopeeSellerChatStatus(env), draft: publicShopeeDraft(
    await env.DB.prepare('SELECT * FROM shopee_chat_drafts WHERE id=?').bind(id).first()) };
}
export async function listShopeeSellerChatDrafts(env, row) {
  await ensureShopeeSellerChatSchema(env);
  const { results } = await env.DB.prepare(
    'SELECT * FROM shopee_chat_drafts WHERE shop_row_id=? ORDER BY created_at DESC LIMIT 100')
    .bind(row.id).all().catch(() => ({ results: [] }));
  return { chat: shopeeSellerChatStatus(env), drafts: (results || []).map(publicShopeeDraft) };
}
export async function decideShopeeSellerChatDraft(env, row, draftId, decision, actor = {}) {
  await ensureShopeeSellerChatSchema(env);
  const draft = await env.DB.prepare('SELECT * FROM shopee_chat_drafts WHERE id=? AND shop_row_id=?')
    .bind(String(draftId), row.id).first().catch(() => null);
  if (!draft) throw fail(404, 'not_found', 'Draf balasan Shopee tidak ditemukan.');
  if (draft.status !== 'pending_approval') throw fail(409, 'draft_already_decided', 'Draf balasan Shopee sudah diputuskan.');
  if (decision === 'reject') {
    await env.DB.prepare("UPDATE shopee_chat_drafts SET status='rejected',approved_by=?,updated_at=? WHERE id=? AND status='pending_approval'")
      .bind(clean(actor.user_id, 200) || null, nowIso(), draft.id).run();
    return { ok: true, draft: publicShopeeDraft(await env.DB.prepare(
      'SELECT * FROM shopee_chat_drafts WHERE id=?').bind(draft.id).first()) };
  }
  if (decision !== 'approve') throw fail(400, 'invalid_input', 'Keputusan draf hanya approve atau reject.');
  requireChat(env);
  const claim = await env.DB.prepare(
    "UPDATE shopee_chat_drafts SET status='sending',approved_by=?,updated_at=? WHERE id=? AND status='pending_approval'")
    .bind(clean(actor.user_id, 200) || null, nowIso(), draft.id).run();
  if ((claim?.meta?.changes ?? 0) !== 1) throw fail(409, 'draft_already_decided', 'Draf balasan Shopee sudah diputuskan.');
  try {
    const result = await sendShopeeSellerChatMessage(env, row, {
      conversation_id: draft.conversation_id, to_id: draft.to_id,
      message_type: draft.message_type, content: parseJson(draft.content_json, {}),
    }, { human_approved: true, user_id: actor.user_id });
    await env.DB.prepare("UPDATE shopee_chat_drafts SET status='sent',provider_result_json=?,updated_at=? WHERE id=?")
      .bind(JSON.stringify(result.provider || {}).slice(0, 20000), nowIso(), draft.id).run();
  } catch (err) {
    await env.DB.prepare("UPDATE shopee_chat_drafts SET status='unknown',provider_result_json=?,updated_at=? WHERE id=?")
      .bind(JSON.stringify({ error: err.code || 'send_failed' }), nowIso(), draft.id).run();
    throw err;
  }
  return { ok: true, draft: publicShopeeDraft(await env.DB.prepare(
    'SELECT * FROM shopee_chat_drafts WHERE id=?').bind(draft.id).first()) };
}
export async function verifyShopeeSellerWebhook(env, callbackUrl, rawBody, authorization) {
  const { partnerKey } = requireConfig(env);
  if (!authorization || typeof rawBody !== 'string') return false;
  const expected = await shopeeSign(partnerKey, `${callbackUrl}|${rawBody}`);
  const given = String(authorization).trim().toLowerCase();
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
export async function processShopeeSellerWebhook(env, payload = {}, rawBody = '') {
  await ensureShopeeSellerChatSchema(env);
  const code = Number(payload.code);
  const data = payload.data && typeof payload.data === 'object' ? payload.data : {};
  const shopId = String(payload.shop_id ?? data.shop_id ?? '');
  if (code===10 && (!/^[1-9][0-9]*$/.test(shopId) || !Number.isSafeInteger(Number(shopId)) ||
      (data.shop_id!=null && String(data.shop_id)!==shopId))) throw tenantConflict();
  const rows=code===10 ? (await env.DB.prepare('SELECT id,shop_id FROM shopee_seller_shops WHERE shop_id=? LIMIT 2')
    .bind(shopId).all()).results : [];
  if (rows.length>1) throw tenantConflict();
  const hashBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawBody || JSON.stringify(payload)));
  const hash = [...new Uint8Array(hashBytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const inserted = await env.DB.prepare(`INSERT OR IGNORE INTO shopee_chat_events
    (id,event_hash,shop_id,code,status,payload_json,created_at) VALUES (?,?,?,?,?,?,?)`)
    .bind(crypto.randomUUID(), hash, payload.shop_id == null ? null : String(payload.shop_id),
      Number.isFinite(code) ? code : null, code === 10 ? 'received' : 'ignored',
      JSON.stringify(payload).slice(0, 50000), nowIso()).run();
  if ((inserted?.meta?.changes ?? 0) !== 1) return { ok: true, duplicate: true, code };
  if (code !== 10) return { ok: true, ignored: true, code };
  const [row]=rows;
  if (!row) return { ok: true, code, stored: true, matched_shop: false };
  const conversation = await upsertShopeeConversation(env, row, {
    ...data, unread_count: data.unread_count ?? 1,
    latest_message_content: data.content || data.message_content,
    latest_message_time: data.created_time || data.timestamp || payload.timestamp,
  });
  if (conversation?.conversation_id && (data.message_id || data.content || data.message_content)) {
    await saveShopeeMessage(env, row, conversation.conversation_id, {
      ...data, content: data.content || data.message_content,
      direction: 'inbound', timestamp: data.created_time || data.timestamp || payload.timestamp,
    }, 'webchat_push');
  }
  return { ok: true, code, stored: true, matched_shop: true,
    conversation_id: conversation?.conversation_id || null, automation: 'draft_requires_human_approval' };
}
