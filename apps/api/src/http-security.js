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
