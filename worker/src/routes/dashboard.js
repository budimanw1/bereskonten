import * as accountsDB from '../db/accounts.js';
import { getDashboardData, scheduleDashboardPost } from '../services/dashboard.js';
import { page } from '../views/layouts/page.js';
import { renderDashboard } from '../views/dashboard.js';
import { demoRoutes } from './demo.js';

export async function dashboardRoutes(context) {
  const { path, method, request, env, url } = context;
  if (path === '/dashboard/type') { const t = ['creator','bisnis','developer'].includes(url.searchParams.get('type')) ? url.searchParams.get('type') : 'creator'; return new Response(null, { status: 302, headers: { location: '/dashboard', 'set-cookie': `bk_type=${t}; Path=/; Max-Age=31536000; SameSite=Lax; Secure` } }); }
  if (path === '/demo' || path === '/demo/publish' || path === '/demo/status' || path === '/dashboard' || path === '/dashboard/schedule') {
    const cookie = request.headers.get('cookie') || '';
    const sess = (cookie.match(/bk_session=([0-9a-f-]{36})/) || [])[1];
    const conn = sess ? await accountsDB.findTikTokSession(env.DB, sess).catch(() => null) : null;
    if (!conn) return page('Sambungkan TikTok dulu', '<p><a href="/auth/tiktok/start">Hubungkan akun TikTok</a> untuk membuat konten.</p>');

    if (path === '/dashboard/schedule' && method === 'POST') {
      const form = await request.formData();
      await scheduleDashboardPost(env, form);
      return new Response(null, { status: 302, headers: { location: '/dashboard?ok=1' } });
    }
    if (path === '/dashboard' && method === 'GET') {
      const fill = await getDashboardData(env, sess, url);
      const bkType = (request.headers.get('cookie') || '').match(/bk_type=(creator|bisnis|developer)/)?.[1] || 'creator';
      return renderDashboard(fill, bkType);
    }
    return demoRoutes(context, sess);
  }
}
