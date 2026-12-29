import * as accountsDB from '../db/accounts.js';
import * as destinationsDB from '../db/destinations.js';
import * as postsDB from '../db/posts.js';
import { json } from '../utils/response.js';
import { schedulePost } from './posts.js';

export async function scheduleDashboardPost(env, form) {
  const caption = String(form.get('caption') || '').slice(0, 2200);
  const mediaUrl = String(form.get('media_url') || form.get('photo') || '');
  const whenRaw = String(form.get('scheduled_at') || form.get('at') || '');
  const when = whenRaw ? new Date(whenRaw + ':00+07:00') : new Date();
  let dest = await destinationsDB.latestTikTok(env.DB).catch(() => null);
  if (!dest) {
    const id = crypto.randomUUID();
    await destinationsDB.insertTikTok(env.DB, id);
    dest = { id };
  }
  const postId = crypto.randomUUID();
  await postsDB.insertDashboardDraft(env.DB, postId, caption, mediaUrl, dest);
  const post = await postsDB.get(env.DB, postId);
  await schedulePost(env, post, when.toISOString());
}

export async function getDashboardData(env, sess, url) {
  const row = await accountsDB.getToken(env.DB, sess).catch(() => null);
  let profileHtml = '';
  try {
    const fields = 'avatar_url,display_name,bio_description,is_verified,username,follower_count,following_count,likes_count,video_count';
    const pr = await fetch(`https://open.tiktokapis.com/v2/user/info/?fields=${fields}`, { headers: { authorization: `Bearer ${row?.access_token || ''}` } });
    const u = (await pr.json().catch(() => ({}))).data?.user;
    if (u) profileHtml = `<div class="card"><strong>@${u.username || '-'}</strong> ${u.display_name || ''}<br>Pengikut ${u.follower_count ?? '-'} · Mengikuti ${u.following_count ?? '-'} · Suka ${u.likes_count ?? '-'} · Video ${u.video_count ?? '-'}<br>${u.bio_description || ''}</div>`;
  } catch {}
  const { results: posts } = await postsDB.recent(env.DB).catch(() => ({ results: [] }));
  const counts = { scheduled: 0, published: 0, draft: 0, failed: 0 };
  for (const x of posts) if (counts[x.status] !== undefined) counts[x.status]++;
  let uname = '-', fol = '-', folw = '-', likes = '-', vids = '-';
  try {
    const fields = 'username,follower_count,following_count,likes_count,video_count';
    const pr = await fetch(`https://open.tiktokapis.com/v2/user/info/?fields=${fields}`, { headers: { authorization: `Bearer ${row?.access_token || ''}` } });
    const u = (await pr.json().catch(() => ({}))).data?.user;
    if (u) { uname = u.username || '-'; fol = u.follower_count ?? '-'; folw = u.following_count ?? '-'; likes = u.likes_count ?? '-'; vids = u.video_count ?? '-'; }
  } catch {}
  const queueRows = posts.map((x) => `<tr><td>${(x.text || '').replace(/</g, '&lt;').slice(0, 80)}</td><td>${x.status}</td><td>${x.scheduled_at || '-'}</td></tr>`).join('');
  return {
    username: uname,
    followers: fol,
    following: folw,
    likes,
    videos: vids,
    scheduled: counts.scheduled,
    published: counts.published,
    drafts: counts.draft,
    failed: counts.failed,
    formAction: '/dashboard/schedule',
    formMethod: 'post',
    csrfToken: '',
    workspace: 'BeresKonten',
    today: new Date().toISOString().slice(0,10),
    feedback: url.searchParams.get('ok') ? 'Terjadwal.' : '',
    queueRows: queueRows || '<tr><td colspan="4">Belum ada konten. Klik Buat post.</td></tr>',
    calendarItems: '<p>Belum ada jadwal.</p>',
    accounts: '<p>TikTok @' + uname + '</p>',
    privacyOptions: '<option value="SELF_ONLY">Hanya saya</option>',
    ideas: '<p>Belum ada ide. Tambah ide pertamamu.</p>',
    media: '<p>Belum ada media.</p>',
    links: '<p>Belum ada link pendek.</p>',
    comments: '<p>Belum ada komentar.</p>',
    feed: '<p>Belum ada feed.</p>',
    statistics: '<p>Statistik muncul setelah post terbit.</p>',
    connections: '<p>TikTok terhubung sebagai @' + uname + '. Instagram, Threads, Fanspage belum terhubung.</p>'
  };
}
