export default {
  async fetch(request) {
    const url = new URL(request.url);
    const target = 'https://bereskonten-api.devnoca.workers.dev' + url.pathname + url.search;
    const headers = new Headers(request.headers);
    headers.set('x-forwarded-host', url.host);
    headers.set('x-forwarded-proto', 'https');
    return fetch(target, { method: request.method, headers, body: request.body, redirect: 'manual' });
  }
};
