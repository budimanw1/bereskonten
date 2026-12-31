import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  parseScopes, validateScopes, serializeScopes, effectiveScopes, hasScope,
  ensureApiKeySchema, checkApiKeyRecord, authorizeApiKeyRecord, revokeApiKey,
  shouldTouchLastUsed, touchApiKeyLastUsed,
  PLAN_LIMITS, normalizePlan, effectivePlan, checkQuota, assertQuota, assertPlanFeature,
  WORKSPACE_PERMISSIONS, permissionsForRole, canWorkspaceRole, roleAtLeast, assertWorkspaceRole,
  parseRetryAfter, parseMetaUsage, quotaBackoff,
  sanitizeErrorMessage, sanitizeErrorContext, recordError, listErrorLogs,
  claimIdempotency, completeIdempotency, releaseIdempotency, pruneExpiredIdempotency,
  ensureBackendHardeningSchema,
} from '../packages/shared/src/backend-hardening.js';

// Shim D1 minimal di atas SQLite bawaan Node (sejalan shopee-affiliate.test).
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

const NOW = new Date('2026-12-31T00:00:00.000Z').getTime();
const iso = (ms) => new Date(ms).toISOString();

// --------------------------------------------------------------- scopes

test('parseScopes menerima string, array, JSON; urut kanonis tanpa duplikat', () => {
  assert.deepEqual(parseScopes('write, read'), { scopes: ['read', 'write'], invalid: [] });
  assert.deepEqual(parseScopes('admin write admin'), { scopes: ['write', 'admin'], invalid: [] });
  assert.deepEqual(parseScopes(['WRITE', 'read']), { scopes: ['read', 'write'], invalid: [] });
  assert.deepEqual(parseScopes('["admin"]'), { scopes: ['admin'], invalid: [] });
  assert.deepEqual(parseScopes(null), { scopes: [], invalid: [] });
  assert.deepEqual(parseScopes('read,superuser'), { scopes: ['read'], invalid: ['superuser'] });
});

test('validateScopes menolak scope tak dikenal dan kosong', () => {
  assert.deepEqual(validateScopes('read'), ['read']);
  assert.throws(() => validateScopes('read,root'),
    (e) => e.status === 400 && e.code === 'invalid_scope' && e.invalid_scopes.includes('root'));
  assert.throws(() => validateScopes(''), (e) => e.code === 'invalid_scope');
  assert.deepEqual(validateScopes('', { allowEmpty: true }), []);
  assert.equal(serializeScopes(['write', 'read']), 'read,write');
});

test('hasScope menerapkan implikasi admin > write > read', () => {
  assert.equal(hasScope(['read'], 'read'), true);
  assert.equal(hasScope(['read'], 'write'), false);
  assert.equal(hasScope(['write'], 'read'), true);
  assert.equal(hasScope(['admin'], 'write'), true);
  assert.equal(hasScope([], 'read'), false);
  assert.equal(hasScope(['admin'], 'superuser'), false);
});

test('key legacy tanpa scopes = read+write, bukan admin', () => {
  assert.deepEqual(effectiveScopes({ scopes: null }), ['read', 'write']);
  assert.deepEqual(effectiveScopes({ scopes: '' }), ['read', 'write']);
  assert.deepEqual(effectiveScopes({ scopes: 'read' }), ['read']);
});

// ------------------------------------------------------------ api_keys

test('ensureApiKeySchema menambah kolom ke tabel legacy dan idempoten', async () => {
  const env = makeEnv();
  // Bentuk tabel lama persis schema.sql sebelum pengerasan.
  env._db.exec(`CREATE TABLE api_keys (id TEXT PRIMARY KEY, name TEXT, key_hash TEXT, user_id TEXT, created_at TEXT)`);
  env._db.exec(`INSERT INTO api_keys VALUES ('k1', 'lama', 'hash1', 'user-a', '${iso(NOW)}')`);
  await ensureApiKeySchema(env);
  await ensureApiKeySchema(env); // panggilan kedua tidak boleh gagal
  const cols = env._db.prepare('PRAGMA table_info(api_keys)').all().map((c) => c.name);
  for (const col of ['scopes', 'expires_at', 'last_used_at', 'revoked_at']) assert.ok(cols.includes(col), col);
  const row = env._db.prepare('SELECT * FROM api_keys WHERE id = ?').get('k1');
  assert.equal(row.user_id, 'user-a'); // data lama utuh
  assert.equal(row.scopes, null);
});

test('authorizeApiKeyRecord: lolos, dicabut, kedaluwarsa, scope kurang', () => {
  const base = { id: 'k1', user_id: 'user-a', scopes: 'read,write', expires_at: null, revoked_at: null };
  assert.equal(authorizeApiKeyRecord(base, 'write', NOW).ok, true);
  assert.equal(authorizeApiKeyRecord(base, 'read', NOW).user_id, 'user-a');
  assert.throws(() => authorizeApiKeyRecord(base, 'admin', NOW),
    (e) => e.status === 403 && e.code === 'insufficient_scope');
  assert.throws(() => authorizeApiKeyRecord({ ...base, revoked_at: iso(NOW - 1000) }, 'read', NOW),
    (e) => e.status === 401 && e.code === 'api_key_revoked');
  assert.throws(() => authorizeApiKeyRecord({ ...base, expires_at: iso(NOW) }, 'read', NOW),
    (e) => e.status === 401 && e.code === 'api_key_expired');
  assert.equal(authorizeApiKeyRecord({ ...base, expires_at: iso(NOW + 60000) }, 'read', NOW).ok, true);
  assert.throws(() => authorizeApiKeyRecord(null, 'read', NOW), (e) => e.code === 'api_key_invalid');
  assert.throws(() => authorizeApiKeyRecord({ ...base, user_id: null }, 'read', NOW),
    (e) => e.code === 'api_key_invalid');
  // Key legacy tetap bisa write, tidak bisa admin.
  const legacy = { id: 'k0', user_id: 'user-a', scopes: null };
  assert.equal(checkApiKeyRecord(legacy, 'write', NOW).ok, true);
  assert.equal(checkApiKeyRecord(legacy, 'admin', NOW).ok, false);
});

test('revokeApiKey hanya menyentuh key milik user itu', async () => {
  const env = makeEnv();
  await ensureApiKeySchema(env);
  env._db.prepare('INSERT INTO api_keys (id, user_id, scopes) VALUES (?, ?, ?)')
    .run('k1', 'user-a', 'read');
  assert.equal(await revokeApiKey(env, 'user-b', 'k1', NOW), false);
  assert.equal(await revokeApiKey(env, 'user-a', 'k1', NOW), true);
  assert.equal(await revokeApiKey(env, 'user-a', 'k1', NOW), false); // sudah dicabut
  const row = env._db.prepare('SELECT revoked_at FROM api_keys WHERE id = ?').get('k1');
  assert.equal(row.revoked_at, iso(NOW));
});

test('touch last used ter-throttle: helper murni + UPDATE kondisional', async () => {
  assert.equal(shouldTouchLastUsed(null, NOW), true);
  assert.equal(shouldTouchLastUsed(iso(NOW - 60_000), NOW, 300_000), false);
  assert.equal(shouldTouchLastUsed(iso(NOW - 300_000), NOW, 300_000), true);
  assert.equal(shouldTouchLastUsed({ last_used_at: iso(NOW - 1000) }, NOW), false);

  const env = makeEnv();
  await ensureApiKeySchema(env);
  env._db.prepare('INSERT INTO api_keys (id, user_id, last_used_at) VALUES (?, ?, ?)')
    .run('k1', 'user-a', null);
  assert.deepEqual(await touchApiKeyLastUsed(env, 'k1', { now: NOW }), { touched: true });
  // Masih dalam jendela 5 menit: tidak menulis lagi.
  const again = await touchApiKeyLastUsed(env, 'k1', { now: NOW + 60_000 });
  assert.equal(again.touched, false);
  assert.equal(env._db.prepare('SELECT last_used_at FROM api_keys WHERE id = ?').get('k1').last_used_at, iso(NOW));
  // Lewat jendela: menulis lagi.
  assert.equal((await touchApiKeyLastUsed(env, 'k1', { now: NOW + 300_000 })).touched, true);
  // Petunjuk lastUsedAt dari pemanggil melewatkan query sama sekali.
  const skipped = await touchApiKeyLastUsed(env, 'k1', { now: NOW + 301_000, lastUsedAt: iso(NOW + 300_000) });
  assert.deepEqual(skipped, { touched: false, reason: 'throttled' });
});

// ------------------------------------------------------------ paket

test('effectivePlan: berbayar menang, trial aktif, trial habis turun free', () => {
  const trialEnds = iso(NOW + 3 * 86400000);
  const paid = effectivePlan({ plan: 'starter', trial_ends_at: iso(NOW - 1000) }, NOW);
  assert.equal(paid.plan, 'starter');
  assert.equal(paid.source, 'paid');
  assert.equal(paid.limits.accounts, 10);

  const trial = effectivePlan({ plan: null, trial_ends_at: trialEnds }, NOW);
  assert.equal(trial.plan, 'pro_trial');
  assert.equal(trial.trial_active, true);
  assert.equal(trial.limits.accounts, PLAN_LIMITS.pro.accounts);
  assert.equal(trial.downgraded, false);

  const expired = effectivePlan({ plan: null, trial_ends_at: iso(NOW - 1000) }, NOW);
  assert.equal(expired.plan, 'free');
  assert.equal(expired.downgraded, true);
  assert.equal(expired.source, 'trial_expired');
  assert.equal(expired.limits.accounts, 2);
  assert.equal(expired.limits.api_access, false);

  // plan tersimpan pro_trial tapi trial lewat -> tetap turun.
  assert.equal(effectivePlan({ plan: 'pro_trial', trial_ends_at: iso(NOW - 1) }, NOW).plan, 'free');
  // Tanpa plan dan tanpa trial -> free biasa, bukan penurunan.
  const free = effectivePlan({}, NOW);
  assert.equal(free.plan, 'free');
  assert.equal(free.downgraded, false);
  // Nama tak dikenal fail-safe ke free.
  assert.equal(normalizePlan('enterprise-ultra'), 'free');
  assert.equal(normalizePlan('Pro Trial'), 'pro_trial');
});

test('assertQuota menegakkan batas akun/post/storage dan tanpa batas', () => {
  assert.equal(assertQuota('free', 'accounts', 1, 1).ok, true);
  assert.throws(() => assertQuota('free', 'accounts', 2, 1),
    (e) => e.status === 403 && e.code === 'quota_exceeded' && e.limit === 2 && e.remaining === 0);
  assert.throws(() => assertQuota({ plan: null, trial_ends_at: iso(NOW - 1) }, 'posts', 30, 1, NOW),
    (e) => e.code === 'quota_exceeded' && e.plan === 'free' && e.limit === 30);
  // Trial aktif: post tanpa batas.
  const trial = effectivePlan({ trial_ends_at: iso(NOW + 86400000) }, NOW);
  assert.equal(checkQuota(trial, 'posts_per_month', 100000).limit, null);
  assert.equal(assertQuota(trial, 'posts', 100000).ok, true);
  // Storage pecahan GB.
  assert.equal(checkQuota('starter', 'storage_gb', 4.5, 0.5).ok, true);
  assert.equal(checkQuota('starter', 'storage_gb', 4.9, 0.5).ok, false);
  assert.throws(() => assertQuota('pro', 'bandwidth', 0), (e) => e.code === 'unknown_metric');
});

test('assertPlanFeature: free tanpa API/MCP, trial dan berbayar boleh', () => {
  assert.throws(() => assertPlanFeature('free', 'api'),
    (e) => e.status === 403 && e.code === 'plan_feature_unavailable');
  assert.throws(() => assertPlanFeature({ trial_ends_at: iso(NOW - 1) }, 'mcp', NOW),
    (e) => e.code === 'plan_feature_unavailable');
  assert.equal(assertPlanFeature({ trial_ends_at: iso(NOW + 1000) }, 'api', NOW).plan, 'pro_trial');
  assert.equal(assertPlanFeature('agency', 'mcp').plan, 'agency');
});

// ------------------------------------------------------------ role

test('matriks role workspace owner/admin/member', () => {
  assert.equal(canWorkspaceRole('owner', 'workspace:delete'), true);
  assert.equal(canWorkspaceRole('owner', 'billing:manage'), true);
  assert.equal(canWorkspaceRole('admin', 'members:invite'), true);
  assert.equal(canWorkspaceRole('admin', 'accounts:disconnect'), true);
  assert.equal(canWorkspaceRole('admin', 'workspace:delete'), false);
  assert.equal(canWorkspaceRole('admin', 'members:role'), false);
  assert.equal(canWorkspaceRole('admin', 'billing:manage'), false);
  assert.equal(canWorkspaceRole('member', 'posts:create'), true);
  assert.equal(canWorkspaceRole('member', 'posts:publish'), true);
  assert.equal(canWorkspaceRole('member', 'posts:delete'), false);
  assert.equal(canWorkspaceRole('member', 'api_keys:manage'), false);
  assert.equal(canWorkspaceRole('member', 'accounts:connect'), false);
  assert.equal(canWorkspaceRole('superuser', 'workspace:read'), false);
  assert.equal(canWorkspaceRole(null, 'workspace:read'), false);
  assert.ok(permissionsForRole('owner').length > permissionsForRole('admin').length);
  assert.ok(permissionsForRole('admin').length > permissionsForRole('member').length);
  // Semua izin admin/member adalah subset owner.
  for (const role of ['admin', 'member']) {
    for (const perm of WORKSPACE_PERMISSIONS[role]) assert.ok(WORKSPACE_PERMISSIONS.owner.includes(perm));
  }
  assert.equal(roleAtLeast('admin', 'member'), true);
  assert.equal(roleAtLeast('member', 'admin'), false);
  assert.throws(() => assertWorkspaceRole('member', 'members:remove'),
    (e) => e.status === 403 && e.code === 'forbidden');
  assert.equal(assertWorkspaceRole('owner', 'members:role'), true);
});

// ------------------------------------------------------------ backoff

test('parseRetryAfter detik dan HTTP-date', () => {
  assert.equal(parseRetryAfter('120', NOW), 120_000);
  assert.equal(parseRetryAfter(new Date(NOW + 90_000).toUTCString(), NOW), 90_000);
  assert.equal(parseRetryAfter(null, NOW), null);
  assert.equal(parseRetryAfter('nanti', NOW), null);
});

test('parseMetaUsage membaca x-app-usage dan business use case', () => {
  const app = parseMetaUsage({
    'x-app-usage': JSON.stringify({ call_count: 80, total_time: 95, total_cputime: 40, estimated_time_to_regain_access: 10 }),
  });
  assert.equal(app.max_percent, 95);
  assert.equal(app.regain_ms, 600_000);

  const buc = parseMetaUsage(new Headers({
    'x-business-use-case-usage': JSON.stringify({
      12345: [{ type: 'pages', call_count: 100, total_time: 60, estimated_time_to_regain_access: 30 }],
    }),
  }));
  assert.equal(buc.max_percent, 100);
  assert.equal(buc.regain_ms, 1_800_000);
  assert.deepEqual(parseMetaUsage({}), { max_percent: null, regain_ms: null });
  assert.deepEqual(parseMetaUsage({ 'x-app-usage': 'bukan json' }), { max_percent: null, regain_ms: null });
});

test('quotaBackoff: 429 + Retry-After, usage Meta, 5xx, dan tak retryable', () => {
  const ra = quotaBackoff({ status: 429, headers: { 'retry-after': '120' }, attempt: 0, now: NOW });
  assert.equal(ra.retryable, true);
  assert.equal(ra.delay_ms, 120_000);
  assert.equal(ra.retry_at, iso(NOW + 120_000));
  assert.equal(ra.reason, 'retry_after');

  const meta = quotaBackoff({
    status: 400, errorCode: 613, attempt: 1, now: NOW,
    headers: { 'x-app-usage': JSON.stringify({ call_count: 100, estimated_time_to_regain_access: 5 }) },
  });
  assert.equal(meta.retryable, true);
  assert.equal(meta.delay_ms, 300_000);
  assert.equal(meta.usage_percent, 100);

  // Exponential backoff murni untuk 5xx, dibatasi maxMs.
  assert.equal(quotaBackoff({ status: 503, attempt: 0, now: NOW }).delay_ms, 1000);
  assert.equal(quotaBackoff({ status: 503, attempt: 3, now: NOW }).delay_ms, 8000);
  assert.equal(quotaBackoff({ status: 503, attempt: 30, now: NOW, maxMs: 60_000 }).delay_ms, 60_000);

  const no = quotaBackoff({ status: 404, now: NOW });
  assert.deepEqual(no, { retryable: false, delay_ms: 0, retry_at: null, reason: 'not_retryable', usage_percent: null });
  assert.equal(quotaBackoff({ status: 200, headers: { 'x-app-usage': '{"call_count":50}' }, now: NOW }).retryable, false);
});

// ------------------------------------------------------------ log error

test('sanitasi pesan dan konteks membuang kredensial', () => {
  assert.equal(sanitizeErrorMessage('gagal Bearer abc.def-123 untuk user'),
    'gagal Bearer [redacted] untuk user');
  assert.equal(sanitizeErrorMessage('token=rahasia123 habis'), 'token=[redacted] habis');
  const ctx = sanitizeErrorContext({
    authorization: 'Bearer xyz', nested: { password: 'p', note: 'aman' },
    list: [{ api_key: 'k' }], count: 3,
  });
  assert.equal(ctx.authorization, '[redacted]');
  assert.equal(ctx.nested.password, '[redacted]');
  assert.equal(ctx.nested.note, 'aman');
  assert.equal(ctx.list[0].api_key, '[redacted]');
  assert.equal(ctx.count, 3);
  const circular = { a: 1 }; circular.self = circular;
  assert.equal(sanitizeErrorContext(circular).self, '[circular]');
});

test('recordError + listErrorLogs tersanitasi dan ter-scope user', async () => {
  const env = makeEnv();
  const saved = await recordError(env, {
    user_id: 'user-a', route: '/v1/posts', method: 'post', status: 500,
    code: 'boom', message: 'meledak Bearer rahasia',
    context: { token: 'rahasia', post_id: 'p1' }, now: NOW,
  });
  assert.ok(saved.id);
  assert.equal(saved.message, 'meledak Bearer [redacted]');
  assert.equal(saved.context.token, '[redacted]');
  await recordError(env, { user_id: 'user-b', message: 'milik b', now: NOW + 1000 });

  const mine = await listErrorLogs(env, { userId: 'user-a' });
  assert.equal(mine.length, 1);
  assert.equal(mine[0].route, '/v1/posts');
  assert.equal(mine[0].method, 'POST');
  assert.equal(mine[0].context.post_id, 'p1');
  const all = await listErrorLogs(env, { limit: 10 });
  assert.equal(all.length, 2);
  assert.equal(all[0].user_id, 'user-b'); // terbaru dulu
  // DB rusak: recordError tidak melempar secara default.
  const broken = { DB: { prepare() { throw new Error('db mati'); } } };
  assert.equal(await recordError(broken, { message: 'x' }), null);
});

// ------------------------------------------------------------ idempotency

test('idempotency ter-scope user+route+key: klaim, putar ulang, konflik', async () => {
  const env = makeEnv();
  const input = { userId: 'user-a', route: 'POST /v1/posts', key: 'key-1', requestHash: 'h1', now: NOW };
  const first = await claimIdempotency(env, input);
  assert.equal(first.claimed, true);
  assert.equal(first.state, 'in_progress');

  // Klaim kedua selagi jalan: tidak dapat klaim.
  const second = await claimIdempotency(env, { ...input, now: NOW + 1000 });
  assert.equal(second.claimed, false);
  assert.equal(second.state, 'in_progress');

  // User lain / route lain dengan key sama: scope berbeda, boleh klaim.
  assert.equal((await claimIdempotency(env, { ...input, userId: 'user-b' })).claimed, true);
  assert.equal((await claimIdempotency(env, { ...input, route: 'POST /v1/ideas' })).claimed, true);

  // Selesaikan, lalu klaim ulang memutar respons tersimpan.
  assert.equal(await completeIdempotency(env, {
    ...input, responseStatus: 201, responseBody: { id: 'post-1' }, now: NOW + 2000,
  }), true);
  const replay = await claimIdempotency(env, { ...input, now: NOW + 3000 });
  assert.equal(replay.claimed, false);
  assert.equal(replay.state, 'completed');
  assert.equal(replay.response_status, 201);
  assert.deepEqual(replay.response_body, { id: 'post-1' });

  // Key sama isi beda: konflik.
  const conflict = await claimIdempotency(env, { ...input, requestHash: 'h2', now: NOW + 4000 });
  assert.equal(conflict.claimed, false);
  assert.equal(conflict.state, 'conflict');
});

test('idempotency: release membuka retry, kedaluwarsa bisa diklaim ulang', async () => {
  const env = makeEnv();
  const input = { userId: 'user-a', route: 'POST /v1/posts', key: 'key-2', requestHash: 'h1', ttlMs: 60_000, now: NOW };
  assert.equal((await claimIdempotency(env, input)).claimed, true);
  assert.equal(await releaseIdempotency(env, input), true);
  assert.equal((await claimIdempotency(env, { ...input, now: NOW + 1000 })).claimed, true);

  // Lewat TTL: klaim lama kedaluwarsa, key bisa dipakai lagi.
  const after = await claimIdempotency(env, { ...input, now: NOW + 120_000 });
  assert.equal(after.claimed, true);

  // Baris completed tidak bisa di-release.
  await completeIdempotency(env, { ...input, responseStatus: 200, responseBody: { ok: true }, now: NOW + 121_000 });
  assert.equal(await releaseIdempotency(env, input), false);

  // Prune menghapus yang kedaluwarsa saja.
  assert.equal(await pruneExpiredIdempotency(env, NOW + 200_000), 1);
  assert.equal(await pruneExpiredIdempotency(env, NOW + 200_000), 0);

  await assert.rejects(() => claimIdempotency(env, { route: 'POST /x', key: 'k' }),
    (e) => e.code === 'idempotency_user_required');
  await assert.rejects(() => claimIdempotency(env, { userId: 'u', route: 'POST /x', key: '' }),
    (e) => e.code === 'idempotency_key_invalid');
});

test('ensureBackendHardeningSchema membuat semua tabel, idempoten', async () => {
  const env = makeEnv();
  await ensureBackendHardeningSchema(env);
  await ensureBackendHardeningSchema(env);
  const tables = env._db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name);
  for (const t of ['api_keys', 'error_logs', 'idempotency_keys']) assert.ok(tables.includes(t), t);
});
