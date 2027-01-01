// Observability BeresKonten: log terstruktur (Workers Logs/Logpush) +
// pencatatan error ke D1 `error_logs` yang sudah ada, dengan request-id,
// redaksi secret/PII, dan ringkasan/retensi untuk monitoring.
//
// Modul ini TIDAK memasang dirinya sendiri: index.js tidak diubah di sini.
// Integrator memasangnya di titik terluar handler + cron (contoh lengkap di
// bawah), menggantikan catch terluar lama yang mencatat tanpa request-id/
// user dan membocorkan err.message mentah ke klien untuk error 500.
//
// Contoh integrasi (index.js, pekerjaan integrator):
//
//   import { withObservability, observeScheduled, pruneErrorLogs }
//     from './observability.js';
//
//   // fetch: bungkus handleRequest yang sudah ada. Hapus recordError di
//   // catch terluar handleRequestInner agar tidak tercatat ganda, atau
//   // pakai { recordMode: 'none' } bila pencatatan lama dipertahankan.
//   fetch: withObservability(handleRequest),
//
//   // scheduled: kegagalan cron tidak lagi ditelan diam-diam.
//   ctx.waitUntil(observeScheduled('runDueDeliveries',
//     () => runDueDeliveries(env), env));
//   ctx.waitUntil(observeScheduled('pollAutomations',
//     () => pollAutomations(env), env));
//   // mis. tiap jam: retensi log error (default 90 hari)
//   ctx.waitUntil(observeScheduled('pruneErrorLogs',
//     () => pruneErrorLogs(env), env));
//
// Konfigurasi env (semua opsional, bukan secret):
//   LOG_LEVEL                 debug|info|warn|error (default info)
//   OBSERVABILITY_D1_ERRORS   "off" = hanya log konsol, tanpa tulis D1
//   ERROR_LOG_RETENTION_DAYS  retensi error_logs (default 90, min 7)
//   SERVICE_VERSION           versi yang dicantumkan di tiap event
//
// Aturan redaksi: header Authorization/Cookie, body, dan nilai query string
// tidak pernah masuk log. Pesan/konteks melewati sanitasi backend-hardening
// ditambah redaksi URL bertoken, JWT, dan email di modul ini
// (redactString/redactValue).

import { recordError } from '../../../packages/shared/src/backend-hardening.js';

export const REQUEST_ID_HEADER = 'x-request-id';
export const LOG_LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
export const DEFAULT_ERROR_RETENTION_DAYS = 90;

const SAFE_REQUEST_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{7,127}$/;
const MAX_STACK_CHARS = 2000;

// ------------------------------------------------------------------ redaksi

// Redaksi tambahan di atas sanitizeErrorMessage: kredensial di URL/query,
// JWT, dan email (domain dipertahankan untuk debugging deliverability).
export function redactString(value) {
  // Setara sanitizeErrorMessage (backend-hardening) tetapi nilai
  // key=value dibatasi tidak melewati '&', supaya parameter query
  // berikutnya tidak ikut tertelan redaksi.
  return String(value ?? '')
    .replace(/([?&](?:token|code|secret|password|api[_-]?key|access_token|refresh_token|signature|auth)=)[^&\s"']+/gi, '$1[redacted]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/\b(password|token|secret|api[_-]?key)\s*[:=]\s*[^\s&"']+/gi, '$1=[redacted]')
    .replace(/\bbk_[a-f0-9]{32,}\b/gi, '[redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[jwt-redacted]')
    .replace(/\b[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g, '***@$1')
    .slice(0, 1000);
}

const SENSITIVE_KEY = /pass(word)?|token|secret|authorization|cookie|api[_-]?key|key[_-]?hash|credential|private[_-]?key|session/i;

// Redaksi rekursif konteks log: kunci sensitif -> '[redacted]', string
// lewat redactString, kedalaman/array/panjang dibatasi, sirkular aman.
// (recordError di backend-hardening menyanitasi lagi saat menulis D1.)
export function redactValue(value, depth = 0, seen = new WeakSet()) {
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === 'string') return redactString(value).slice(0, 500);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object') return String(value).slice(0, 500);
  if (seen.has(value)) return '[circular]';
  if (depth >= 4) return '[truncated]';
  seen.add(value);
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redactValue(v, depth + 1, seen));
  const out = {};
  for (const [k, v] of Object.entries(value).slice(0, 50)) {
    out[k] = SENSITIVE_KEY.test(k) ? '[redacted]' : redactValue(v, depth + 1, seen);
  }
  return out;
}

// --------------------------------------------------------------- request-id

export function createRequestId(generate = () => crypto.randomUUID()) {
  return generate();
}

// Terima x-request-id dari klien/proxy hanya bila bentuknya aman (anti log
// injection + anti ID raksasa); selain itu buat baru. cf-ray dipakai sebagai
// cadangan karena unik per request di Cloudflare.
export function resolveRequestId(request, { generate } = {}) {
  const incoming = request?.headers?.get?.(REQUEST_ID_HEADER);
  if (incoming && SAFE_REQUEST_ID.test(incoming)) return incoming;
  const ray = request?.headers?.get?.('cf-ray');
  if (ray && SAFE_REQUEST_ID.test(ray)) return ray;
  return createRequestId(generate);
}

// ------------------------------------------------------------- route & error

// Normalisasi path untuk pengelompokan error: buang query, ganti segmen
// ID (uuid/angka/token panjang) dengan :id. '/v1/posts/123?token=x'
// -> '/v1/posts/:id'. Path pendek yang bermakna dipertahankan.
export function normalizeRoute(input) {
  let path = String(input ?? '/');
  // Label non-HTTP (mis. 'cron:runDueDeliveries') dipertahankan apa adanya.
  if (/^[a-z][a-z0-9_-]*:[A-Za-z0-9._-]+$/i.test(path)) return redactString(path).slice(0, 120);
  let rawDecoded = path;
  try { rawDecoded = decodeURIComponent(path); } catch { /* biarkan */ }
  if (/^\/+connect\//i.test(rawDecoded)) return '/connect/:token';
  try { path = new URL(path, 'https://observability.invalid').pathname; } catch { /* pakai apa adanya */ }
  path = path.split('?')[0] || '/';
  if (path.startsWith('/connect/')) return '/connect/:token';
  const segments = path.split('/').map((seg) => {
    if (!seg) return seg;
    let decoded = seg;
    try { decoded = decodeURIComponent(seg); } catch { /* biarkan */ }
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(decoded)) return ':id';
    if (/^\d+$/.test(decoded)) return ':id';
    if (/^[A-Za-z0-9_-]{24,}$/.test(decoded) && /\d/.test(decoded)) return ':id';
    return redactString(decoded).slice(0, 80);
  });
  return segments.join('/') || '/';
}

function safeCode(err, status) {
  const raw = String(err?.code || '').trim().toLowerCase();
  if (/^[a-z][a-z0-9_]{0,63}$/.test(raw)) return raw;
  return status >= 500 ? 'internal_error' : 'request_failed';
}

// Klasifikasi error untuk respons + log. Pesan 5xx tidak pernah diekspos ke
// klien (bisa memuat detail DB/platform/secret); pesan 4xx diekspos setelah
// redaksi karena memang ditujukan untuk pengguna.
export function classifyError(err) {
  const rawStatus = Number(err?.status ?? err?.statusCode);
  const status = Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus <= 599
    ? rawStatus : 500;
  const code = safeCode(err, status);
  const retryable = status === 408 || status === 429 || status >= 500
    || err?.retryable === true;
  const message = redactString(err?.message || 'Error tanpa pesan');
  return {
    status,
    code,
    retryable,
    expose: status < 500,
    message,
    publicMessage: status < 500
      ? message
      : 'Terjadi kesalahan di server. Coba lagi; bila berlanjut, sampaikan kode permintaan (request_id) ke admin.',
  };
}

// Sidik jari stabil untuk mengelompokkan error yang sama (alert per
// fingerprint, bukan per pesan mentah). Angka/ID di pesan dinormalisasi.
export function fingerprintError(err, route) {
  const { code, message } = classifyError(err);
  const normalized = message.toLowerCase()
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g, ':id')
    .replace(/\d+/g, '#')
    .slice(0, 300);
  const input = `${code}|${normalizeRoute(route || '/')}|${normalized}`;
  let hash = 0x811c9dc5; // FNV-1a 32-bit, cukup untuk pengelompokan
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

// ------------------------------------------------------------------ logging

export function configuredLogLevel(env = {}) {
  const raw = String(env.LOG_LEVEL || 'info').toLowerCase();
  return raw in LOG_LEVELS ? raw : 'info';
}

export function observabilityStatus(env = {}) {
  return {
    log_level: configuredLogLevel(env),
    d1_error_recording: String(env.OBSERVABILITY_D1_ERRORS || '').toLowerCase() !== 'off',
    error_retention_days: retentionDays(env),
    service_version: String(env.SERVICE_VERSION || '0.1.0'),
  };
}

function retentionDays(env = {}, override) {
  const raw = Number(override ?? env.ERROR_LOG_RETENTION_DAYS);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_ERROR_RETENTION_DAYS;
  return Math.max(7, Math.min(3650, Math.floor(raw)));
}

export function buildLogEvent({
  level = 'info',
  event,
  request = null,
  requestId = null,
  route = null,
  method = null,
  status = null,
  durationMs = null,
  error = null,
  context = null,
  env = {},
  now = Date.now(),
} = {}) {
  const out = {
    ts: new Date(now).toISOString(),
    level: level in LOG_LEVELS ? level : 'info',
    event: String(event || 'log').slice(0, 80),
    service: 'bereskonten-api',
    version: String(env.SERVICE_VERSION || '0.1.0'),
  };
  if (requestId) out.request_id = String(requestId).slice(0, 128);
  const rawRoute = route || (request ? safePathname(request) : null);
  if (rawRoute) out.route = normalizeRoute(rawRoute);
  const rawMethod = method || request?.method;
  if (rawMethod) out.method = String(rawMethod).toUpperCase().slice(0, 10);
  if (status != null && Number.isFinite(Number(status))) out.status = Number(status);
  if (durationMs != null && Number.isFinite(Number(durationMs))) {
    out.duration_ms = Math.max(0, Math.round(Number(durationMs)));
  }
  if (error) {
    const classified = classifyError(error);
    out.error = {
      code: classified.code,
      message: classified.message,
      name: String(error?.name || 'Error').slice(0, 80),
      fingerprint: fingerprintError(error, out.route || '/'),
    };
    if (error?.stack) out.error.stack = redactString(error.stack).slice(0, MAX_STACK_CHARS);
  }
  if (context != null) out.context = redactValue(context);
  return out;
}

function safePathname(request) {
  try { return new URL(request.url).pathname; } catch { return null; }
}

// Tulis satu event JSON satu baris ke konsol (Workers Logs). Tidak pernah
// melempar: kegagalan logging tidak boleh menjatuhkan request. Mengembalikan
// event yang ditulis, atau null bila tersaring level / sink gagal.
export function logEvent(env = {}, fields = {}, { sink = console } = {}) {
  try {
    const event = buildLogEvent({ ...fields, env });
    if (LOG_LEVELS[event.level] < LOG_LEVELS[configuredLogLevel(env)]) return null;
    const line = JSON.stringify(event);
    if (event.level === 'error') sink.error(line);
    else if (event.level === 'warn') sink.warn(line);
    else sink.log(line);
    return event;
  } catch {
    return null;
  }
}

export function createLogger(env = {}, { sink = console, base = {} } = {}) {
  const write = (level) => (event, fields = {}) => logEvent(env, {
    ...base, ...fields, level, event,
    context: { ...(base.context || {}), ...(fields.context || {}) },
  }, { sink });
  return {
    debug: write('debug'),
    info: write('info'),
    warn: write('warn'),
    error: write('error'),
    child(extra = {}) {
      return createLogger(env, {
        sink,
        base: { ...base, ...extra, context: { ...(base.context || {}), ...(extra.context || {}) } },
      });
    },
  };
}

// ------------------------------------------------------- pencatatan error D1

// Catat error ke konsol (terstruktur) + D1 error_logs. Tidak pernah
// melempar. userId/workspaceId opsional: tanpa userId baris tetap tercatat
// (listErrorLogs tanpa userId = tampilan admin; dengan userId = milik user
// itu saja, jadi error sistem tanpa user tidak bocor ke user lain).
export async function recordObservedError(env = {}, {
  error,
  request = null,
  requestId = null,
  route = null,
  method = null,
  status = null,
  durationMs = null,
  userId = null,
  workspaceId = null,
  context = null,
  event = 'request_failed',
} = {}, { sink = console, record = recordError } = {}) {
  const classified = classifyError(error);
  const finalStatus = status ?? classified.status;
  const finalRoute = normalizeRoute(route || (request ? safePathname(request) : '/'));
  const fingerprint = fingerprintError(error, finalRoute);
  const logged = logEvent(env, {
    level: finalStatus >= 500 ? 'error' : 'warn',
    event,
    request,
    requestId,
    route: finalRoute,
    method,
    status: finalStatus,
    durationMs,
    error,
    context,
  }, { sink });

  let recorded = false;
  if (env?.DB && String(env.OBSERVABILITY_D1_ERRORS || '').toLowerCase() !== 'off') {
    try {
      const row = await record(env, {
        user_id: userId || null,
        workspace_id: workspaceId || null,
        route: finalRoute,
        method: method || request?.method || null,
        status: finalStatus,
        code: classified.code,
        message: classified.message,
        context: redactValue({
          ...(context && typeof context === 'object' ? context : {}),
          request_id: requestId || null,
          fingerprint,
          duration_ms: durationMs ?? null,
          error_name: String(error?.name || 'Error').slice(0, 80),
        }),
      });
      recorded = Boolean(row);
    } catch {
      recorded = false; // recordError bawaan sudah menelan; jaga-jaga saja
    }
  }
  return { request_id: requestId, fingerprint, status: finalStatus, code: classified.code, logged: Boolean(logged), recorded };
}

// ------------------------------------------------------------ wrapper fetch

function withRequestIdHeader(response, requestId) {
  try {
    const headers = new Headers(response.headers);
    if (!headers.has(REQUEST_ID_HEADER)) headers.set(REQUEST_ID_HEADER, requestId);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch {
    return response;
  }
}

// Bungkus handler fetch (request, env, ctx) -> Response.
// - request-id dari klien (bila aman) atau baru; selalu di header respons.
// - request selesai dicatat: info (<400), warn (4xx), error (5xx).
// - handler melempar -> dicatat + respons 500 generik berisi request_id,
//   tanpa err.message mentah.
// recordMode: 'throw' (default, hanya exception yang masuk D1),
// '5xx' (juga respons 5xx dari handler), 'none' (konsol saja).
// getUserId(request, env) opsional untuk mengaitkan error ke user.
export function withObservability(handler, {
  sink = console,
  record = recordError,
  recordMode = 'throw',
  getUserId = null,
  now = () => Date.now(),
  generateRequestId = undefined,
} = {}) {
  return async function observedFetch(request, env = {}, ctx = null) {
    const started = now();
    const requestId = resolveRequestId(request, { generate: generateRequestId });
    const route = safePathname(request) || '/';
    const defer = (promise) => {
      if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(promise);
      else return promise;
      return null;
    };
    try {
      const response = await handler(request, env, ctx);
      const durationMs = now() - started;
      const status = response?.status ?? 500;
      if (status >= 500 && recordMode === '5xx') {
        const pending = recordObservedError(env, {
          error: Object.assign(new Error(`Handler menjawab HTTP ${status}`), { status }),
          request, requestId, route, durationMs,
          userId: await safeUserId(getUserId, request, env),
          event: 'request_server_error',
        }, { sink, record });
        await defer(pending);
      } else {
        logEvent(env, {
          level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
          event: 'request_completed',
          request, requestId, route, status, durationMs,
        }, { sink });
      }
      return withRequestIdHeader(response, requestId);
    } catch (err) {
      const sensitive = /^\/(?:auth|account|connect|dashboard|invite|login|register|verify-email|check-email|reset-password|forgot-password|welcome|demo|media|l|v1|mcp|webhooks|admin)(?:\/|$)/.test(route);
      const rawStatus = Number(err?.status ?? err?.statusCode);
      const safeError = sensitive && !(rawStatus >= 400 && rawStatus < 500)
        ? Object.assign(new Error('Permintaan gagal diproses'), {status:rawStatus})
        : err;
      const classified = classifyError(safeError);
      const pending = recordObservedError(env, {
        error: safeError,
        request, requestId, route,
        status: classified.status,
        durationMs: now() - started,
        userId: await safeUserId(getUserId, request, env),
        event: 'request_failed',
      }, { sink, record: recordMode === 'none' ? async () => null : record });
      await defer(pending);
      return new Response(JSON.stringify({
        error: {
          code: classified.code,
          message: classified.publicMessage,
          request_id: requestId,
        },
      }), {
        status: classified.status,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          [REQUEST_ID_HEADER]: requestId,
        },
      });
    }
  };
}

async function safeUserId(getUserId, request, env) {
  if (typeof getUserId !== 'function') return null;
  try { return (await getUserId(request, env)) || null; } catch { return null; }
}

// ------------------------------------------------------------- wrapper cron

// Jalankan tugas cron terjadwal dengan log mulai/selesai/gagal + pencatatan
// D1 saat gagal. Default melempar ulang setelah dicatat supaya kegagalan
// terlihat sebagai invocation gagal di Cloudflare, bukan sukses palsu.
export async function observeScheduled(name, fn, env = {}, {
  sink = console,
  record = recordError,
  rethrow = true,
  now = () => Date.now(),
} = {}) {
  const started = now();
  const task = String(name || 'scheduled').slice(0, 80);
  try {
    const result = await fn();
    logEvent(env, {
      level: 'info', event: 'scheduled_completed',
      route: `cron:${task}`, durationMs: now() - started,
    }, { sink });
    return result;
  } catch (err) {
    await recordObservedError(env, {
      error: err,
      route: `cron:${task}`,
      method: 'CRON',
      durationMs: now() - started,
      event: 'scheduled_failed',
      context: { task },
    }, { sink, record });
    if (rethrow) throw err;
    return null;
  }
}

// ------------------------------------------------- ringkasan & retensi D1

async function errorLogTableExists(env) {
  if (!env?.DB) return false;
  try {
    const row = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'error_logs'",
    ).first();
    return Boolean(row);
  } catch {
    return false;
  }
}

// Ringkasan monitoring untuk admin/health: hitungan per kode/route/status
// dalam jendela waktu, TANPA pesan error (menghindari PII di dashboard).
// Tabel belum ada -> ringkasan kosong, bukan error (read-only, tidak
// membuat tabel).
export async function errorSummary(env = {}, { sinceHours = 24, topLimit = 10, now = Date.now() } = {}) {
  const hours = Math.max(1, Math.min(24 * 90, Number(sinceHours) || 24));
  const limit = Math.max(1, Math.min(50, Number(topLimit) || 10));
  const since = new Date(now - hours * 3600_000).toISOString();
  const empty = {
    since, since_hours: hours, total: 0, server_errors: 0,
    by_code: [], by_route: [], latest_at: null,
  };
  if (!(await errorLogTableExists(env))) return empty;
  const totalRow = await env.DB.prepare(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN status >= 500 THEN 1 ELSE 0 END) AS server_errors,
            MAX(created_at) AS latest_at
       FROM error_logs WHERE created_at >= ?`,
  ).bind(since).first();
  const byCode = await env.DB.prepare(
    `SELECT COALESCE(code, 'unknown') AS code, COUNT(*) AS n
       FROM error_logs WHERE created_at >= ?
      GROUP BY code ORDER BY n DESC LIMIT ?`,
  ).bind(since, limit).all();
  const byRoute = await env.DB.prepare(
    `SELECT COALESCE(route, 'unknown') AS route, COUNT(*) AS n
       FROM error_logs WHERE created_at >= ?
      GROUP BY route ORDER BY n DESC LIMIT ?`,
  ).bind(since, limit).all();
  return {
    since,
    since_hours: hours,
    total: Number(totalRow?.total || 0),
    server_errors: Number(totalRow?.server_errors || 0),
    by_code: (byCode.results || []).map((r) => ({ code: r.code, count: Number(r.n) })),
    by_route: (byRoute.results || []).map((r) => ({ route: r.route, count: Number(r.n) })),
    latest_at: totalRow?.latest_at || null,
  };
}

// Hapus log error lebih tua dari retensi. Aman dipanggil berkala (cron);
// tabel belum ada -> 0 terhapus. Retensi minimum 7 hari supaya salah
// konfigurasi tidak menghapus bukti insiden yang masih segar.
export async function pruneErrorLogs(env = {}, { retentionDays: override, now = Date.now() } = {}) {
  const days = retentionDays(env, override);
  if (!(await errorLogTableExists(env))) return { deleted: 0, retention_days: days };
  const cutoff = new Date(now - days * 24 * 3600_000).toISOString();
  const result = await env.DB.prepare(
    // Bound cleanup per minute even after a long outage. Keep the original cutoff.
    'DELETE FROM error_logs WHERE id IN (SELECT id FROM error_logs WHERE created_at < ? ORDER BY created_at LIMIT 500)',
  ).bind(cutoff).run();
  return { deleted: Number(result?.meta?.changes || 0), retention_days: days, cutoff };
}

// ---------------------------------------------------------- alert threshold
//
// Ambang alert error server (status >= 500) dalam jendela bergulir.
// Konfigurasi env opsional (bukan secret kecuali URL webhook):
//   ERROR_ALERT_THRESHOLD        jumlah 5xx pemicu alert (default 10)
//   ERROR_ALERT_WINDOW_MINUTES   jendela hitung (default 60)
//   ERROR_ALERT_COOLDOWN_MINUTES jeda minimum antar alert (default 60)
//   ERROR_ALERT_WEBHOOK_URL      tujuan POST JSON alert (secret; tidak
//                                pernah diekspos di readiness/log)
// Payload alert hanya agregat dan waktu. Kode/route eksternal null, tanpa pesan error,
// tanpa user, tanpa PII. Tanpa webhook, alert hanya dicatat sebagai log
// terstruktur level error (event error_alert) untuk Workers Logs.

export function alertConfig(env = {}) {
  const num = (raw, fallback, min, max) => {
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.max(min, Math.min(max, Math.floor(n))) : fallback;
  };
  return {
    threshold: num(env.ERROR_ALERT_THRESHOLD, 10, 1, 100000),
    window_minutes: num(env.ERROR_ALERT_WINDOW_MINUTES, 60, 1, 10080),
    cooldown_minutes: num(env.ERROR_ALERT_COOLDOWN_MINUTES, 60, 1, 10080),
    webhook_configured: Boolean(env.ERROR_ALERT_WEBHOOK_URL),
  };
}

// Detail readiness aman untuk /health/ready: boolean + angka konfigurasi
// saja, tidak ada nilai secret/URL.
export function observabilityReadiness(env = {}) {
  return { ...observabilityStatus(env), alert: alertConfig(env) };
}

// The protected admin snapshot needs the same window, without route/code details.
export async function alertWindow(env,now,config=alertConfig(env)) {
  const since=new Date(now-config.window_minutes*60000).toISOString();
  const row=await env.DB.prepare(
    `SELECT COUNT(*) AS n, MAX(created_at) AS latest_at FROM error_logs
      WHERE created_at >= ? AND status >= 500`,
  ).bind(since).first();
  if (!Number.isSafeInteger(row?.n)) throw new Error('Alert window unavailable');
  const latest=Date.parse(row.latest_at);
  return {since,count:row.n,latest_at:Number.isFinite(latest)?new Date(latest).toISOString():null,alert:row.n>=config.threshold};
}

export async function evaluateErrorAlert(env = {}, { now = Date.now() } = {}) {
  const cfg = alertConfig(env);
  const since = new Date(now - cfg.window_minutes * 60_000).toISOString();
  const base = { alert: false, count: 0, ...cfg, since, latest_at: null, top_code: null, top_route: null };
  if (!(await errorLogTableExists(env))) return {...base,unavailable:true};
  const out = { ...base,...await alertWindow(env,now,cfg) };
  const count=out.count;
  if (count > 0) {
    const top = await env.DB.prepare(
      `SELECT COALESCE(code,'unknown') AS code, COALESCE(route,'unknown') AS route, COUNT(*) AS n
         FROM error_logs WHERE created_at >= ? AND status >= 500
        GROUP BY code, route ORDER BY n DESC LIMIT 1`,
    ).bind(since).first();
    if (top) { out.top_code = top.code; out.top_route = normalizeRoute(top.route); }
  }
  return out;
}

async function ensureAlertState(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS error_alert_state (
       id INTEGER PRIMARY KEY CHECK (id = 1), last_alert_at TEXT)`,
  ).run();
}

// Evaluasi + kirim alert bila ambang terlampaui dan cooldown lewat.
// Tidak pernah melempar. Mengembalikan status evaluasi + sent/skipped.
export async function maybeSendErrorAlert(env = {}, {
  now = Date.now(), sink = console, fetchImpl = globalThis.fetch,
} = {}) {
  const evaluation = await evaluateErrorAlert(env, { now }).catch(() => null);
  if (!evaluation) return { alert: false, sent: false, skipped: 'evaluation_failed' };
  if (evaluation.unavailable || !observabilityStatus(env).d1_error_recording)
    return {...evaluation,sent:false,skipped:'no_data'};
  return notifyIncident(env,'error',evaluation,{now,sink,fetchImpl});
}

// A compare-and-set protects concurrent evaluators. A resolved edge can only
// follow a recorded open edge. The slot describes an attempt, never receipt.
export async function notifyIncident(env,kind,evaluation,{
  now=Date.now(),sink=console,fetchImpl=globalThis.fetch
}={}) {
  if (!['error','cron','deliveries','hooks','automation','reconcile'].includes(kind)) throw new Error('Unknown signal');
  const active=evaluation.alert?1:0;
  const stamp=new Date(now).toISOString();
  const past=now-evaluation.cooldown_minutes*60000;
  try {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS operations_incidents(
      kind TEXT PRIMARY KEY, active INTEGER NOT NULL, sampled INTEGER NOT NULL, notified INTEGER NOT NULL)`).run();
    if (kind==='error') {
      await ensureAlertState(env);
      // Carry forward the previous release's cooldown without fabricating an open incident.
      const legacy=await env.DB.prepare('SELECT last_alert_at FROM error_alert_state WHERE id=1').first();
      if (active && Date.parse(legacy?.last_alert_at)>past &&
          !await env.DB.prepare("SELECT 1 FROM operations_incidents WHERE kind='error'").first())
        return {...evaluation,sent:false,skipped:'cooldown'};
    }
    const previous=await env.DB.prepare('SELECT active,sampled,notified FROM operations_incidents WHERE kind=?').bind(kind).first();
    const shouldSend=previous ? (active ? (!previous.notified || previous.notified<=past) : previous.active!==active) : !!active;
    const slot=await env.DB.prepare(`INSERT INTO operations_incidents(kind,active,sampled,notified)
      VALUES (?,?,?,?) ON CONFLICT(kind) DO UPDATE SET active=excluded.active,
      sampled=excluded.sampled,notified=excluded.notified
      WHERE operations_incidents.sampled=? AND (operations_incidents.sampled<excluded.sampled
        OR (operations_incidents.sampled=excluded.sampled AND operations_incidents.active<>excluded.active))`)
      .bind(kind,active,now,shouldSend?now:previous?.notified??0,previous?.sampled??-1).run();
    if (!shouldSend || slot.meta?.changes!==1)
      return {...evaluation,sent:false,skipped:active?'cooldown':'below_threshold'};
    if (kind==='error' && active) await env.DB.prepare(`INSERT INTO error_alert_state(id,last_alert_at) VALUES(1,?)
      ON CONFLICT(id) DO UPDATE SET last_alert_at=excluded.last_alert_at WHERE last_alert_at IS NULL OR last_alert_at<excluded.last_alert_at`)
      .bind(stamp).run();
  } catch {
    return { ...evaluation, sent: false, skipped: 'state_failed' };
  }
  const payload = {
    event: kind+(active?'_alert':'_resolved'), service: 'bereskonten-api',
    observed_at:stamp,count:evaluation.count,threshold:evaluation.threshold,
    ...(evaluation.partial?{partial:true}:{}),
    window_minutes: evaluation.window_minutes, since: evaluation.since,
    latest_at: evaluation.latest_at,
    // Keep the payload keys without shipping paths or provider-generated labels.
    top_code: null, top_route: null,
  };
  logEvent(env,{level:active?'error':'info',event:payload.event,context:payload},{sink});
  if (!evaluation.webhook_configured || typeof fetchImpl !== 'function') {
    return { ...evaluation, sent: false, skipped: 'webhook_not_configured' };
  }
  try {
    const res = await fetchImpl(env.ERROR_ALERT_WEBHOOK_URL, {
      method: 'POST', redirect:'manual', signal:AbortSignal.timeout(5000),
      headers: { 'content-type':'application/json','Idempotency-Key':kind+'-'+now },
      body: JSON.stringify(payload),
    });
    res?.body?.cancel?.()?.catch(()=>{});
    return { ...evaluation, sent: Boolean(res?.ok), skipped: res?.ok ? null : 'webhook_rejected' };
  } catch {
    return { ...evaluation, sent: false, skipped: 'webhook_failed' };
  }
}
