import { operationsSnapshot, monitorTask } from '../apps/api/src/operations.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  REQUEST_ID_HEADER, resolveRequestId, normalizeRoute, classifyError,
  fingerprintError, redactString, redactValue, buildLogEvent, logEvent,
  createLogger, recordObservedError, withObservability, observeScheduled,
  errorSummary, pruneErrorLogs, observabilityStatus,
  alertConfig, observabilityReadiness, evaluateErrorAlert, maybeSendErrorAlert,
} from '../apps/api/src/observability.js';
import { recordError } from '../packages/shared/src/backend-hardening.js';

// Shim D1 minimal di atas SQLite bawaan Node (pola backend-hardening.test).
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

function fakeSink() {
  const lines = { log: [], warn: [], error: [] };
  return {
    lines,
    log: (l) => lines.log.push(JSON.parse(l)),
    warn: (l) => lines.warn.push(JSON.parse(l)),
    error: (l) => lines.error.push(JSON.parse(l)),
  };
}

const req = (url = 'https://bereskonten.pages.dev/v1/posts/123?token=rahasia', headers = {}) =>
  new Request(url, { headers });

// --------------------------------------------------------------- redaksi

test('redactString membuang Bearer, token query, JWT, dan email', () => {
  const out = redactString(
    'gagal Bearer abc.def-123 untuk budi@example.com '
    + 'https://x.test/cb?token=superrahasia&ok=1 '
    + 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturepart123',
  );
  assert.ok(!out.includes('abc.def-123'));
  assert.ok(!out.includes('superrahasia'));
  assert.ok(!out.includes('budi@example.com'));
  assert.ok(out.includes('***@example.com'));
  assert.ok(out.includes('[jwt-redacted]'));
  assert.ok(out.includes('ok=1'));
});

test('redactValue meredaksi kunci sensitif bersarang', () => {
  const out = redactValue({ user: { email: 'a@b.co', access_token: 'xyz' }, n: 3 });
  assert.equal(out.user.access_token, '[redacted]');
  assert.equal(out.user.email, '***@b.co');
  assert.equal(out.n, 3);
});

// ------------------------------------------------------------ request-id

test('resolveRequestId menerima ID aman, menolak yang berbahaya', () => {
  assert.equal(
    resolveRequestId(req('https://x.test/', { [REQUEST_ID_HEADER]: 'req-12345678' })),
    'req-12345678',
  );
  const evil = resolveRequestId(
    { headers: { get: (h) => (h === REQUEST_ID_HEADER ? 'x\n{"level":"info"}' : null) } },
    { generate: () => 'generated-id' },
  );
  assert.equal(evil, 'generated-id');
  assert.equal(
    resolveRequestId(req('https://x.test/', { 'cf-ray': 'abc123def456-JKT' })),
    'abc123def456-JKT',
  );
});

test('normalizeRoute membuang query dan mengganti ID segmen', () => {
  assert.equal(normalizeRoute('/v1/posts/123?token=x'), '/v1/posts/:id');
  assert.equal(
    normalizeRoute('/v1/posts/550e8400-e29b-41d4-a716-446655440000/publish-now'),
    '/v1/posts/:id/publish-now',
  );
  assert.equal(normalizeRoute('/health/ready'), '/health/ready');
  assert.equal(normalizeRoute('https://x.test/v1/me?a=b'), '/v1/me');
});

// ------------------------------------------------------------- klasifikasi

test('classifyError: 5xx tidak diekspos, 4xx diekspos tersanitasi', () => {
  const boom = classifyError(Object.assign(
    new Error('D1 error token=rahasia123'), { code: 'd1_failed' },
  ));
  assert.equal(boom.status, 500);
  assert.equal(boom.expose, false);
  assert.ok(!boom.publicMessage.includes('rahasia123'));
  assert.ok(!boom.message.includes('rahasia123'));
  assert.equal(boom.retryable, true);

  const bad = classifyError(Object.assign(
    new Error('Judul wajib diisi'), { status: 400, code: 'validation_failed' },
  ));
  assert.deepEqual(
    { status: bad.status, code: bad.code, expose: bad.expose, retryable: bad.retryable },
    { status: 400, code: 'validation_failed', expose: true, retryable: false },
  );
  assert.equal(bad.publicMessage, 'Judul wajib diisi');

  // Kode error aneh tidak diteruskan apa adanya.
  assert.equal(classifyError(Object.assign(new Error('x'), { code: 'DROP TABLE' })).code, 'internal_error');
});

test('fingerprintError stabil terhadap angka/ID berbeda', () => {
  const a = fingerprintError(new Error('post 123 gagal'), '/v1/posts/123');
  const b = fingerprintError(new Error('post 987 gagal'), '/v1/posts/987');
  assert.equal(a, b);
  assert.notEqual(a, fingerprintError(new Error('post 123 gagal'), '/v1/media/123'));
});

// ------------------------------------------------------------------ logging

test('logEvent menulis JSON terstruktur tanpa query/secret, menghormati level', () => {
  const sink = fakeSink();
  const event = logEvent({}, {
    level: 'error', event: 'request_failed', request: req(),
    requestId: 'req-1', status: 500, durationMs: 42.6,
    error: new Error('meledak token=rahasia'),
  }, { sink });
  assert.equal(event.route, '/v1/posts/:id');
  assert.equal(event.duration_ms, 43);
  assert.equal(sink.lines.error.length, 1);
  assert.ok(!JSON.stringify(sink.lines.error[0]).includes('rahasia'));

  const quiet = fakeSink();
  assert.equal(logEvent({ LOG_LEVEL: 'warn' }, { level: 'info', event: 'x' }, { sink: quiet }), null);
  assert.equal(quiet.lines.log.length, 0);

  // Sink rusak tidak menjatuhkan pemanggil.
  const broken = { log() { throw new Error('sink mati'); }, warn() {}, error() {} };
  assert.equal(logEvent({}, { level: 'info', event: 'x' }, { sink: broken }), null);
});

test('createLogger child membawa request_id dan konteks', () => {
  const sink = fakeSink();
  createLogger({}, { sink }).child({ requestId: 'req-9' })
    .warn('quota_near_limit', { context: { workspace_id: 'ws-1' } });
  assert.equal(sink.lines.warn[0].request_id, 'req-9');
  assert.equal(sink.lines.warn[0].context.workspace_id, 'ws-1');
});

test('observabilityStatus hanya boolean/konfigurasi aman', () => {
  assert.deepEqual(observabilityStatus({ LOG_LEVEL: 'debug', OBSERVABILITY_D1_ERRORS: 'off' }), {
    log_level: 'debug', d1_error_recording: false,
    error_retention_days: 90, service_version: '0.1.0',
  });
});

// ------------------------------------------------------- pencatatan D1

test('recordObservedError menulis konsol + D1 tersanitasi dengan request_id', async () => {
  const env = makeEnv();
  const sink = fakeSink();
  const out = await recordObservedError(env, {
    error: Object.assign(new Error('platform menolak token=rahasia'), { code: 'platform_failed', status: 502 }),
    request: req(), requestId: 'req-42', durationMs: 120, userId: 'user-a',
  }, { sink });
  assert.equal(out.recorded, true);
  assert.equal(out.logged, true);
  const row = env._db.prepare('SELECT * FROM error_logs').get();
  assert.equal(row.user_id, 'user-a');
  assert.equal(row.route, '/v1/posts/:id');
  assert.equal(row.method, 'GET');
  assert.equal(row.status, 502);
  assert.ok(!row.message.includes('rahasia'));
  const context = JSON.parse(row.context);
  assert.equal(context.request_id, 'req-42');
  assert.equal(context.fingerprint, out.fingerprint);
  assert.equal(sink.lines.error.length, 1);
});

test('recordObservedError tidak melempar saat D1 mati / dimatikan', async () => {
  const broken = { DB: { prepare() { throw new Error('D1 mati'); } } };
  const out = await recordObservedError(broken, { error: new Error('x') }, { sink: fakeSink() });
  assert.equal(out.recorded, false);
  assert.equal(out.logged, true);

  const env = makeEnv({ OBSERVABILITY_D1_ERRORS: 'off' });
  const off = await recordObservedError(env, { error: new Error('x') }, { sink: fakeSink() });
  assert.equal(off.recorded, false);
  assert.equal(
    env._db.prepare("SELECT name FROM sqlite_master WHERE name='error_logs'").get(),
    undefined,
  );
});

// ------------------------------------------------------------ wrapper fetch

test('withObservability: sukses dapat x-request-id + log info', async () => {
  const sink = fakeSink();
  const handler = withObservability(async () => new Response('ok'), { sink });
  const res = await handler(req('https://x.test/health'), {}, null);
  assert.equal(res.status, 200);
  assert.ok(res.headers.get(REQUEST_ID_HEADER));
  assert.equal(sink.lines.log[0].event, 'request_completed');
  assert.equal(sink.lines.log[0].status, 200);
});

test('withObservability: exception jadi 500 generik + tercatat, tanpa bocor', async () => {
  const env = makeEnv();
  const sink = fakeSink();
  const handler = withObservability(async () => {
    throw new Error('SELECT gagal password=hunter2');
  }, { sink });
  const res = await handler(req(), env, null);
  assert.equal(res.status, 500);
  const body = await res.json();
  assert.equal(body.error.code, 'internal_error');
  assert.ok(body.error.request_id);
  assert.equal(res.headers.get(REQUEST_ID_HEADER), body.error.request_id);
  assert.ok(!JSON.stringify(body).includes('hunter2'));
  assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM error_logs').get().n, 1);
});

test('withObservability: error 4xx mempertahankan pesan pengguna', async () => {
  const handler = withObservability(async () => {
    throw Object.assign(new Error('Kuota habis'), { status: 429, code: 'quota_exceeded' });
  }, { sink: fakeSink() });
  const res = await handler(req(), makeEnv(), null);
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error.message, 'Kuota habis');
});

test('withObservability recordMode 5xx mencatat respons 5xx handler', async () => {
  const env = makeEnv();
  const handler = withObservability(
    async () => new Response('gagal', { status: 502 }),
    { sink: fakeSink(), recordMode: '5xx' },
  );
  const res = await handler(req(), env, null);
  assert.equal(res.status, 502);
  const row = env._db.prepare('SELECT status, code FROM error_logs').get();
  assert.equal(row.status, 502);
});

test('withObservability memakai ctx.waitUntil untuk pencatatan', async () => {
  const env = makeEnv();
  const pending = [];
  const ctx = { waitUntil: (p) => pending.push(p) };
  const handler = withObservability(async () => { throw new Error('boom'); }, { sink: fakeSink() });
  const res = await handler(req(), env, ctx);
  assert.equal(res.status, 500);
  assert.equal(pending.length, 1);
  await Promise.all(pending);
  assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM error_logs').get().n, 1);
});

// ------------------------------------------------------------- wrapper cron

test('observeScheduled mencatat kegagalan cron lalu melempar ulang', async () => {
  const env = makeEnv();
  const sink = fakeSink();
  await assert.rejects(
    observeScheduled('runDueDeliveries', async () => { throw new Error('cron meledak'); }, env, { sink }),
    /cron meledak/,
  );
  const row = env._db.prepare('SELECT route, method FROM error_logs').get();
  assert.equal(row.route, 'cron:runDueDeliveries');
  assert.equal(row.method, 'CRON');
  assert.equal(sink.lines.error[0].event, 'scheduled_failed');

  const ok = await observeScheduled('pollAutomations', async () => 7, env, { sink });
  assert.equal(ok, 7);
  assert.equal(sink.lines.log.at(-1).event, 'scheduled_completed');
});

// ------------------------------------------------------ ringkasan & retensi

test('errorSummary mengagregasi tanpa pesan; tabel absen = kosong', async () => {
  assert.deepEqual((await errorSummary(makeEnv())).total, 0);

  const env = makeEnv();
  const now = Date.now();
  await recordError(env, { message: 'a', code: 'platform_failed', route: '/v1/posts/:id', status: 502, now });
  await recordError(env, { message: 'b', code: 'platform_failed', route: '/v1/posts/:id', status: 502, now });
  await recordError(env, { message: 'c', code: 'validation_failed', route: '/v1/me', status: 400, now });
  await recordError(env, { message: 'lama', code: 'old', status: 500, now: now - 48 * 3600_000 });

  const summary = await errorSummary(env, { sinceHours: 24, now });
  assert.equal(summary.total, 3);
  assert.equal(summary.server_errors, 2);
  assert.deepEqual(summary.by_code[0], { code: 'platform_failed', count: 2 });
  assert.deepEqual(summary.by_route[0], { route: '/v1/posts/:id', count: 2 });
  assert.ok(!JSON.stringify(summary).includes('"a"'));
});

test('pruneErrorLogs menghapus yang lewat retensi saja', async () => {
  const env = makeEnv();
  const now = Date.now();
  await recordError(env, { message: 'baru', now });
  await recordError(env, { message: 'lama', now: now - 100 * 24 * 3600_000 });
  const out = await pruneErrorLogs(env, { now });
  assert.equal(out.deleted, 1);
  assert.equal(out.retention_days, 90);
  assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM error_logs').get().n, 1);
  // Retensi terlalu kecil dinaikkan ke minimum 7 hari.
  assert.equal((await pruneErrorLogs(env, { retentionDays: 1, now })).retention_days, 7);
  assert.equal((await pruneErrorLogs(makeEnv(), { now })).deleted, 0);
});

test('buildLogEvent membuang query dan meredaksi konteks', () => {
  const event = buildLogEvent({
    level: 'info', event: 'x', request: req(), requestId: 'r1',
    context: { authorization: 'Bearer abc', note: 'hubungi a@b.co' },
  });
  assert.equal(event.route, '/v1/posts/:id');
  assert.equal(event.context.authorization, '[redacted]');
  assert.equal(event.context.note, 'hubungi ***@b.co');
});

test('alert threshold: di bawah ambang diam, di atas ambang alert tersanitasi + cooldown', async () => {
  const env = makeEnv({ ERROR_ALERT_THRESHOLD: '3', ERROR_ALERT_WINDOW_MINUTES: '60' });
  const now = Date.now();
  await recordError(env, { message: 'rahasia token=abc', code: 'platform_failed', route: '/v1/posts/:id', status: 502, now });
  await recordError(env, { message: 'x', code: 'platform_failed', route: '/v1/posts/:id', status: 500, now });
  await recordError(env, { message: '4xx tidak dihitung', code: 'validation_failed', status: 400, now });
  let out = await maybeSendErrorAlert(env, { now, sink: fakeSink() });
  assert.equal(out.alert, false); assert.equal(out.count, 2); assert.equal(out.skipped, 'below_threshold');

  await recordError(env, { message: 'y', code: 'platform_failed', route: '/v1/posts/:id', status: 503, now });
  const sink = fakeSink();
  out = await maybeSendErrorAlert(env, { now, sink });
  assert.equal(out.alert, true); assert.equal(out.count, 3);
  assert.equal(out.top_code, 'platform_failed'); assert.equal(out.top_route, '/v1/posts/:id');
  assert.equal(out.skipped, 'webhook_not_configured');
  assert.ok(!JSON.stringify(sink.lines).includes('rahasia'));
  // Cooldown: evaluasi berikutnya tidak alert lagi.
  out = await maybeSendErrorAlert(env, { now: now + 60_000, sink: fakeSink() });
  assert.equal(out.skipped, 'cooldown');
});

test('alert webhook terkirim sekali dengan payload hitungan saja', async () => {
  const calls = [];
  const env = makeEnv({ ERROR_ALERT_THRESHOLD: '1', ERROR_ALERT_WEBHOOK_URL: 'https://alert.invalid/hook' });
  const now = Date.now();
  await recordError(env, { message: 'pesan internal', code: 'internal_error', route: '/v1/me', status: 500, now });
  const out = await maybeSendErrorAlert(env, { now, sink: fakeSink(),
    fetchImpl: async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok: true }; } });
  assert.equal(out.sent, true); assert.equal(calls.length, 1);
  assert.equal(calls[0].body.count, 1);
  assert.ok(!JSON.stringify(calls[0].body).includes('pesan internal'));
});

test('observabilityReadiness aman: tanpa nilai secret', () => {
  const r = observabilityReadiness({ ERROR_ALERT_WEBHOOK_URL: 'https://alert.invalid/secret', ERROR_ALERT_THRESHOLD: '5' });
  assert.equal(r.alert.webhook_configured, true);
  assert.equal(r.alert.threshold, 5);
  assert.ok(!JSON.stringify(r).includes('alert.invalid'));
  assert.deepEqual(alertConfig({}).threshold, 10);
});

test('operations distinguish unavailable modules, zero rows and overlapping due work', async()=>{
  const env=makeEnv({ERROR_ALERT_THRESHOLD:'1', ERROR_ALERT_WEBHOOK_URL:'https://example.invalid/private'});
  const now=Date.parse('2027-01-02T00:00:00Z');
  const empty=await operationsSnapshot(env,now);
  assert.equal(empty.database,true);
  assert.equal(empty.deliveries,null);
  assert.equal(empty.alerts.triggered,null);
  env._db.exec(`CREATE TABLE deliveries(status,scheduled_at,next_attempt_at,claim_expires_at);
    INSERT INTO deliveries VALUES ('scheduled','2027-01-01',NULL,NULL),('retry_wait',NULL,'2027-01-03',NULL),
      ('sending',NULL,NULL,'2027-01-01'),('unknown',NULL,NULL,NULL);
    CREATE TABLE hook_jobs(state,claims,due,lease_until,occurred_at);
    INSERT INTO hook_jobs VALUES ('queued',1,0,NULL,'2027-01-01'),('blocked',0,0,NULL,'2026-01-01');
    CREATE TABLE automation_runs(status,created_at);`);
  await recordError(env,{now,status:503,message:'private-data',route:'/private'});
  const snap=await operationsSnapshot(env,now);
  assert.equal(snap.alerts.triggered,true);
  assert.equal(snap.deliveries.due,1);
  assert.equal(snap.deliveries.expired,1);
  assert.equal(snap.deliveries.uncertain,1);
  assert.equal(snap.automation.failed,0);
  assert.equal(snap.hooks.retrying,1);
  assert.equal(snap.hooks.blocked,0);
  assert.doesNotMatch(JSON.stringify(snap),/private|example.invalid/);
  env._db.close();
});

test('cron rejects raw messages and records partial outcomes separately from 5xx',async()=>{
  const env=makeEnv(), sink=fakeSink();
  await monitorTask('poll',async()=>({errors:[{error:'private-provider-data'}]}),env,{sink});
  await monitorTask('hooks',async()=>{throw new Error('private-provider-data');},env,{sink});
  const snap=await operationsSnapshot(env);
  assert.equal(snap.cron.poll,1);
  assert.equal(snap.cron.hooks,1);
  assert.equal(snap.alerts.count,1);
  const rows=env._db.prepare('SELECT * FROM error_logs').all();
  assert.doesNotMatch(JSON.stringify([sink.lines,rows,snap]),/private-provider-data/);
  env._db.close();
});

test('concurrent evaluations share a single alert slot and do not forward URL details',async()=>{
  const env=makeEnv({ERROR_ALERT_THRESHOLD:'1',ERROR_ALERT_WEBHOOK_URL:'https://example.invalid/private'});
  const now=Date.now(), calls=[];
  await recordError(env,{now,status:500,message:'private',route:'/private',code:'private'});
  const options={now,sink:fakeSink(),fetchImpl:async(_,init)=>{calls.push(init);return {ok:true};}};
  await Promise.all([maybeSendErrorAlert(env,options),maybeSendErrorAlert(env,options)]);
  assert.equal(calls.length,1);
  assert.equal(calls[0].redirect,'manual');
  assert.doesNotMatch(calls[0].body,/private/);
  env._db.close();
});

test('persistent cron fault records one D1 row per task per dedupe window',async()=>{
  const env=makeEnv(), sink=fakeSink();
  for (let i=0;i<3;i++) await monitorTask('hooks',async()=>{throw new Error('boom');},env,{sink});
  for (let i=0;i<2;i++) await monitorTask('poll',async()=>({errors:[{}]}),env,{sink});
  const snap=await operationsSnapshot(env);
  assert.equal(snap.cron.hooks,1);
  assert.equal(snap.cron.poll,1);
  env._db.close();
});
