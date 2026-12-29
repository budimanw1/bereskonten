import * as accountsDB from '../db/accounts.js';
import { json } from '../utils/response.js';
import { sendToPlatform } from '../services/publish.js';
import { page } from '../views/layouts/page.js';

export async function demoRoutes({ path, method, request, env, url }, sess) {
  if (path === '/demo' && method === 'GET') {
    const row = await accountsDB.getToken(env.DB, sess).catch(() => null);
    let profileHtml = '';
    try {
      const fields = 'open_id,union_id,avatar_url,display_name,bio_description,profile_deep_link,is_verified,username,follower_count,following_count,likes_count,video_count';
      const pr = await fetch(`https://open.tiktokapis.com/v2/user/info/?fields=${fields}`, { headers: { authorization: `Bearer ${row?.access_token || ''}` } });
      const pj = await pr.json().catch(() => ({}));
      const u = pj.data?.user;
      if (u) profileHtml = `<p><strong>Akun terhubung:</strong> @${u.username || '-'} (${u.display_name || '-'})<br>Pengikut ${u.follower_count ?? '-'} · Mengikuti ${u.following_count ?? '-'} · Suka ${u.likes_count ?? '-'} · Video ${u.video_count ?? '-'}<br>${u.bio_description || ''}</p>`;
      const vr = await fetch('https://open.tiktokapis.com/v2/video/list/?fields=id,title,create_time,share_url', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${row?.access_token || ''}` }, body: JSON.stringify({ max_count: 5 }) });
      const vj = await vr.json().catch(() => ({}));
      const vids = vj.data?.videos || [];
      if (vids.length) profileHtml += '<p><strong>Video publik terakhir:</strong><br>' + vids.map((v) => `${v.title || v.id}`).join('<br>') + '</p>';
    } catch {}
    return page('Buat konten TikTok', profileHtml + `<form method="post" action="/demo/publish">
      <p><label>Caption<br><textarea name="caption" rows="4" style="width:100%">Tes BeresKonten: konten tayang, urusan beres.</textarea></label></p>
      <p><label>URL foto publik<br><input name="media_url" style="width:100%" value="${url.origin}/logo.jpg"></label></p>
      <p>Privasi: <strong>Hanya saya (SELF_ONLY)</strong> — terkunci selama belum lolos audit TikTok.</p><p><label>Mode <select name="mode"><option value="DIRECT_POST">Direct Post (akun privat)</option><option value="MEDIA_UPLOAD">Draf ke kotak masuk</option></select></label></p>
      <p><button type="submit">Terbitkan sekarang</button></p></form>`);
  }
  if (path === '/demo/status' && method === 'GET') {
    const publishId = url.searchParams.get('publish_id') || '';
    const row = await accountsDB.getToken(env.DB, sess).catch(() => null);
    const res = await fetch('https://open.tiktokapis.com/v2/post/publish/status/fetch/', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${row?.access_token || ''}` }, body: JSON.stringify({ publish_id: publishId }) });
    const body = await res.json().catch(() => ({}));
    return page('Status kiriman TikTok', `<pre>${JSON.stringify(body, null, 2).replace(/</g, '&lt;')}</pre>`);
  }
  if (path === '/demo/publish' && method === 'POST') {
    const form = await request.formData();
    const caption = String(form.get('caption') || '').slice(0, 2200);
    const mediaUrl = String(form.get('media_url') || ''); const mode = form.get('mode') === 'MEDIA_UPLOAD' ? 'MEDIA_UPLOAD' : 'DIRECT_POST';
    try {
      const result = await sendToPlatform(env, { platform: 'tiktok', chat_id: null }, { media_url: mediaUrl, caption_variants: '{}', post_mode: mode }, caption);
      return page('Hasil terbit', `<p>Status: <strong>published</strong></p><p>Konten terkirim ke TikTok. ID kiriman: ${result.provider_message_id || '-'}</p><p><a href="/demo">Buat lagi</a></p>`);
    } catch (err) {
      return page('Hasil terbit', `<p>Status: <strong>gagal</strong></p><p>${err.message}</p><p><a href="/demo">Coba lagi</a></p>`);
    }
  }
}
