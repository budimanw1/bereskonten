import { privateByDefault } from '../../../packages/shared/src/response-policy.js';
import { adminView } from './admin-view.js';

// Entry Pages fisik (apps/web): aset statis dari Pages, sisanya proxy ke Worker API.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Resolve the dashboard alias before proxying to the protected admin page.
    if (['GET', 'HEAD'].includes(request.method) &&
        ['/dashboard/admin', '/dashboard/admin/'].includes(url.pathname)) {
      url.pathname = '/admin';
      url.search = '';
      return privateByDefault(request, Response.redirect(url.href, 302));
    }
    if (url.pathname === '/' || url.pathname === '/index.html' || (/\.(jpg|jpeg|png|webp)$/.test(url.pathname) && !url.pathname.startsWith('/media/') && !url.pathname.startsWith('/bereskonten-') && url.pathname !== '/logo.jpg')) return env.ASSETS.fetch(request);
    const target = 'https://bereskonten-api.devnoca.workers.dev' + url.pathname + url.search;
    const headers = new Headers(request.headers);
    headers.set('x-forwarded-host', url.host);
    headers.set('x-forwarded-proto', 'https');
    const upstream = await fetch(target, { method: request.method, headers, body: request.body, redirect: 'manual' });
    const response = privateByDefault(request, upstream);
    // Only the existing, authorized admin HTML gets a new presentation.
    // Pass through authentication redirects, access denials and all API responses.
    if (request.method !== 'GET' || url.pathname !== '/admin' || response.status !== 200 ||
        !response.headers.get('content-type')?.startsWith('text/html')) return response;
    const html = await response.text();
    const output = html.includes('<h1>Dashboard Master Admin</h1>') ? adminView() : html;
    const rendered = new Response(output, response);
    for (const key of ['content-length', 'content-encoding', 'etag']) rendered.headers.delete(key);
    return rendered;
  }
};
