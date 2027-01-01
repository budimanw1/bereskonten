// Pengerasan backend BeresKonten: scope/kedaluwarsa API key, batas paket
// (termasuk penurunan Pro Trial yang habis ke Gratis), matriks izin role
// workspace, backoff kuota provider (Retry-After + usage Meta), log error
// tersanitasi, dan idempotency key ter-scope user+route.
//
// Modul murni tanpa import dan tanpa UI, sejalan security.js: pemanggil
// (index.js / handler lain) yang memasangnya ke route. Semua fungsi D1
// menerima `env` dengan env.DB.prepare(...).bind(...).run()/first()/all().
//
// Keputusan yang disengaja:
// - API key lama tanpa kolom scopes (NULL/kosong) diperlakukan read+write,
//   bukan admin: perilaku lama (bisa baca+tulis) dipertahankan, tapi key
//   lama tidak diam-diam naik jadi admin. Key baru wajib menyebut scope
//   eksplisit lewat validateScopes().
// - Tabel idempotency baru bernama `idempotency_keys`; tabel legacy
//   `idempotency (key, hash, post_id)` tidak disentuh agar route lama aman.
// - Batas paket mengikuti accounts.js (akun) dan halaman langganan
//   (account-views.js: Gratis 2 akun/30 post/1 GB tanpa API+MCP, Starter
//   10/5 GB, Basic 25/10 GB, Pro 50/25 GB, Agency 200/100 GB, Pro Trial
//   14 hari setara Pro + post tanpa batas). posts_per_month null = tanpa
//   batas (hanya Gratis yang disebut punya batas post).

// ------------------------------------------------------------------ util

function fail(status, code, message, extra = {}) {
  return Object.assign(new Error(message), { status, code, ...extra });
}

// Terima Date | epoch ms | string ISO | undefined (= sekarang) -> epoch ms.
export function toEpochMs(value, fallback = Date.now()) {
  if (value === undefined || value === null || value === '') return fallback;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? fallback : ms;
}

const iso = (ms) => new Date(ms).toISOString();

// Tambah kolom bila belum ada; pola sama dengan accounts.js/workspaces.js
// (ALTER TABLE gagal = kolom sudah ada, abaikan).
async function addColumns(env, table, columns) {
  for (const [col, type] of columns) {
    try { await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`).run(); } catch { /* sudah ada */ }
  }
}

// ------------------------------------------------------------- API key

export const API_KEY_SCOPES = Object.freeze(['read', 'write', 'admin']);
// Implikasi scope: admin mencakup write+read, write mencakup read.
const SCOPE_RANK = { read: 1, write: 2, admin: 3 };
// Scope untuk key legacy yang kolom scopes-nya belum terisi.
export const LEGACY_API_KEY_SCOPES = Object.freeze(['read', 'write']);
export const API_KEY_LAST_USED_THROTTLE_MS = 5 * 60 * 1000;

// Parse scopes dari string ("read,write" / "read write" / JSON array),
// array, atau null. Mengembalikan { scopes, invalid } tanpa melempar;
// scopes terurut kanonis (read, write, admin) dan tanpa duplikat.
// Input kosong/null -> scopes [] (pemanggil yang memutuskan default).
export function parseScopes(input) {
  let parts = [];
  if (Array.isArray(input)) {
    parts = input;
  } else if (typeof input === 'string') {
    const text = input.trim();
    if (text.startsWith('[')) {
      try { const parsed = JSON.parse(text); if (Array.isArray(parsed)) parts = parsed; } catch { parts = [text]; }
    } else if (text) {
      parts = text.split(/[\s,]+/);
    }
  } else if (input != null) {
    parts = [input];
  }
  const found = new Set();
  const invalid = [];
  for (const part of parts) {
    const scope = String(part ?? '').trim().toLowerCase();
    if (!scope) continue;
    if (API_KEY_SCOPES.includes(scope)) found.add(scope);
    else if (!invalid.includes(scope)) invalid.push(scope);
  }
  return { scopes: API_KEY_SCOPES.filter((s) => found.has(s)), invalid };
}

// Validasi scopes untuk pembuatan key baru. Melempar 400 invalid_scope
// bila ada scope tak dikenal, atau kosong (kecuali allowEmpty).
// Mengembalikan array scopes ternormalisasi.
export function validateScopes(input, { allowEmpty = false } = {}) {
  const { scopes, invalid } = parseScopes(input);
  if (invalid.length) {
    throw fail(400, 'invalid_scope',
      `Scope API key tidak dikenal: ${invalid.join(', ')}. Pilihan: ${API_KEY_SCOPES.join(', ')}.`,
      { invalid_scopes: invalid });
  }
  if (!scopes.length && !allowEmpty) {
    throw fail(400, 'invalid_scope',
      `Scope API key wajib diisi. Pilihan: ${API_KEY_SCOPES.join(', ')}.`);
  }
  return scopes;
}

export const serializeScopes = (scopes) => validateScopes(scopes, { allowEmpty: true }).join(',');

// Scope efektif sebuah record: kolom kosong = key legacy (read+write).
export function effectiveScopes(record) {
  const { scopes } = parseScopes(record?.scopes);
  return scopes.length ? scopes : [...LEGACY_API_KEY_SCOPES];
}

// Apakah daftar scope memenuhi scope yang diminta (dengan implikasi)?
export function hasScope(scopes, required = 'read') {
  const need = SCOPE_RANK[String(required || 'read').toLowerCase()];
  if (!need) return false;
  const { scopes: held } = parseScopes(scopes);
  return held.some((s) => SCOPE_RANK[s] >= need);
}

// Pastikan tabel api_keys + kolom pengerasan ada. Idempoten, aman dipanggil
// tiap request (CREATE IF NOT EXISTS + ALTER yang gagal diabaikan).
export async function ensureApiKeySchema(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS api_keys (
    id TEXT PRIMARY KEY,
    name TEXT,
    key_hash TEXT,
    user_id TEXT,
    scopes TEXT,
    expires_at TEXT,
    last_used_at TEXT,
    revoked_at TEXT,
    created_at TEXT
  )`).run();
  await addColumns(env, 'api_keys', [
    ['name', 'TEXT'], ['key_hash', 'TEXT'], ['user_id', 'TEXT'],
    ['scopes', 'TEXT'], ['expires_at', 'TEXT'],
    ['last_used_at', 'TEXT'], ['revoked_at', 'TEXT'], ['created_at', 'TEXT'],
  ]);
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(key_hash)').run();
}

// Cek record API key tanpa melempar. Mengembalikan
// { ok, status, code, message, user_id, scopes }.
export function checkApiKeyRecord(record, requiredScope = 'read', now) {
  const scopes = record ? effectiveScopes(record) : [];
  const base = { user_id: record?.user_id || null, scopes };
  if (!record || !record.user_id) {
    return { ...base, ok: false, status: 401, code: 'api_key_invalid', message: 'API key tidak dikenal' };
  }
  if (record.revoked_at) {
    return { ...base, ok: false, status: 401, code: 'api_key_revoked', message: 'API key sudah dicabut' };
  }
  if (record.expires_at && toEpochMs(record.expires_at, NaN) <= toEpochMs(now)) {
    return { ...base, ok: false, status: 401, code: 'api_key_expired', message: 'API key sudah kedaluwarsa' };
  }
  if (!hasScope(scopes, requiredScope)) {
    return {
      ...base, ok: false, status: 403, code: 'insufficient_scope',
      message: `API key ini tidak punya scope ${requiredScope}`,
    };
  }
  return { ...base, ok: true, status: 200, code: 'ok', message: 'OK' };
}

// Versi melempar untuk handler: kembalikan hasil cek bila lolos,
// lempar Error ber-status/code bila tidak.
export function authorizeApiKeyRecord(record, requiredScope = 'read', now) {
  const result = checkApiKeyRecord(record, requiredScope, now);
  if (!result.ok) throw fail(result.status, result.code, result.message, { scopes: result.scopes });
  return result;
}

// Cabut key (revoked_at diisi, baris tidak dihapus agar audit utuh).
// Hanya key milik userId yang tersentuh. Mengembalikan true bila ada baris.
export async function revokeApiKey(env, userId, keyId, now) {
  await ensureApiKeySchema(env);
  const res = await env.DB.prepare(
    'UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL'
  ).bind(iso(toEpochMs(now)), keyId, userId).run();
  return (res?.meta?.changes ?? 0) > 0;
}

// Perlukah last_used_at diperbarui? Murni, untuk throttle tulis D1:
// key yang dipakai terus-menerus cukup dicatat sekali per jendela throttle.
export function shouldTouchLastUsed(recordOrLastUsedAt, now, throttleMs = API_KEY_LAST_USED_THROTTLE_MS) {
  const last = recordOrLastUsedAt && typeof recordOrLastUsedAt === 'object'
    ? recordOrLastUsedAt.last_used_at
    : recordOrLastUsedAt;
  if (!last) return true;
  const lastMs = toEpochMs(last, NaN);
  if (Number.isNaN(lastMs)) return true;
  return toEpochMs(now) - lastMs >= throttleMs;
}

// Perbarui last_used_at dengan throttle atomik di SQL: UPDATE hanya kena
// bila last_used_at kosong atau sudah lewat jendela throttle, jadi request
// bersamaan tidak menulis berkali-kali. Bila pemanggil sudah tahu
// lastUsedAt dan masih dalam jendela, query dilewati sama sekali.
// Mengembalikan { touched, reason? }.
export async function touchApiKeyLastUsed(env, keyId, { now, throttleMs = API_KEY_LAST_USED_THROTTLE_MS, lastUsedAt } = {}) {
  if (!keyId) return { touched: false, reason: 'no_key' };
  if (lastUsedAt !== undefined && !shouldTouchLastUsed(lastUsedAt, now, throttleMs)) {
    return { touched: false, reason: 'throttled' };
  }
  const nowMs = toEpochMs(now);
  const res = await env.DB.prepare(
    `UPDATE api_keys SET last_used_at = ?
      WHERE id = ? AND (last_used_at IS NULL OR last_used_at <= ?)`
  ).bind(iso(nowMs), keyId, iso(nowMs - throttleMs)).run();
  const changes = res?.meta?.changes;
  return changes === undefined
    ? { touched: true }
    : { touched: changes > 0, ...(changes > 0 ? {} : { reason: 'throttled' }) };
}

// ---------------------------------------------------------- paket/kuota

export const PLAN_LIMITS = Object.freeze({
  free: Object.freeze({ accounts: 2, posts_per_month: 30, storage_gb: 1, api_access: false, mcp_access: false }),
  starter: Object.freeze({ accounts: 10, posts_per_month: null, storage_gb: 5, api_access: true, mcp_access: true }),
  basic: Object.freeze({ accounts: 25, posts_per_month: null, storage_gb: 10, api_access: true, mcp_access: true }),
  pro: Object.freeze({ accounts: 50, posts_per_month: null, storage_gb: 25, api_access: true, mcp_access: true }),
  agency: Object.freeze({ accounts: 200, posts_per_month: null, storage_gb: 100, api_access: true, mcp_access: true }),
  // Pro Trial = kuota Pro selama masa trial (14 hari sejak daftar).
  pro_trial: Object.freeze({ accounts: 50, posts_per_month: null, storage_gb: 25, api_access: true, mcp_access: true }),
});
export const PLAN_LABELS = Object.freeze({
  free: 'Gratis', starter: 'Starter', basic: 'Basic',
  pro: 'Pro', agency: 'Agency', pro_trial: 'Pro Trial',
});
const PAID_PLANS = ['starter', 'basic', 'pro', 'agency'];

// Normalisasi nama paket dari DB/input; tak dikenal -> 'free' (fail-safe,
// tidak pernah diam-diam memberi kuota lebih besar).
export function normalizePlan(plan) {
  const name = String(plan || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (name === 'trial' || name === 'pro_trial') return 'pro_trial';
  return Object.hasOwn(PLAN_LIMITS, name) ? name : 'free';
}

// Paket efektif user pada waktu `now`. Terima baris user { plan,
// trial_ends_at } atau string nama paket. Aturan sama dengan
// accounts.js planForUser, ditambah penanda penurunan:
// - paket berbayar menang, trial tidak relevan;
// - tanpa paket berbayar + trial masih jalan -> pro_trial;
// - trial habis (termasuk plan tersimpan 'pro_trial' yang trial-nya lewat)
//   -> turun ke free, downgraded: true.
export function effectivePlan(userOrPlan, now) {
  const row = typeof userOrPlan === 'string' || userOrPlan == null
    ? { plan: userOrPlan }
    : userOrPlan;
  const stored = normalizePlan(row.plan);
  // Pemilik/super admin: Agency permanen tanpa pembayaran dan tanpa trial.
  // Hanya users.is_admin dari database; account_type/mode tidak memberi ini.
  if (Number(row.is_admin) === 1 && row.status !== 'disabled') {
    return {
      plan: 'agency', plan_label: 'Agency · Pemilik permanen',
      limits: PLAN_LIMITS.agency, trial_active: false, trial_ends_at: null,
      plan_expires_at: null, downgraded: false, source: 'owner', permanent: true,
    };
  }
  const trialEndsAt = row.trial_ends_at || null;
  const trialActive = !!trialEndsAt && toEpochMs(trialEndsAt, NaN) > toEpochMs(now);
  // plan_expires_at (pembayaran QRIS): paket berbayar yang expiry-nya
  // sudah lewat turun ke free/trial. Null = tanpa expiry (baris lama).
  const planExpiresAt = row.plan_expires_at || null;
  const paidExpired = PAID_PLANS.includes(stored) && !!planExpiresAt
    && !(toEpochMs(planExpiresAt, NaN) > toEpochMs(now));

  let plan; let source; let downgraded = false;
  if (PAID_PLANS.includes(stored) && !paidExpired) {
    plan = stored; source = 'paid';
  } else if (trialActive) {
    plan = 'pro_trial'; source = 'trial';
  } else {
    plan = 'free';
    source = paidExpired ? 'plan_expired'
      : stored === 'pro_trial' || trialEndsAt ? 'trial_expired' : 'free';
    downgraded = source === 'trial_expired' || source === 'plan_expired';
  }
  return {
    plan,
    plan_label: PLAN_LABELS[plan],
    limits: PLAN_LIMITS[plan],
    trial_active: plan === 'pro_trial',
    trial_ends_at: trialEndsAt,
    plan_expires_at: planExpiresAt,
    downgraded,
    source,
    permanent: false,
  };
}

const QUOTA_METRICS = {
  accounts: 'accounts', account: 'accounts', account_limit: 'accounts',
  posts: 'posts_per_month', posts_per_month: 'posts_per_month', post: 'posts_per_month',
  storage_gb: 'storage_gb', storage: 'storage_gb',
};

// Cek kuota tanpa melempar. `planOrUser` boleh hasil effectivePlan(),
// baris user, atau nama paket. `used` = pemakaian saat ini, `increment`
// = tambahan yang mau dipakai (default 1; untuk storage_gb boleh pecahan).
// limit null = tanpa batas.
export function checkQuota(planOrUser, metric, used = 0, increment = 1, now) {
  const eff = planOrUser && typeof planOrUser === 'object' && planOrUser.limits
    ? planOrUser
    : effectivePlan(planOrUser, now);
  const key = QUOTA_METRICS[String(metric || '').toLowerCase()];
  if (!key) {
    return { ok: false, plan: eff.plan, metric, limit: null, used, remaining: null, code: 'unknown_metric' };
  }
  const limit = eff.limits[key];
  const total = Number(used || 0) + Number(increment || 0);
  if (limit === null || limit === undefined) {
    return { ok: true, plan: eff.plan, metric: key, limit: null, used: Number(used || 0), remaining: null };
  }
  return {
    ok: total <= limit,
    plan: eff.plan, metric: key, limit,
    used: Number(used || 0),
    remaining: Math.max(0, limit - Number(used || 0)),
  };
}

// Versi melempar: 403 quota_exceeded dengan detail limit/used/remaining
// menempel di error agar handler bisa mengembalikan angka aslinya.
export function assertQuota(planOrUser, metric, used = 0, increment = 1, now) {
  const result = checkQuota(planOrUser, metric, used, increment, now);
  if (result.code === 'unknown_metric') {
    throw fail(400, 'unknown_metric', `Metrik kuota tidak dikenal: ${metric}`);
  }
  if (!result.ok) {
    throw fail(403, 'quota_exceeded',
      `Kuota ${result.metric} paket ${PLAN_LABELS[result.plan]} tercapai (${result.used}/${result.limit}). Naik paket untuk menambah kuota.`,
      { plan: result.plan, metric: result.metric, limit: result.limit, used: result.used, remaining: result.remaining });
  }
  return result;
}

// Gerbang fitur per paket, mis. assertPlanFeature(user, 'api').
export function assertPlanFeature(planOrUser, feature, now) {
  const eff = planOrUser && typeof planOrUser === 'object' && planOrUser.limits
    ? planOrUser
    : effectivePlan(planOrUser, now);
  const key = { api: 'api_access', mcp: 'mcp_access' }[String(feature || '').toLowerCase()];
  if (!key) throw fail(400, 'unknown_feature', `Fitur tidak dikenal: ${feature}`);
  if (!eff.limits[key]) {
    throw fail(403, 'plan_feature_unavailable',
      `Fitur ${feature} tidak tersedia di paket ${eff.plan_label}. Naik paket untuk mengaktifkannya.`,
      { plan: eff.plan, feature });
  }
  return eff;
}

// Reservasi kuota post bulanan yang atomik lintas jalur pembuatan post
// (REST/MCP, CSV, ide->post, Shopee->post, Pinterest, dashboard).
// Counter per user+bulan diinisialisasi sekali dari jumlah post bulan itu
// yang sudah ada, lalu dinaikkan hanya lewat UPDATE bersyarat batas:
// request bersamaan tidak bisa sama-sama membaca sisa lama lalu lolos.
// Paket tanpa batas tidak menulis counter. releasePostQuota dipakai bila
// insert post sesudah reservasi gagal, agar kuota tidak bocor.
export async function reservePostQuota(env, userId, increment = 1, now) {
  if (!userId) return { ok: true, unlimited: true, reserved: 0 };
  const inc = Math.max(1, Math.floor(Number(increment) || 1));
  const nowMs = toEpochMs(now);
  const user = await env.DB.prepare(
    'SELECT plan, trial_ends_at, plan_expires_at, is_admin, status FROM users WHERE id = ?'
  ).bind(userId).first().catch(() => null);
  const eff = effectivePlan(user, nowMs);
  const limit = eff.limits.posts_per_month;
  if (limit == null) return { ok: true, unlimited: true, reserved: 0, plan: eff.plan };
  const monthStart = new Date(nowMs);
  monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const period = monthStart.toISOString().slice(0, 7);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS quota_usage (
    user_id TEXT NOT NULL, period TEXT NOT NULL, metric TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, period, metric))`).run();
  await env.DB.prepare(
    `INSERT OR IGNORE INTO quota_usage (user_id, period, metric, used, updated_at)
     SELECT ?, ?, 'posts_per_month',
       (SELECT COUNT(*) FROM posts WHERE user_id = ? AND created_at >= ?), ?`
  ).bind(userId, period, userId, monthStart.toISOString(), iso(nowMs)).run().catch(async () => {
    // Tabel posts belum ada di deployment sangat awal: mulai dari nol.
    await env.DB.prepare(
      `INSERT OR IGNORE INTO quota_usage (user_id, period, metric, used, updated_at)
       VALUES (?, ?, 'posts_per_month', 0, ?)`
    ).bind(userId, period, iso(nowMs)).run();
  });
  const res = await env.DB.prepare(
    `UPDATE quota_usage SET used = used + ?, updated_at = ?
      WHERE user_id = ? AND period = ? AND metric = 'posts_per_month'
        AND used + ? <= ?`
  ).bind(inc, iso(nowMs), userId, period, inc, limit).run();
  if ((res?.meta?.changes ?? 0) !== 1) {
    const row = await env.DB.prepare(
      `SELECT used FROM quota_usage WHERE user_id = ? AND period = ? AND metric = 'posts_per_month'`
    ).bind(userId, period).first().catch(() => null);
    assertQuota(eff, 'posts_per_month', Number(row?.used || 0), inc, nowMs);
    throw fail(403, 'quota_exceeded', 'Kuota post bulanan tercapai.');
  }
  return { ok: true, unlimited: false, reserved: inc, plan: eff.plan, period, limit };
}
export async function releasePostQuota(env, userId, increment = 1, now) {
  if (!userId) return;
  const inc = Math.max(1, Math.floor(Number(increment) || 1));
  const nowMs = toEpochMs(now);
  const period = new Date(nowMs).toISOString().slice(0, 7);
  await env.DB.prepare(
    `UPDATE quota_usage SET used = MAX(0, used - ?), updated_at = ?
      WHERE user_id = ? AND period = ? AND metric = 'posts_per_month'`
  ).bind(inc, iso(nowMs), userId, period).run().catch(() => {});
}

// ------------------------------------------------- role workspace

export const WORKSPACE_ROLES = Object.freeze(['owner', 'admin', 'member']);
const ROLE_RANK = { member: 1, admin: 2, owner: 3 };

// Matriks izin workspace. Owner: semua. Admin: operasional harian
// termasuk undang/keluarkan anggota, tapi tidak bisa menghapus workspace,
// mengubah role anggota, atau mengurus billing. Member: baca + buat/
// ubah/terbitkan post, tanpa kelola akun/anggota/API key.
export const WORKSPACE_PERMISSIONS = Object.freeze({
  owner: Object.freeze([
    'workspace:read', 'workspace:update', 'workspace:delete',
    'members:read', 'members:invite', 'members:remove', 'members:role',
    'accounts:read', 'accounts:connect', 'accounts:disconnect',
    'posts:read', 'posts:create', 'posts:update', 'posts:delete', 'posts:publish',
    'automations:manage', 'api_keys:manage', 'billing:manage',
    'ideas:manage', 'links:manage', 'media:manage', 'inbox:read', 'inbox:send',
  ]),
  admin: Object.freeze([
    'workspace:read', 'workspace:update',
    'members:read', 'members:invite', 'members:remove',
    'accounts:read', 'accounts:connect', 'accounts:disconnect',
    'posts:read', 'posts:create', 'posts:update', 'posts:delete', 'posts:publish',
    'automations:manage', 'api_keys:manage',
    'ideas:manage', 'links:manage', 'media:manage', 'inbox:read', 'inbox:send',
  ]),
  member: Object.freeze([
    'workspace:read', 'members:read', 'accounts:read',
    'posts:read', 'posts:create', 'posts:update', 'posts:publish',
    'ideas:manage', 'links:manage', 'media:manage',
  ]),
});

export const normalizeRole = (role) => {
  const name = String(role || '').trim().toLowerCase();
  return WORKSPACE_ROLES.includes(name) ? name : null;
};

export const permissionsForRole = (role) => [...(WORKSPACE_PERMISSIONS[normalizeRole(role)] || [])];

export function canWorkspaceRole(role, permission) {
  const normalized = normalizeRole(role);
  if (!normalized) return false;
  return WORKSPACE_PERMISSIONS[normalized].includes(String(permission || ''));
}

export function roleAtLeast(role, minimum) {
  const a = ROLE_RANK[normalizeRole(role)];
  const b = ROLE_RANK[normalizeRole(minimum)];
  return !!a && !!b && a >= b;
}

export function assertWorkspaceRole(role, permission) {
  if (!canWorkspaceRole(role, permission)) {
    throw fail(403, 'forbidden',
      `Role ${normalizeRole(role) || 'tidak dikenal'} tidak boleh melakukan ${permission}`,
      { role: normalizeRole(role), permission });
  }
  return true;
}

// ------------------------------------------- backoff kuota provider

// Header bisa berupa Headers (punya .get), Map, atau objek biasa.
function headerValue(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') {
    try { return headers.get(name) ?? headers.get(name.toLowerCase()); } catch { return null; }
  }
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return null;
}

// Retry-After: detik ("120") atau HTTP-date. -> milidetik atau null.
export function parseRetryAfter(value, now) {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value).trim();
  if (/^\d+(\.\d+)?$/.test(text)) return Math.round(Number(text) * 1000);
  const at = new Date(text).getTime();
  if (Number.isNaN(at)) return null;
  return Math.max(0, at - toEpochMs(now));
}

function metaUsageEntries(parsed) {
  // x-app-usage: { call_count, total_time, total_cputime,
  //                estimated_time_to_regain_access (menit) }
  // x-business-use-case-usage: { "<id>": [ { type, call_count, ... } ] }
  const entries = [];
  const push = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    const percents = [obj.call_count, obj.total_time, obj.total_cputime]
      .map(Number).filter((n) => Number.isFinite(n));
    const regainMin = Number(obj.estimated_time_to_regain_access);
    entries.push({
      percent: percents.length ? Math.max(...percents) : null,
      regain_ms: Number.isFinite(regainMin) && regainMin > 0 ? regainMin * 60 * 1000 : null,
    });
  };
  if (Array.isArray(parsed)) parsed.forEach(push);
  else if (parsed && typeof parsed === 'object') {
    if ('call_count' in parsed || 'estimated_time_to_regain_access' in parsed) push(parsed);
    else for (const v of Object.values(parsed)) (Array.isArray(v) ? v : [v]).forEach(push);
  }
  return entries;
}

// Baca header usage Meta -> { max_percent, regain_ms } (null bila tak ada).
export function parseMetaUsage(headers) {
  const entries = [];
  for (const name of ['x-app-usage', 'x-business-use-case-usage', 'x-ad-account-usage']) {
    const raw = headerValue(headers, name);
    if (!raw) continue;
    let parsed = raw;
    if (typeof raw === 'string') { try { parsed = JSON.parse(raw); } catch { continue; } }
    entries.push(...metaUsageEntries(parsed));
  }
  if (!entries.length) return { max_percent: null, regain_ms: null };
  const percents = entries.map((e) => e.percent).filter((n) => n !== null);
  const regains = entries.map((e) => e.regain_ms).filter((n) => n !== null);
  return {
    max_percent: percents.length ? Math.max(...percents) : null,
    regain_ms: regains.length ? Math.max(...regains) : null,
  };
}

// Kode error Meta yang berarti kena batas laju/kuota (bukan error permanen):
// 4 app rate limit, 17 user rate limit, 32 page rate limit, 613 custom.
export const META_THROTTLE_ERROR_CODES = Object.freeze([4, 17, 32, 613]);

// Putuskan backoff dari status HTTP + header provider.
// Mengembalikan { retryable, delay_ms, retry_at, reason, usage_percent }.
// delay = yang terbesar dari Retry-After, estimated_time_to_regain_access
// Meta, dan exponential backoff baseMs * 2^attempt (dibatasi maxMs).
// Jitter opsional lewat opts.random (default tanpa jitter agar deterministik).
export function quotaBackoff({
  status, headers, errorCode, attempt = 0, now,
  baseMs = 1000, maxMs = 15 * 60 * 1000, random = null,
} = {}) {
  const nowMs = toEpochMs(now);
  const retryAfterMs = parseRetryAfter(headerValue(headers, 'retry-after'), nowMs);
  const usage = parseMetaUsage(headers);
  const throttled = status === 429
    || META_THROTTLE_ERROR_CODES.includes(Number(errorCode))
    || (usage.max_percent !== null && usage.max_percent >= 100)
    || usage.regain_ms !== null;
  // 408/5xx ambigu: provider mungkin sudah memproses publish. Jangan
  // retry otomatis; pemanggil harus menandai unknown untuk rekonsiliasi.
  const retryable = throttled;

  if (!retryable) {
    return {
      retryable: false, delay_ms: 0, retry_at: null,
      reason: 'not_retryable', usage_percent: usage.max_percent,
    };
  }
  const exponential = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt));
  let delay = Math.max(retryAfterMs || 0, usage.regain_ms || 0, exponential);
  delay = Math.min(delay, Math.max(maxMs, retryAfterMs || 0, usage.regain_ms || 0));
  if (typeof random === 'function') delay += Math.floor(random() * Math.min(1000, delay * 0.1 + 1));
  return {
    retryable: true,
    delay_ms: delay,
    retry_at: iso(nowMs + delay),
    reason: retryAfterMs && retryAfterMs >= delay - 1000 ? 'retry_after'
      : usage.regain_ms && usage.regain_ms >= exponential ? 'meta_usage'
        : throttled ? 'throttled' : 'server_error',
    usage_percent: usage.max_percent,
  };
}

// ---------------------------------------------------------- log error

const SENSITIVE_KEY = /pass(word)?|token|secret|authorization|cookie|api[_-]?key|key[_-]?hash|credential|private[_-]?key|session/i;
const MAX_CONTEXT_STRING = 500;

// Sanitasi pesan error: buang kredensial yang nyangkut di teks bebas.
export function sanitizeErrorMessage(message) {
  return String(message ?? '')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/\b(password|token|secret|api[_-]?key)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .slice(0, 1000);
}

// Sanitasi konteks log secara rekursif: kunci sensitif -> '[redacted]',
// string dipotong, kedalaman/array dibatasi, sirkular aman.
export function sanitizeErrorContext(value, depth = 0, seen = new WeakSet()) {
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === 'string') return sanitizeErrorMessage(value).slice(0, MAX_CONTEXT_STRING);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object') return String(value).slice(0, MAX_CONTEXT_STRING);
  if (seen.has(value)) return '[circular]';
  if (depth >= 4) return '[truncated]';
  seen.add(value);
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((v) => sanitizeErrorContext(v, depth + 1, seen));
  }
  const out = {};
  for (const [k, v] of Object.entries(value).slice(0, 50)) {
    out[k] = SENSITIVE_KEY.test(k) ? '[redacted]' : sanitizeErrorContext(v, depth + 1, seen);
  }
  return out;
}

export async function ensureErrorLogSchema(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS error_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    workspace_id TEXT,
    route TEXT,
    method TEXT,
    status INTEGER,
    code TEXT,
    message TEXT NOT NULL,
    context TEXT,
    created_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_error_logs_created ON error_logs(created_at)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_error_logs_user ON error_logs(user_id, created_at)').run();
}

// Catat error tersanitasi. Kegagalan mencatat tidak boleh menjatuhkan
// request utama: kembalikan null bila DB gagal (kecuali throwOnError).
export async function recordError(env, entry = {}, { throwOnError = false } = {}) {
  const row = {
    id: entry.id || crypto.randomUUID(),
    user_id: entry.user_id || entry.userId || null,
    workspace_id: entry.workspace_id || entry.workspaceId || null,
    route: entry.route ? String(entry.route).slice(0, 300) : null,
    method: entry.method ? String(entry.method).toUpperCase().slice(0, 10) : null,
    status: Number.isFinite(Number(entry.status)) && entry.status != null ? Number(entry.status) : null,
    code: entry.code ? String(entry.code).slice(0, 100) : null,
    message: sanitizeErrorMessage(entry.message || entry.error?.message || 'Error tanpa pesan'),
    context: entry.context === undefined ? null : JSON.stringify(sanitizeErrorContext(entry.context)),
    created_at: iso(toEpochMs(entry.now ?? entry.created_at)),
  };
  try {
    await ensureErrorLogSchema(env);
    await env.DB.prepare(
      `INSERT INTO error_logs (id, user_id, workspace_id, route, method, status, code, message, context, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(row.id, row.user_id, row.workspace_id, row.route, row.method,
      row.status, row.code, row.message, row.context, row.created_at).run();
    return { ...row, context: row.context ? JSON.parse(row.context) : null };
  } catch (err) {
    if (throwOnError) throw err;
    return null;
  }
}

// Daftar log error terbaru (tersanitasi sejak ditulis; context di-parse).
export async function listErrorLogs(env, { userId, limit = 50, before } = {}) {
  await ensureErrorLogSchema(env);
  const capped = Math.min(200, Math.max(1, Number(limit) || 50));
  const where = [];
  const binds = [];
  if (userId) { where.push('user_id = ?'); binds.push(userId); }
  if (before) { where.push('created_at < ?'); binds.push(iso(toEpochMs(before))); }
  const sql = `SELECT id, user_id, workspace_id, route, method, status, code, message, context, created_at
                 FROM error_logs ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
                 ORDER BY created_at DESC, rowid DESC LIMIT ?`;
  const { results } = await env.DB.prepare(sql).bind(...binds, capped).all();
  return (results || []).map((row) => {
    let context = null;
    try { context = row.context ? JSON.parse(row.context) : null; } catch { context = null; }
    return { ...row, message: sanitizeErrorMessage(row.message), context: sanitizeErrorContext(context) };
  });
}

// --------------------------------------------------------- idempotency

export const IDEMPOTENCY_DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_IDEMPOTENCY_RESPONSE_BYTES = 64 * 1024;

export async function ensureIdempotencySchema(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS idempotency_keys (
    user_id TEXT NOT NULL,
    route TEXT NOT NULL,
    key TEXT NOT NULL,
    request_hash TEXT,
    status TEXT NOT NULL DEFAULT 'in_progress',
    response_status INTEGER,
    response_body TEXT,
    created_at TEXT NOT NULL,
    completed_at TEXT,
    expires_at TEXT NOT NULL,
    PRIMARY KEY (user_id, route, key)
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_idempotency_expires ON idempotency_keys(expires_at)').run();
}

function validateIdempotencyInput({ userId, route, key }) {
  if (!userId) throw fail(400, 'idempotency_user_required', 'Idempotency wajib ter-scope user');
  const cleanRoute = String(route || '').trim();
  if (!cleanRoute || cleanRoute.length > 300) throw fail(400, 'idempotency_route_invalid', 'Route idempotency tidak valid');
  const cleanKey = String(key || '').trim();
  if (!cleanKey || cleanKey.length > 200) {
    throw fail(400, 'idempotency_key_invalid', 'Idempotency-Key wajib 1-200 karakter');
  }
  return { userId: String(userId), route: cleanRoute, key: cleanKey };
}

async function findIdempotencyRow(env, scope) {
  return env.DB.prepare(
    'SELECT * FROM idempotency_keys WHERE user_id = ? AND route = ? AND key = ?'
  ).bind(scope.userId, scope.route, scope.key).first();
}

function idempotencyResult(row, claimed) {
  let responseBody = null;
  if (row?.response_body) {
    try { responseBody = JSON.parse(row.response_body); } catch { responseBody = row.response_body; }
  }
  return {
    claimed,
    state: row?.status || 'in_progress',
    response_status: row?.response_status ?? null,
    response_body: responseBody,
    created_at: row?.created_at || null,
    expires_at: row?.expires_at || null,
  };
}

// Klaim idempotency key untuk (user, route, key). Hasil:
// - { claimed: true, state: 'in_progress' }  -> pemanggil menjalankan aksi,
//   lalu completeIdempotency() / releaseIdempotency().
// - { claimed: false, state: 'in_progress' } -> request sama sedang jalan.
// - { claimed: false, state: 'completed', response_status, response_body }
//   -> putar ulang respons tersimpan, jangan jalankan aksi lagi.
// - { claimed: false, state: 'conflict' }    -> key sama, isi request beda
//   (requestHash tidak cocok); handler sebaiknya membalas 409.
// Key kedaluwarsa dianggap tidak ada dan bisa diklaim ulang.
export async function claimIdempotency(env, input = {}) {
  const scope = validateIdempotencyInput(input);
  const nowMs = toEpochMs(input.now);
  const ttlMs = Number(input.ttlMs) > 0 ? Number(input.ttlMs) : IDEMPOTENCY_DEFAULT_TTL_MS;
  await ensureIdempotencySchema(env);
  // Bersihkan baris kedaluwarsa untuk scope ini agar bisa diklaim ulang.
  await env.DB.prepare(
    'DELETE FROM idempotency_keys WHERE user_id = ? AND route = ? AND key = ? AND expires_at <= ?'
  ).bind(scope.userId, scope.route, scope.key, iso(nowMs)).run();
  try {
    await env.DB.prepare(
      `INSERT INTO idempotency_keys (user_id, route, key, request_hash, status, created_at, expires_at)
       VALUES (?, ?, ?, ?, 'in_progress', ?, ?)`
    ).bind(scope.userId, scope.route, scope.key, input.requestHash || null,
      iso(nowMs), iso(nowMs + ttlMs)).run();
    return idempotencyResult(await findIdempotencyRow(env, scope), true);
  } catch {
    // Primary key bentrok = sudah diklaim request lain.
    const row = await findIdempotencyRow(env, scope);
    if (!row) throw fail(500, 'idempotency_claim_failed', 'Gagal mengklaim idempotency key');
    if (input.requestHash && row.request_hash && row.request_hash !== input.requestHash) {
      return { ...idempotencyResult(row, false), state: 'conflict' };
    }
    return idempotencyResult(row, false);
  }
}

// Tandai klaim selesai + simpan respons untuk diputar ulang.
// Hanya baris in_progress yang berubah; mengembalikan true bila tersimpan.
export async function completeIdempotency(env, input = {}) {
  const scope = validateIdempotencyInput(input);
  await ensureIdempotencySchema(env);
  let body = input.responseBody ?? input.response_body ?? null;
  if (body !== null && typeof body !== 'string') body = JSON.stringify(body);
  if (body && body.length > MAX_IDEMPOTENCY_RESPONSE_BYTES) body = null; // terlalu besar: jangan simpan
  const res = await env.DB.prepare(
    `UPDATE idempotency_keys
        SET status = 'completed', response_status = ?, response_body = ?, completed_at = ?
      WHERE user_id = ? AND route = ? AND key = ? AND status = 'in_progress'`
  ).bind(
    Number.isFinite(Number(input.responseStatus)) && input.responseStatus != null
      ? Number(input.responseStatus) : null,
    body, iso(toEpochMs(input.now)), scope.userId, scope.route, scope.key,
  ).run();
  return (res?.meta?.changes ?? 0) > 0;
}

// Lepas klaim yang gagal di tengah jalan agar client boleh mencoba lagi
// dengan key yang sama. Baris completed tidak pernah dihapus di sini.
export async function releaseIdempotency(env, input = {}) {
  const scope = validateIdempotencyInput(input);
  await ensureIdempotencySchema(env);
  const res = await env.DB.prepare(
    `DELETE FROM idempotency_keys
      WHERE user_id = ? AND route = ? AND key = ? AND status = 'in_progress'`
  ).bind(scope.userId, scope.route, scope.key).run();
  return (res?.meta?.changes ?? 0) > 0;
}

// Hapus semua baris idempotency kedaluwarsa (untuk cron/pembersihan).
export async function pruneExpiredIdempotency(env, now) {
  await ensureIdempotencySchema(env);
  const res = await env.DB.prepare(
    'DELETE FROM idempotency_keys WHERE expires_at <= ?'
  ).bind(iso(toEpochMs(now))).run();
  return res?.meta?.changes ?? 0;
}

// ------------------------------------------------------------ gabungan

// Satu panggilan untuk memastikan semua skema pengerasan ada.
export async function ensureBackendHardeningSchema(env) {
  await ensureApiKeySchema(env);
  await ensureErrorLogSchema(env);
  await ensureIdempotencySchema(env);
}
