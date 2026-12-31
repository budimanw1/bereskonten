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

export function allowedCorsOrigin(request, env = {}) {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  const configured = String(env.CORS_ALLOWED_ORIGINS || '')
    .split(',').map((v) => v.trim()).filter(Boolean);
  const allowed = new Set([...DEFAULT_ORIGINS, ...configured]);
  try {
    const url = new URL(request.url);
    const forwarded = request.headers.get('x-forwarded-host');
    if (forwarded) allowed.add(`https://${forwarded}`);
    allowed.add(url.origin);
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
  const https = url.protocol === 'https:' || forwardedProto === 'https'
    || Boolean(request.headers.get('x-forwarded-host'));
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
