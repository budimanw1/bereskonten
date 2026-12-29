import { json } from '../utils/response.js';

// Preserve the existing aliases and headers while storing one copy per image.
async function logo(env, url, extension, contentType) {
  const asset = await env.ASSETS.fetch(new URL('/assets/images/logo.' + extension, url));
  if (!asset.ok) return asset;
  return new Response(asset.body, {
    headers: { 'content-type': contentType, 'cache-control': 'public, max-age=86400' },
  });
}

export function assetRoutes({ path, url, env }) {
  if (path === '/tiktok-developers-site-verification.txt') return new Response('tiktok-developers-site-verification=7h4O3Qw3I6T7rFyq4jWQ2r0C1zYg6FqM', { headers: { 'content-type': 'text/plain' } });
  if (path === '/logo.jpg') {
    return logo(env, url, 'jpg', 'image/jpeg');
  }
  if (['/favicon.ico', '/favicon.png', '/apple-touch-icon.png', '/logo.png', '/og-image.png', '/icon-192.png', '/icon-512.png'].includes(path)) {
    return logo(env, url, 'png', 'image/png');
  }
  if (path === '/manifest.webmanifest') return json({ name: 'BeresKonten', short_name: 'BeresKonten', start_url: '/', display: 'standalone', background_color: '#1c2c50', theme_color: '#1c2c50', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }] });
  const sig = path.match(/^\/tiktok([A-Za-z0-9]+)\.txt$/); if (sig) return new Response(`tiktok-developers-site-verification=${sig[1]}`, { headers: { 'content-type': 'text/plain' } });
}
