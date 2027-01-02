// Header keamanan + CORS BeresKonten. CSP mengizinkan inline style/script
// yang memang dipakai server-rendered UI saat ini, tetapi mengunci sumber
// eksternal, framing, object, dan base URI. Ketatkan unsafe-inline hanya
// setelah UI memakai nonce/hash.
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https:",
  "frame-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https:",
  "object-src 'none'",
  "worker-src 'self' blob:",
].join('; ');

const DEFAULT_ORIGINS = [
  'https://bereskonten.pages.dev',
  'https://bereskonten-api.devnoca.workers.dev',
];

// Host yang boleh dipercaya dari x-forwarded-host (proxy Pages -> Worker).
// Header itu bisa dipalsukan siapa pun yang memanggil Worker langsung,
// jadi nilai di luar allowlist ini TIDAK pernah dipakai untuk link
// email/OAuth, CSRF, atau CORS.
export const TRUSTED_HOSTS = new Set([
  'bereskonten.pages.dev',
  'bereskonten-api.devnoca.workers.dev',
]);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function isTrustedHost(host) {
  if (!host) return false;
  const h = String(host).trim().toLowerCase();
  if (TRUSTED_HOSTS.has(h)) return true;
  // localhost boleh dengan port berapa pun (dev lokal).
  const m = h.match(/^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/);
  return Boolean(m);
}
function isLocalHost(host) {
  return LOCAL_HOSTS.has(String(host || '').trim().toLowerCase().replace(/:\d{1,5}$/, ''));
}
// Host efektif yang aman: x-forwarded-host hanya bila allowlist; selain
// itu host URL request sendiri bila allowlist/localhost; selain itu
// fallback domain publik resmi (link tidak pernah menunjuk host asing).
export function trustedHost(request, url) {
  const forwarded = request?.headers?.get?.('x-forwarded-host');
  if (isTrustedHost(forwarded)) return String(forwarded).trim().toLowerCase();
  const own = url?.host || (() => { try { return new URL(request.url).host; } catch { return ''; } })();
  if (isTrustedHost(own)) return String(own).toLowerCase();
  return 'bereskonten.pages.dev';
}
export function trustedOrigin(request, url) {
  const host = trustedHost(request, url);
  return `${isLocalHost(host) ? 'http' : 'https'}://${host}`;
}

export function allowedCorsOrigin(request, env = {}) {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  const configured = String(env.CORS_ALLOWED_ORIGINS || '')
    .split(',').map((v) => v.trim()).filter(Boolean);
  const allowed = new Set([...DEFAULT_ORIGINS, ...configured]);
  try {
    const url = new URL(request.url);
    // x-forwarded-host hanya dipercaya bila dalam allowlist; origin URL
    // sendiri hanya bila host-nya tepercaya/localhost.
    allowed.add(trustedOrigin(request, url));
  } catch { /* abaikan URL tak valid */ }
  return allowed.has(origin) ? origin : null;
}

export function isCorsPath(path) {
  return path.startsWith('/v1/') || path === '/mcp' || path === '/health' || path === '/health/ready';
}

export function corsPreflight(request, env = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '') || '/';
  if (request.method !== 'OPTIONS' || !isCorsPath(path)) return null;
  const origin = allowedCorsOrigin(request, env);
  if (!origin) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
      'access-control-allow-headers': 'authorization, content-type, idempotency-key, x-csrf-token',
      'access-control-max-age': '600',
      vary: 'Origin',
    },
  });
}

export function withSecurityHeaders(request, response, env = {}) {
  const headers = new Headers(response.headers);
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '') || '/';
  const forwardedProto = request.headers.get('x-forwarded-proto');
  const https = url.protocol === 'https:'
    || (forwardedProto === 'https' && isTrustedHost(request.headers.get('x-forwarded-host')));
  headers.set('content-security-policy', CONTENT_SECURITY_POLICY);
  headers.set('x-content-type-options', 'nosniff');
  headers.set('x-frame-options', 'DENY');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  headers.set('cross-origin-opener-policy', 'same-origin');
  if (https) headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  if (isCorsPath(path)) {
    const origin = allowedCorsOrigin(request, env);
    if (origin) {
      headers.set('access-control-allow-origin', origin);
      headers.set('access-control-expose-headers', 'retry-after, x-ratelimit-limit, x-ratelimit-remaining');
      const vary = headers.get('vary');
      headers.set('vary', vary ? `${vary}, Origin` : 'Origin');
    } else {
      headers.delete('access-control-allow-origin');
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// ------------------------------------------------------------------ SSRF
// URL yang disimpan/diberikan user dan kelak diambil server (media_url)
// wajib HTTPS publik: tanpa kredensial, bukan localhost/domain internal,
// dan bukan literal IP privat/reserved (IPv4 maupun IPv6, termasuk
// IPv4-mapped). Domain publik yang DNS-nya menunjuk IP privat tidak bisa
// diperiksa dari Workers (tidak ada resolusi DNS mentah); redirect tetap
// divalidasi ulang per hop oleh fetchPublicHttps di bawah.
function isPrivateIpv4(host) {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if ([a, b, c, Number(m[4])].some((n) => n > 255)) return true;
  return a === 0 || a === 10 || a === 127 || a >= 240
    || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
    || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127)
    || (a === 198 && (b === 18 || b === 19)) || (a >= 224 && a <= 239)
    || (a === 192 && b === 0 && c === 0) || (a === 192 && b === 0 && c === 2)
    || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113);
}
function parseIpv6Groups(text) {
  let s = String(text || '').toLowerCase();
  const v4 = s.match(/(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4) {
    const p = v4[1].split('.').map(Number);
    if (p.some((n) => n > 255)) return null;
    s = s.slice(0, v4.index) + ((p[0] << 8) | p[1]).toString(16) + ':' + ((p[2] << 8) | p[3]).toString(16);
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const parse = (part) => part === '' ? [] : part.split(':').map((g) => /^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN);
  const left = parse(halves[0]);
  const right = halves.length === 2 ? parse(halves[1]) : [];
  if ([...left, ...right].some((n) => Number.isNaN(n))) return null;
  if (halves.length === 1) return left.length === 8 ? left : null;
  if (left.length + right.length > 7) return null;
  return [...left, ...Array(8 - left.length - right.length).fill(0), ...right];
}
function isPrivateIpv6(groups) {
  const g = groups;
  if (g.every((x) => x === 0)) return true;
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true;
  if ((g[0] & 0xfe00) === 0xfc00) return true;
  if ((g[0] & 0xffc0) === 0xfe80) return true;
  if ((g[0] & 0xff00) === 0xff00) return true;
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true;
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
    return isPrivateIpv4(`${g[6] >> 8}.${g[6] & 0xff}.${g[7] >> 8}.${g[7] & 0xff}`);
  }
  return false;
}
export function isPrivateOrLocalHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host) return true;
  if (host.startsWith('[') && host.endsWith(']')) {
    const groups = parseIpv6Groups(host.slice(1, -1));
    return !groups || isPrivateIpv6(groups);
  }
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')
    || host.endsWith('.internal') || host.endsWith('.home.arpa')) return true;
  // Hostname satu label (mis. "metadata") bukan domain publik.
  if (!host.includes('.') && !/^\d+$/.test(host)) return true;
  // Literal IPv4 non-kanonis (desimal/oktal/hex) dinormalisasi URL parser
  // menjadi dotted-quad, jadi cukup periksa bentuk kanonis + angka murni.
  if (/^\d+$/.test(host)) return true;
  return isPrivateIpv4(host);
}
export function validatePublicHttpsUrl(value, field = 'url') {
  let url;
  try { url = new URL(String(value || '').trim()); } catch {
    throw Object.assign(new Error(`${field} wajib URL https lengkap`), { code: `invalid_${field}`, status: 400 });
  }
  if (url.protocol !== 'https:' || url.username || url.password || isPrivateOrLocalHost(url.hostname)) {
    throw Object.assign(
      new Error(`${field} wajib URL https publik tanpa kredensial dan bukan host lokal/privat`),
      { code: `invalid_${field}`, status: 400 });
  }
  return url;
}
// Fetch URL dari user dengan redirect manual: setiap hop divalidasi ulang
// agar redirect ke alamat privat/metadata tidak diikuti. Timeout total.
export async function fetchPublicHttps(value, {
  field = 'media_url', timeoutMs = 30000, maxRedirects = 3, fetchImpl = fetch, headers,
} = {}) {
  let url = validatePublicHttpsUrl(value, field);
  for (let hop = 0; ; hop++) {
    const res = await fetchImpl(url.toString(), {
      redirect: 'manual',
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (![301, 302, 303, 307, 308].includes(res.status)) return res;
    const location = res.headers.get('location');
    if (!location || hop >= maxRedirects) {
      throw Object.assign(new Error(`${field} mengalihkan terlalu sering`), { code: `invalid_${field}`, status: 400 });
    }
    url = validatePublicHttpsUrl(new URL(location, url).toString(), field);
  }
}

// ------------------------------------------------------------ batas body
// Batas per jenis route. JSON/form biasa 1 MiB, CSV impor 5 MiB, webhook
// 256 KiB, unggah media multipart mengikuti batas file terbesar (500 MiB
// video + overhead) tetapi hanya untuk route media.
export function requestBodyLimit(request) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '') || '/';
  const type = request.headers.get('content-type') || '';
  if ((path === '/v1/media' || path === '/v1/media/upload') && type.includes('multipart/form-data')) return 501 * 1024 * 1024;
  if (path === '/v1/posts/import-csv') return 5 * 1024 * 1024;
  if (path.startsWith('/webhooks/')) return 256 * 1024;
  return 1024 * 1024;
}
// Baca body secara streaming dengan cap keras (content-length palsu/kosong
// tidak bisa melewati), lalu bangun ulang Request untuk handler. Multipart
// media diteruskan sebagai stream bercap tanpa menampung seluruh file di
// memori. Mengembalikan { request } atau { response } 413.
export async function enforceRequestBodyLimit(request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method) || !request.body) return { request };
  const limit = requestBodyLimit(request);
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) {
    return { response: bodyTooLarge(limit) };
  }
  const type = request.headers.get('content-type') || '';
  if (type.includes('multipart/form-data') && limit > 1024 * 1024) {
    let seen = 0;
    const counter = new TransformStream({
      transform(chunk, controller) {
        seen += chunk.byteLength;
        if (seen > limit) throw Object.assign(new Error('body_too_large'), { status: 413, code: 'body_too_large' });
        controller.enqueue(chunk);
      },
    });
    const headers = new Headers(request.headers);
    headers.delete('content-length');
    return {
      request: new Request(request.url, {
        method: request.method, headers, body: request.body.pipeThrough(counter), duplex: 'half',
      }),
    };
  }
  const reader = request.body.getReader();
  const chunks = [];
  let seen = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    seen += value.byteLength;
    if (seen > limit) {
      await reader.cancel().catch(() => {});
      return { response: bodyTooLarge(limit) };
    }
    chunks.push(value);
  }
  const body = new Uint8Array(seen);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  const headers = new Headers(request.headers);
  headers.set('content-length', String(seen));
  return { request: new Request(request.url, { method: request.method, headers, body }) };
}
function bodyTooLarge(limit) {
  return new Response(JSON.stringify({
    ok: false,
    error: { code: 'body_too_large', message: `Body permintaan melebihi batas ${limit} byte` },
  }), { status: 413, headers: { 'content-type': 'application/json; charset=utf-8' } });
}
