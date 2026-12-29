export default {
  async fetch(request) {
    const url = new URL(request.url);
    const target = 'https://bereskonten-api.devnoca.workers.dev' + url.pathname + url.search;
    return fetch(target, request);
  }
};
