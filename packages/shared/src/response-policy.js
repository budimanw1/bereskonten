// Applied after observability and again at the Pages proxy boundary.
// Only public documents and deliberately cacheable assets can opt out.
export function privateByDefault(request, response) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '') || '/';
  const headers = response.headers;
  const publicDoc = ['/', '/index.html', '/terms', '/privacy', '/docs-old', '/docs',
    '/robots.txt', '/sitemap.xml', '/manifest.webmanifest'].includes(path) || path.startsWith('/docs/');
  const asset = /^\/(?:media\/|bereskonten-|favicon[.]|apple-touch-icon[.]|logo[.]|og-image[.]|icon-(?:192|512)[.])/.test(path)
    && /^public\b/i.test(headers.get('cache-control') || '');
  if ((request.method==='GET' || request.method==='HEAD') && (response.ok || response.status===304)
      && !headers.has('set-cookie') && (asset || (publicDoc && !url.search))) return response;

  const result = new Response(response.body, response);
  const h = result.headers;
  h.set('Cache-Control','private, no-store');
  // Native form POSTs need an Origin. Suppress even same-site referrers for capability URLs.
  h.set('Referrer-Policy',path.startsWith('/connect/') || path.endsWith('/callback') || ['/invite','/verify-email','/reset-password','/check-email'].includes(path) ? 'no-referrer' : 'same-origin');
  for (const name of ['cdn-cache-control','cloudflare-cdn-cache-control','surrogate-control','expires','etag','last-modified']) h.delete(name);
  return result;
}
