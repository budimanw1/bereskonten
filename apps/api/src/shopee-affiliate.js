// Backend Shopee Affiliate BeresKonten.
//
// Dua jalur, jujur soal batasnya:
// 1. Manual (selalu jalan): user membuat link affiliate resmi di Shopee
//    Affiliate, lalu menyimpannya di sini sebagai produk. BeresKonten tidak
//    pernah mengarang link affiliate.
// 2. OpenAPI resmi (bila akun user disetujui Shopee): client GraphQL
//    https://open-api.affiliate.shopee.co.id/graphql dengan App ID + secret
//    milik user sendiri. Secret disimpan terenkripsi (AES-256-GCM lewat
//    security.js) dan tidak pernah dikembalikan API. Tanpa
//    TOKEN_ENCRYPTION_KEY di Worker, penyimpanan secret DITOLAK (503)
//    daripada menyimpan plaintext. Akses OpenAPI Indonesia bisa belum
//    dibuka untuk individu; error Shopee diteruskan apa adanya dengan
//    petunjuk fallback link manual.
//
// Operasi OpenAPI: productOfferV2, generateShortLink, conversionReport.
// Tanda tangan: Authorization: SHA256 Credential={AppId}, Timestamp={ts},
// Signature={sha256(AppId + ts + rawPayload + Secret)} — payload adalah
// string JSON persis yang dikirim.
import { ensureMainWorkspace } from './workspaces.js';
import { ensureMemberSchema, accessibleWorkspaces } from './workspace-members.js';
import { ensureAccountSchema, legacyOwnerId, canAccessDestination } from './accounts.js';
import { createLink, updateLink, deleteLink, linkStats } from './links.js';
import { encryptToken, decryptToken, hasTokenEncryptionKey, sha256Hex } from '../../../packages/shared/src/security.js';
import { reservePostQuota, releasePostQuota } from '../../../packages/shared/src/backend-hardening.js';
import {
  AFFILIATE_DISCLOSURE, hasAffiliateDisclosure, validateShopeeAffiliateUrl,
  validateHttpsUrl, assertNoFalseClaims, ensurePinterestPostColumns,
} from './pinterest-affiliate.js';

export const SHOPEE_OPENAPI_ENDPOINT = 'https://open-api.affiliate.shopee.co.id/graphql';
const nowIso = () => new Date().toISOString();

function fail(status, code, message) {
  const err = new Error(message);
  err.status = status; err.code = code;
  return err;
}

async function addColumn(env, table, column, definition) {
  const { results } = await env.DB.prepare(`PRAGMA table_info(${table})`).all();
  if (!results.some((row) => row.name === column)) {
    await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
  }
}

export async function ensureShopeeAffiliateSchema(env) {
  await ensureMemberSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS affiliate_products (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    workspace_id TEXT NOT NULL,
    name TEXT NOT NULL,
    price_idr INTEGER,
    commission_percent REAL,
    estimated_commission_idr INTEGER,
    media_url TEXT,
    product_url TEXT NOT NULL,
    affiliate_url TEXT,
    sub_ids_json TEXT NOT NULL DEFAULT '[]',
    short_link_id TEXT,
    shop_id TEXT,
    item_id TEXT,
    shop_name TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    updated_at TEXT
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_affiliate_products_ws ON affiliate_products(workspace_id, status, created_at)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_affiliate_products_user ON affiliate_products(user_id, created_at)').run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shopee_affiliate_credentials (
    user_id TEXT PRIMARY KEY,
    app_id TEXT NOT NULL,
    secret_encrypted TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT
  )`).run();
}

async function resolveWorkspace(env, userId, workspaceId) {
  await ensureShopeeAffiliateSchema(env);
  if (!workspaceId || workspaceId === 'main') return ensureMainWorkspace(env, userId);
  const ws = await env.DB.prepare('SELECT * FROM workspaces WHERE id = ?').bind(workspaceId).first();
  if (!ws) throw fail(404, 'workspace_not_found', 'Workspace tidak ditemukan');
  if (ws.user_id === userId) return ws;
  const member = await env.DB.prepare(
    'SELECT role FROM workspace_members WHERE workspace_id = ? AND user_id = ?'
  ).bind(workspaceId, userId).first();
  if (!member) throw fail(403, 'not_workspace_member', 'Kamu bukan anggota workspace ini');
  return ws;
}

// ---------------------------------------------------------------- validasi

export function parseShopeeProductIds(productUrl) {
  let url;
  try { url = new URL(String(productUrl || '')); } catch { return { shop_id: null, item_id: null }; }
  // Pola umum: /nama-produk-i.{shopId}.{itemId} atau /product/{shopId}/{itemId}
  const dotted = url.pathname.match(/-i\.(\d+)\.(\d+)/);
  if (dotted) return { shop_id: dotted[1], item_id: dotted[2] };
  const slashed = url.pathname.match(/\/product\/(\d+)\/(\d+)/);
  if (slashed) return { shop_id: slashed[1], item_id: slashed[2] };
  return { shop_id: null, item_id: null };
}

function cleanSubIds(input) {
  const raw = Array.isArray(input.sub_ids) ? input.sub_ids
    : (input.sub_id !== undefined && input.sub_id !== null && input.sub_id !== '' ? [input.sub_id] : null);
  if (raw === null) return null;
  if (raw.length > 5) throw fail(400, 'invalid_sub_id', 'sub_ids maksimal 5');
  return raw.map((value) => {
    const sub = String(value).trim();
    // Shopee hanya menerima huruf dan angka pada sub id.
    if (!/^[A-Za-z0-9]{1,50}$/.test(sub)) {
      throw fail(400, 'invalid_sub_id', 'sub_id hanya boleh huruf dan angka, 1-50 karakter');
    }
    return sub;
  });
}

function cleanMoney(value, field) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 1e12) {
    throw fail(400, `invalid_${field}`, `${field} wajib angka rupiah >= 0`);
  }
  return Math.round(num);
}

function cleanPercent(value) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    throw fail(400, 'invalid_commission_percent', 'commission_percent wajib 0-100');
  }
  return num;
}

function estimateCommission(priceIdr, percent, given) {
  if (given !== null && given !== undefined) return given;
  if (priceIdr !== null && percent !== null) return Math.round(priceIdr * percent / 100);
  return null;
}

function cleanProductInput(input, existing = null) {
  const pick = (key) => (input[key] !== undefined ? input[key] : existing?.[key]);
  const name = String(pick('name') || '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 300) throw fail(400, 'invalid_name', 'name produk wajib 1-300 karakter');
  assertNoFalseClaims(name);
  const productUrl = validateShopeeAffiliateUrl(pick('product_url'));
  const affiliateRaw = pick('affiliate_url');
  const affiliateUrl = affiliateRaw ? validateShopeeAffiliateUrl(affiliateRaw) : null;
  const mediaRaw = pick('media_url');
  const mediaUrl = mediaRaw ? validateHttpsUrl(mediaRaw, 'media_url').toString() : null;
  const priceIdr = cleanMoney(pick('price_idr'), 'price_idr');
  const commissionPercent = cleanPercent(pick('commission_percent'));
  const estimated = estimateCommission(
    priceIdr, commissionPercent,
    cleanMoney(input.estimated_commission_idr !== undefined
      ? input.estimated_commission_idr
      : (input.price_idr !== undefined || input.commission_percent !== undefined
        ? null : existing?.estimated_commission_idr), 'estimated_commission_idr'),
  );
  const subIds = cleanSubIds(input) ?? JSON.parse(existing?.sub_ids_json || '[]');
  const status = pick('status') || 'active';
  if (!['active', 'archived'].includes(status)) {
    throw fail(400, 'invalid_status', 'status harus active atau archived');
  }
  const ids = parseShopeeProductIds(productUrl);
  return {
    name,
    price_idr: priceIdr,
    commission_percent: commissionPercent,
    estimated_commission_idr: estimated,
    media_url: mediaUrl,
    product_url: productUrl,
    affiliate_url: affiliateUrl,
    sub_ids: subIds,
    shop_id: input.shop_id ? String(input.shop_id) : (input.product_url !== undefined ? ids.shop_id : (existing?.shop_id || ids.shop_id)),
    item_id: input.item_id ? String(input.item_id) : (input.product_url !== undefined ? ids.item_id : (existing?.item_id || ids.item_id)),
    shop_name: pick('shop_name') ? String(pick('shop_name')).trim().slice(0, 200) : null,
    notes: pick('notes') ? String(pick('notes')).trim().slice(0, 2000) : null,
    status,
  };
}

async function shortLinkRow(env, shortLinkId) {
  if (!shortLinkId) return null;
  return env.DB.prepare('SELECT * FROM links WHERE id = ?').bind(shortLinkId).first().catch(() => null);
}

async function publicProduct(env, row, origin) {
  const link = await shortLinkRow(env, row.short_link_id);
  return {
    id: row.id,
    workspace_id: row.workspace_id,
    name: row.name,
    price_idr: row.price_idr ?? null,
    commission_percent: row.commission_percent ?? null,
    estimated_commission_idr: row.estimated_commission_idr ?? null,
    media_url: row.media_url || null,
    product_url: row.product_url,
    affiliate_url: row.affiliate_url || null,
    sub_id: (JSON.parse(row.sub_ids_json || '[]')[0]) || null,
    sub_ids: JSON.parse(row.sub_ids_json || '[]'),
    shop_id: row.shop_id || null,
    item_id: row.item_id || null,
    shop_name: row.shop_name || null,
    notes: row.notes || null,
    status: row.status,
    // Produk tanpa affiliate_url belum siap dipromosikan: link resmi tetap
    // dibuat di Shopee Affiliate (manual) atau lewat OpenAPI bila disetujui.
    affiliate_link_ready: Boolean(row.affiliate_url),
    short_link: link ? {
      id: link.id, slug: link.slug, clicks: Number(link.clicks || 0),
      short_url: origin ? `${origin}/l/${link.slug}` : `/l/${link.slug}`,
    } : null,
    created_at: row.created_at,
    updated_at: row.updated_at || null,
  };
}

// Samakan link pendek BeresKonten dengan affiliate_url produk, agar klik
// tercatat di BeresKonten sebelum diteruskan ke Shopee.
async function syncShortLink(env, userId, product, input, origin) {
  if (!product.affiliate_url || product.status === 'archived') return null;
  if (input.create_short_link === false) return product.short_link_id || null;
  if (product.short_link_id) {
    const existing = await shortLinkRow(env, product.short_link_id);
    if (existing) {
      if (existing.url !== product.affiliate_url) {
        await updateLink(env, userId, existing.id, { url: product.affiliate_url, workspace_id: product.workspace_id }, origin);
      }
      return existing.id;
    }
  }
  const created = await createLink(env, userId, {
    url: product.affiliate_url,
    slug: input.short_slug || undefined,
    title: product.name.slice(0, 120),
    workspace_id: product.workspace_id,
  }, origin);
  return created.id;
}

// ------------------------------------------------------------------- CRUD

export async function listAffiliateProducts(env, userId, { workspace_id, status, search, page, limit, origin } = {}) {
  const workspace = await resolveWorkspace(env, userId, workspace_id);
  const pageNum = Math.max(1, Math.trunc(Number(page)) || 1);
  const limitNum = Math.max(1, Math.min(100, Math.trunc(Number(limit)) || 20));
  const where = ['workspace_id = ?'];
  const binds = [workspace.id];
  if (status && status !== 'all') {
    if (!['active', 'archived'].includes(status)) throw fail(400, 'invalid_status', 'status harus active, archived, atau all');
    where.push('status = ?'); binds.push(status);
  } else if (!status) {
    where.push("status = 'active'");
  }
  if (search) {
    where.push('(lower(name) LIKE ? OR lower(COALESCE(shop_name, \'\')) LIKE ?)');
    const like = `%${String(search).toLowerCase()}%`;
    binds.push(like, like);
  }
  const totalRow = await env.DB.prepare(
    `SELECT COUNT(*) AS c FROM affiliate_products WHERE ${where.join(' AND ')}`
  ).bind(...binds).first();
  const { results } = await env.DB.prepare(
    `SELECT * FROM affiliate_products WHERE ${where.join(' AND ')}
      ORDER BY created_at DESC LIMIT ? OFFSET ?`
  ).bind(...binds, limitNum, (pageNum - 1) * limitNum).all();
  const data = [];
  for (const row of results) data.push(await publicProduct(env, row, origin));
  return {
    workspace_id: workspace.id, data,
    total: Number(totalRow?.c || 0), page: pageNum, limit: limitNum,
    total_pages: Math.max(1, Math.ceil(Number(totalRow?.c || 0) / limitNum)),
  };
}

export async function createAffiliateProduct(env, userId, input = {}, origin) {
  const workspace = await resolveWorkspace(env, userId, input.workspace_id);
  const clean = cleanProductInput(input);
  const row = {
    id: crypto.randomUUID(), user_id: userId, workspace_id: workspace.id,
    ...clean, sub_ids_json: JSON.stringify(clean.sub_ids),
    short_link_id: null, created_at: nowIso(), updated_at: nowIso(),
  };
  delete row.sub_ids;
  row.short_link_id = await syncShortLink(env, userId, row, input, origin);
  await env.DB.prepare(
    `INSERT INTO affiliate_products
       (id, user_id, workspace_id, name, price_idr, commission_percent,
        estimated_commission_idr, media_url, product_url, affiliate_url,
        sub_ids_json, short_link_id, shop_id, item_id, shop_name, notes,
        status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(row.id, row.user_id, row.workspace_id, row.name, row.price_idr,
    row.commission_percent, row.estimated_commission_idr, row.media_url,
    row.product_url, row.affiliate_url, row.sub_ids_json, row.short_link_id,
    row.shop_id, row.item_id, row.shop_name, row.notes, row.status,
    row.created_at, row.updated_at).run();
  return publicProduct(env, row, origin);
}

async function findProduct(env, userId, productId, workspaceId) {
  await ensureShopeeAffiliateSchema(env);
  const row = await env.DB.prepare('SELECT * FROM affiliate_products WHERE id = ?').bind(productId).first();
  if (!row) throw fail(404, 'affiliate_product_not_found', 'Produk affiliate tidak ditemukan');
  if (workspaceId && workspaceId !== 'main' && row.workspace_id !== workspaceId) {
    throw fail(404, 'affiliate_product_not_found', 'Produk affiliate tidak ditemukan');
  }
  await resolveWorkspace(env, userId, row.workspace_id);
  return row;
}

export async function getAffiliateProduct(env, userId, productId, { workspace_id, origin } = {}) {
  return publicProduct(env, await findProduct(env, userId, productId, workspace_id), origin);
}

export async function updateAffiliateProduct(env, userId, productId, input = {}, origin) {
  const existing = await findProduct(env, userId, productId, input.workspace_id);
  const clean = cleanProductInput(input, existing);
  const row = {
    ...existing, ...clean,
    sub_ids_json: JSON.stringify(clean.sub_ids), updated_at: nowIso(),
  };
  delete row.sub_ids;
  row.short_link_id = await syncShortLink(env, userId, row, input, origin);
  await env.DB.prepare(
    `UPDATE affiliate_products SET name = ?, price_idr = ?, commission_percent = ?,
       estimated_commission_idr = ?, media_url = ?, product_url = ?,
       affiliate_url = ?, sub_ids_json = ?, short_link_id = ?, shop_id = ?,
       item_id = ?, shop_name = ?, notes = ?, status = ?, updated_at = ?
     WHERE id = ?`
  ).bind(row.name, row.price_idr, row.commission_percent,
    row.estimated_commission_idr, row.media_url, row.product_url,
    row.affiliate_url, row.sub_ids_json, row.short_link_id, row.shop_id,
    row.item_id, row.shop_name, row.notes, row.status, row.updated_at,
    row.id).run();
  return publicProduct(env, row, origin);
}

export async function deleteAffiliateProduct(env, userId, productId, { workspace_id, delete_short_link } = {}) {
  const row = await findProduct(env, userId, productId, workspace_id);
  await env.DB.prepare('DELETE FROM affiliate_products WHERE id = ?').bind(row.id).run();
  let shortLinkDeleted = false;
  if (delete_short_link && row.short_link_id) {
    await deleteLink(env, userId, row.short_link_id, row.workspace_id).catch(() => {});
    shortLinkDeleted = true;
  }
  return {
    ok: true, id: row.id, short_link_id: row.short_link_id || null,
    short_link_deleted: shortLinkDeleted,
    note: row.short_link_id && !shortLinkDeleted
      ? 'Link pendek BeresKonten tetap hidup agar tautan yang sudah tersebar tidak mati; hapus dengan delete_short_link=true bila memang mau dimatikan.'
      : undefined,
  };
}

export async function affiliateProductStats(env, userId, productId, { workspace_id, days = 30, origin } = {}) {
  const row = await findProduct(env, userId, productId, workspace_id);
  const product = await publicProduct(env, row, origin);
  if (!row.short_link_id) {
    return {
      product, total_clicks: 0, days: Math.max(1, Math.min(365, Math.trunc(Number(days)) || 30)),
      daily: [], recent_clicks: [],
      note: 'Belum ada link pendek BeresKonten untuk produk ini (affiliate_url belum diisi), jadi klik belum tercatat di sini. Komisi dan konversi resmi tetap di laporan Shopee Affiliate.',
    };
  }
  const stats = await linkStats(env, userId, row.short_link_id, { workspace_id: row.workspace_id, days, origin });
  return {
    product,
    total_clicks: stats.total_clicks, days: stats.days,
    daily: stats.daily, recent_clicks: stats.recent_clicks,
    note: 'Klik tercatat saat pengunjung melewati link pendek BeresKonten. Komisi dan konversi resmi tetap di laporan Shopee Affiliate.',
  };
}

// ------------------------------------------------------------- draft post

const formatRupiah = (value) => (value === null || value === undefined
  ? null : `Rp${Number(value).toLocaleString('id-ID')}`);

export function buildAffiliatePostText(product, { text, link } = {}) {
  let body = String(text || '').trim();
  if (!body) {
    const price = formatRupiah(product.price_idr);
    body = price ? `${product.name}\n${price}` : product.name;
  }
  assertNoFalseClaims(body);
  if (link && !body.includes(link)) body = `${body}\n\n${link}`;
  if (!hasAffiliateDisclosure(body)) body = `${body}\n\n${AFFILIATE_DISCLOSURE}`;
  return body;
}

export async function affiliateProductToPost(env, userId, productId, input = {}, origin) {
  const row = await findProduct(env, userId, productId, input.workspace_id);
  if (!row.affiliate_url) {
    throw fail(400, 'affiliate_link_missing',
      'Produk ini belum punya affiliate_url. Buat link resmi di Shopee Affiliate lalu simpan, atau pakai OpenAPI generateShortLink bila akunmu sudah disetujui Shopee.');
  }
  const destinationIds = Array.isArray(input.destination_ids) ? input.destination_ids.map(String) : [];
  let destinations = [];
  if (destinationIds.length) {
    await ensureAccountSchema(env).catch(() => {});
    const wsIds = (await accessibleWorkspaces(env, { id: userId }).catch(() => [])).map((w) => w.id);
    const legacyOwner = await legacyOwnerId(env);
    for (const id of destinationIds) {
      const found = await env.DB.prepare(
        'SELECT id, user_id, workspace_id, platform FROM destinations WHERE id = ?'
      ).bind(id).first().catch(() => null);
      if (!found) throw fail(400, 'unknown_destination', `Destination ${id} tidak ditemukan`);
      if (!canAccessDestination(found, userId, wsIds, legacyOwner)) {
        throw fail(403, 'destination_forbidden', `Destination ${id} bukan milikmu`);
      }
      destinations.push(found);
    }
  }
  const product = await publicProduct(env, row, origin);
  const clickLink = product.short_link?.short_url || row.affiliate_url;
  const text = buildAffiliatePostText(row, { text: input.text, link: clickLink });
  const variants = {};
  if (input.caption_variants && typeof input.caption_variants === 'object') {
    for (const [key, value] of Object.entries(input.caption_variants)) {
      if (typeof value === 'string') {
        variants[key] = buildAffiliatePostText(row, { text: value, link: clickLink });
      }
    }
  }
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY, text TEXT, media_url TEXT, destination_ids TEXT,
    caption_variants TEXT, expires_at TEXT, status TEXT, created_at TEXT, updated_at TEXT
  )`).run();
  for (const [column, definition] of [['user_id', 'TEXT'], ['workspace_id', 'TEXT'], ['affiliate_product_id', 'TEXT']]) {
    await addColumn(env, 'posts', column, definition);
  }
  await ensurePinterestPostColumns(env);
  const post = {
    id: crypto.randomUUID(),
    text,
    title: String(input.title || row.name).trim().slice(0, 100),
    media_url: input.media_url ? validateHttpsUrl(input.media_url, 'media_url').toString() : row.media_url,
    // link_url langsung ke Shopee (wajib untuk Pin Pinterest); teks memakai
    // link pendek BeresKonten agar klik tercatat.
    link_url: row.affiliate_url,
    alt_text: String(input.alt_text || row.name).trim().slice(0, 500),
    destination_ids: destinationIds,
    caption_variants: variants,
    status: 'draft',
    user_id: userId,
    workspace_id: row.workspace_id,
    affiliate_product_id: row.id,
    created_at: nowIso(),
    updated_at: nowIso(),
  };
  await reservePostQuota(env, userId, 1);
  try {
    await env.DB.prepare(
      `INSERT INTO posts (id, text, title, media_url, link_url, alt_text,
         destination_ids, caption_variants, status, user_id, workspace_id,
         affiliate_product_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?)`
    ).bind(post.id, post.text, post.title, post.media_url, post.link_url,
      post.alt_text, JSON.stringify(destinationIds), JSON.stringify(variants),
      post.user_id, post.workspace_id, post.affiliate_product_id,
      post.created_at, post.updated_at).run();
  } catch (e) { await releasePostQuota(env, userId, 1); throw e; }
  const warnings = [];
  if (!post.media_url && destinations.some((d) => ['instagram', 'pinterest'].includes(d.platform))) {
    warnings.push('Destination Instagram/Pinterest wajib media_url; draf ini belum punya gambar produk.');
  }
  if (!destinationIds.length) warnings.push('Draf belum punya destination; pilih akun tujuan sebelum menjadwalkan.');
  return { product, post, warnings };
}

// ------------------------------------------------- kredensial OpenAPI user

export async function setShopeeCredentials(env, userId, input = {}) {
  await ensureShopeeAffiliateSchema(env);
  const appId = String(input.app_id || '').trim();
  const secret = String(input.secret || '');
  if (!/^[A-Za-z0-9_-]{3,100}$/.test(appId)) {
    throw fail(400, 'invalid_app_id', 'app_id Shopee Affiliate wajib diisi (dari halaman Open API akunmu)');
  }
  if (secret.length < 8 || secret.length > 500) {
    throw fail(400, 'invalid_secret', 'secret Shopee Affiliate wajib diisi dari halaman Open API akunmu');
  }
  if (!hasTokenEncryptionKey(env)) {
    throw fail(503, 'token_encryption_key_missing',
      'Server belum punya TOKEN_ENCRYPTION_KEY, jadi secret tidak disimpan demi keamanan (tidak mau plaintext). Pasang secret itu di Worker dulu, atau tetap pakai link manual dari Shopee Affiliate.');
  }
  const encrypted = await encryptToken(env, secret);
  if (!encrypted.encrypted) {
    throw fail(503, 'token_encryption_key_missing',
      'Enkripsi secret tidak aktif di server; secret tidak disimpan. Tetap pakai link manual dari Shopee Affiliate.');
  }
  const existing = await env.DB.prepare(
    'SELECT user_id, created_at FROM shopee_affiliate_credentials WHERE user_id = ?'
  ).bind(userId).first();
  await env.DB.prepare(
    `INSERT INTO shopee_affiliate_credentials (user_id, app_id, secret_encrypted, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET app_id = excluded.app_id,
       secret_encrypted = excluded.secret_encrypted, updated_at = excluded.updated_at`
  ).bind(userId, appId, encrypted.value, existing?.created_at || nowIso(), nowIso()).run();
  return shopeeCredentialsStatus(env, userId);
}

export async function shopeeCredentialsStatus(env, userId) {
  await ensureShopeeAffiliateSchema(env);
  const row = await env.DB.prepare(
    'SELECT app_id, created_at, updated_at FROM shopee_affiliate_credentials WHERE user_id = ?'
  ).bind(userId).first();
  return {
    configured: Boolean(row),
    app_id_hint: row ? `…${row.app_id.slice(-4)}` : null,
    endpoint: SHOPEE_OPENAPI_ENDPOINT,
    encryption_ready: hasTokenEncryptionKey(env),
    created_at: row?.created_at || null,
    updated_at: row?.updated_at || null,
    note: row
      ? 'Secret tersimpan terenkripsi dan tidak pernah ditampilkan kembali.'
      : 'Belum ada App ID/secret OpenAPI. Link affiliate manual dari Shopee Affiliate tetap bisa disimpan sebagai produk.',
  };
}

export async function deleteShopeeCredentials(env, userId) {
  await ensureShopeeAffiliateSchema(env);
  await env.DB.prepare('DELETE FROM shopee_affiliate_credentials WHERE user_id = ?').bind(userId).run();
  return { ok: true, configured: false };
}

async function loadCredentials(env, userId) {
  await ensureShopeeAffiliateSchema(env);
  const row = await env.DB.prepare(
    'SELECT app_id, secret_encrypted FROM shopee_affiliate_credentials WHERE user_id = ?'
  ).bind(userId).first();
  if (!row) {
    throw fail(400, 'shopee_credentials_missing',
      'App ID/secret Shopee Affiliate OpenAPI belum disimpan. Simpan lewat endpoint kredensial (jangan kirim secret di chat), atau pakai link manual dari Shopee Affiliate.');
  }
  const secret = await decryptToken(env, row.secret_encrypted);
  return { appId: row.app_id, secret };
}

// ------------------------------------------------------- client GraphQL

export async function signShopeePayload(appId, timestamp, rawPayload, secret) {
  return sha256Hex(`${appId}${timestamp}${rawPayload}${secret}`);
}

function mapShopeeError(errors, httpStatus) {
  const first = Array.isArray(errors) ? errors[0] : null;
  const code = Number(first?.extensions?.code ?? first?.code);
  const message = String(first?.message || 'Shopee Affiliate OpenAPI menolak permintaan');
  if (code === 10035) {
    return fail(403, 'shopee_openapi_not_enabled',
      `Shopee: ${message}. Akun ini tampaknya belum diberi akses OpenAPI (di Indonesia akses individu bisa belum dibuka). Fallback: buat link manual di Shopee Affiliate lalu simpan sebagai produk.`);
  }
  if (code === 10020) {
    return fail(401, 'shopee_invalid_signature',
      `Shopee: ${message}. Periksa App ID dan secret yang tersimpan; secret tidak ditampilkan di sini.`);
  }
  if (code === 10030 || httpStatus === 429) {
    return fail(429, 'shopee_rate_limited', `Shopee: ${message}. Coba lagi nanti.`);
  }
  return fail(httpStatus >= 400 && httpStatus < 600 ? httpStatus : 502,
    'shopee_openapi_error', `Shopee Affiliate OpenAPI: ${message}`);
}

export async function shopeeGraphql(env, userId, query, { fetchImpl, endpoint } = {}) {
  const { appId, secret } = await loadCredentials(env, userId);
  const rawPayload = JSON.stringify({ query });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = await signShopeePayload(appId, timestamp, rawPayload, secret);
  const doFetch = fetchImpl || fetch;
  let response;
  try {
    response = await doFetch(endpoint || SHOPEE_OPENAPI_ENDPOINT, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
      },
      body: rawPayload,
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    throw fail(502, 'shopee_openapi_unreachable',
      `Tidak bisa menghubungi Shopee Affiliate OpenAPI (${err.message}). Fallback: buat link manual di Shopee Affiliate lalu simpan sebagai produk.`);
  }
  const body = await response.json().catch(() => null);
  if (!body || (body.errors && body.errors.length)) {
    throw mapShopeeError(body?.errors, response.status);
  }
  if (!response.ok) throw mapShopeeError(null, response.status);
  return body.data;
}

const gqlString = (value) => JSON.stringify(String(value));
function gqlNumber(value, field, { min, max } = {}) {
  const num = Number(value);
  if (!Number.isFinite(num) || (min !== undefined && num < min) || (max !== undefined && num > max)) {
    throw fail(400, `invalid_${field}`, `${field} wajib angka${min !== undefined ? ` >= ${min}` : ''}${max !== undefined ? ` dan <= ${max}` : ''}`);
  }
  return Math.trunc(num);
}

export async function shopeeProductOffers(env, userId, input = {}, options = {}) {
  const args = [];
  if (input.keyword) args.push(`keyword: ${gqlString(String(input.keyword).slice(0, 200))}`);
  if (input.shop_id !== undefined && input.shop_id !== null && input.shop_id !== '') {
    args.push(`shopId: ${gqlNumber(input.shop_id, 'shop_id', { min: 1 })}`);
  }
  if (input.item_id !== undefined && input.item_id !== null && input.item_id !== '') {
    args.push(`itemId: ${gqlNumber(input.item_id, 'item_id', { min: 1 })}`);
  }
  if (input.product_cat_id !== undefined && input.product_cat_id !== null && input.product_cat_id !== '') {
    args.push(`productCatId: ${gqlNumber(input.product_cat_id, 'product_cat_id', { min: 1 })}`);
  }
  if (input.sort_type !== undefined && input.sort_type !== null && input.sort_type !== '') {
    args.push(`sortType: ${gqlNumber(input.sort_type, 'sort_type', { min: 0, max: 20 })}`);
  }
  if (input.is_ams_offer !== undefined) args.push(`isAMSOffer: ${input.is_ams_offer ? 'true' : 'false'}`);
  if (input.is_key_seller !== undefined) args.push(`isKeySeller: ${input.is_key_seller ? 'true' : 'false'}`);
  args.push(`page: ${gqlNumber(input.page ?? 1, 'page', { min: 1, max: 1000 })}`);
  args.push(`limit: ${gqlNumber(input.limit ?? 20, 'limit', { min: 1, max: 50 })}`);
  const query = `query { productOfferV2(${args.join(', ')}) { nodes { itemId shopId productName imageUrl priceMin priceMax shopName productLink offerLink commissionRate sales ratingStar } pageInfo { page limit hasNextPage } } }`;
  const data = await shopeeGraphql(env, userId, query, options);
  return data?.productOfferV2 || { nodes: [], pageInfo: null };
}

export async function shopeeGenerateShortLink(env, userId, input = {}, options = {}) {
  const originUrl = validateShopeeAffiliateUrl(input.origin_url || input.product_url || input.url);
  const subIds = cleanSubIds(input) || [];
  const subArg = subIds.length ? `, subIds: [${subIds.map(gqlString).join(', ')}]` : '';
  const query = `mutation { generateShortLink(input: { originUrl: ${gqlString(originUrl)}${subArg} }) { shortLink } }`;
  const data = await shopeeGraphql(env, userId, query, options);
  const shortLink = data?.generateShortLink?.shortLink;
  if (!shortLink) throw fail(502, 'shopee_openapi_error', 'Shopee tidak mengembalikan shortLink');
  const affiliateUrl = validateShopeeAffiliateUrl(shortLink);
  let product = null;
  if (input.product_id) {
    product = await updateAffiliateProduct(env, userId, input.product_id, {
      affiliate_url: affiliateUrl,
      ...(subIds.length ? { sub_ids: subIds } : {}),
    }, options.origin);
  }
  return { short_link: affiliateUrl, origin_url: originUrl, sub_ids: subIds, product };
}

// Impor satu offer productOfferV2 jadi produk tersimpan. offerLink dari
// Shopee adalah link affiliate resmi akun user; tetap divalidasi host-nya.
export async function importShopeeOffer(env, userId, input = {}, options = {}) {
  let offer = input.offer;
  if (!offer) {
    if (!input.shop_id || !input.item_id) {
      throw fail(400, 'invalid_offer', 'Isi offer, atau shop_id + item_id untuk diambil lewat productOfferV2');
    }
    const result = await shopeeProductOffers(env, userId, {
      shop_id: input.shop_id, item_id: input.item_id, page: 1, limit: 1,
    }, options);
    offer = (result.nodes || [])[0];
    if (!offer) throw fail(404, 'shopee_offer_not_found', 'productOfferV2 tidak menemukan produk itu untuk akun ini');
  }
  const price = cleanMoney(offer.priceMin ?? offer.price_min, 'price_idr');
  const rateRaw = offer.commissionRate ?? offer.commission_rate;
  // commissionRate Shopee berbentuk desimal (mis. "0.05" = 5%) pada offer API;
  // nilai > 1 dianggap sudah persen. Estimasi tetap diberi label estimasi.
  let percent = null;
  if (rateRaw !== undefined && rateRaw !== null && rateRaw !== '') {
    const rate = Number(rateRaw);
    if (Number.isFinite(rate) && rate >= 0) percent = rate <= 1 ? rate * 100 : rate;
  }
  return createAffiliateProduct(env, userId, {
    workspace_id: input.workspace_id,
    name: offer.productName || offer.product_name || input.name,
    price_idr: price,
    commission_percent: percent,
    media_url: offer.imageUrl || offer.image_url || undefined,
    product_url: offer.productLink || offer.product_url,
    affiliate_url: offer.offerLink || offer.affiliate_url || undefined,
    sub_ids: cleanSubIds(input) || undefined,
    shop_id: offer.shopId ?? offer.shop_id,
    item_id: offer.itemId ?? offer.item_id,
    shop_name: offer.shopName || offer.shop_name,
    short_slug: input.short_slug,
  }, options.origin);
}

export async function shopeeConversionReport(env, userId, input = {}, options = {}) {
  const toUnix = (value, field) => {
    if (value === undefined || value === null || value === '') {
      throw fail(400, `invalid_${field}`, `${field} wajib tanggal ISO atau unix detik`);
    }
    const num = Number(value);
    if (Number.isFinite(num) && num > 1e9) return Math.trunc(num > 1e12 ? num / 1000 : num);
    const parsed = Date.parse(value);
    if (Number.isNaN(parsed)) throw fail(400, `invalid_${field}`, `${field} wajib tanggal ISO atau unix detik`);
    return Math.floor(parsed / 1000);
  };
  const start = toUnix(input.purchase_time_start ?? input.start, 'purchase_time_start');
  const end = toUnix(input.purchase_time_end ?? input.end, 'purchase_time_end');
  if (end <= start) throw fail(400, 'invalid_range', 'purchase_time_end wajib setelah purchase_time_start');
  const status = String(input.order_status || 'ALL').toUpperCase();
  if (!/^[A-Z_]{2,30}$/.test(status)) throw fail(400, 'invalid_order_status', 'order_status tidak dikenal');
  const limit = gqlNumber(input.limit ?? 100, 'limit', { min: 1, max: 500 });
  const scrollId = input.scroll_id ? String(input.scroll_id) : '';
  const query = `query { conversionReport(purchaseTimeStart: ${start}, purchaseTimeEnd: ${end}, scrollId: ${gqlString(scrollId)}, limit: ${limit}, orderStatus: ${status}) { nodes { estimatedTotalCommission grossCommission cappedCommission totalBrandCommission checkoutId purchaseTime } pageInfo { scrollId hasNextPage } } }`;
  const data = await shopeeGraphql(env, userId, query, options);
  return data?.conversionReport || { nodes: [], pageInfo: null };
}
