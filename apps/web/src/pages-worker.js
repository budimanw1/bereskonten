// Entry Pages fisik (apps/web): aset statis dari Pages, sisanya proxy ke Worker API.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '/index.html' || (/\.(jpg|jpeg|png|webp)$/.test(url.pathname) && !url.pathname.startsWith('/media/') && !url.pathname.startsWith('/bereskonten-') && url.pathname !== '/logo.jpg')) return env.ASSETS.fetch(request);
    const target = 'https://bereskonten-api.devnoca.workers.dev' + url.pathname + url.search;
    const headers = new Headers(request.headers);
    headers.set('x-forwarded-host', url.host);
    headers.set('x-forwarded-proto', 'https');
    return fetch(target, { method: request.method, headers, body: request.body, redirect: 'manual' });
  }
};
