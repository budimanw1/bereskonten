import * as accountsDB from '../db/accounts.js';
import { json } from '../utils/response.js';
import { page } from '../views/layouts/page.js';

export async function authRoutes({ path, request, env, url }) {
  if (path === '/auth/tiktok/start') {
    if (!(env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY)) return page('TikTok belum siap', '<p>TIKTOK_CLIENT_KEY belum diset di server.</p>');
    const state = crypto.randomUUID();
    const authUrl = 'https://www.tiktok.com/v2/auth/authorize/?' + new URLSearchParams({
      client_key: (env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY),
      scope: 'user.info.basic,user.info.profile,user.info.stats,video.list,video.publish,video.upload',
      response_type: 'code',
      redirect_uri: `https://${request.headers.get('x-forwarded-host') || url.host}/auth/tiktok/callback`,
      state,
    }).toString();
    return Response.redirect(authUrl, 302);
  }
  if (path === '/auth/tiktok/callback') {
    const code = url.searchParams.get('code');
    if (!code) return page('TikTok belum tersambung', '<p>Kode otorisasi tidak ditemukan. Coba lagi dari /auth/tiktok/start.</p>');
    if (!(env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY) || !(env.TIKTOK_SANDBOX_CLIENT_SECRET || env.TIKTOK_CLIENT_SECRET)) return page('TikTok belum siap', '<p>Client key/secret TikTok belum diset di server.</p>');
    const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_key: (env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY),
        client_secret: (env.TIKTOK_SANDBOX_CLIENT_SECRET || env.TIKTOK_CLIENT_SECRET),
        code,
        grant_type: 'authorization_code',
        redirect_uri: `https://${request.headers.get('x-forwarded-host') || url.host}/auth/tiktok/callback`,
      }).toString(),
    });
    const tokenBody = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenBody.access_token) {
      return page('TikTok gagal tersambung', `<p>${tokenBody.error_description || tokenBody.message || 'Penukaran kode gagal.'}</p>`);
    }
    await accountsDB.ensureOAuthConnections(env.DB);
    const connId = crypto.randomUUID();
    await accountsDB.saveConnection(env.DB, connId, tokenBody);
    const res = page('TikTok tersambung', '<p>Akun TikTok berhasil disambungkan ke BeresKonten.</p><p><a href="/demo">Lanjut buat konten demo</a></p>');
    res.headers.set('set-cookie', `bk_session=${connId}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`);
    return res;
  }
  if (path === '/auth/logout') return new Response(null, { status: 302, headers: { location: '/', 'set-cookie': 'bk_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' } });
}
