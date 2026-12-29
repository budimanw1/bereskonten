// Dashboard umum BeresKonten — Overview semua platform, data asli dari DB.
import { userProfileHtml } from './google-auth.js';
import { A11Y_CSS } from './a11y-css.js';
import { sidebarHtml } from './shell.js';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const PLATFORM_CARDS = [
  ['facebook', 'Facebook Fanspage', '/auth/meta/start'],
  ['instagram', 'Instagram', '/auth/meta/start'],
  ['threads', 'Threads', '/auth/threads/start'],
  ['tiktok', 'TikTok', '/auth/tiktok/start'],
  ['youtube', 'YouTube', '/auth/youtube/start'],
  ['linkedin', 'LinkedIn', null],
  ['x', 'X', null],
  ['telegram', 'Telegram', null],
  ['discord', 'Discord', null],
  ['pinterest', 'Pinterest', null],
];

export function dashboardHomeHtml({ user, destinations = [], counts = {}, posts = [], activity = [], ok = '' }) {
  const byPlatform = {};
  for (const d of destinations) (byPlatform[d.platform] ||= []).push(d);
  const firstName = (user?.name || user?.email || 'kamu').split(/[\s@]/)[0];

  const sidebarAccounts = destinations.length
    ? destinations.map((d) => `<li><span class="dot"></span>${esc(d.name || d.username || d.platform)} <small>${esc(d.platform)}</small></li>`).join('')
    : '<li class="muted">Belum ada akun</li>';

  const connectedCards = []; const pendingCards = [];
  const cards = PLATFORM_CARDS.map(([key, label, connect]) => {
    const list = byPlatform[key] || [];
    const body = list.length
      ? list.map((d) => `<li><b>${esc(d.name || d.username || key)}</b>${d.username ? ' · ' + esc(d.username) : ''} <span class="health">✓ Sehat</span></li>`).join('')
      : '<li class="muted">Belum terhubung</li>';
    const action = connect
      ? `<a class="btn${list.length ? ' ghost' : ''}" href="${connect}">${list.length ? 'Hubungkan lagi' : 'Hubungkan'}</a>`
      : '<span class="muted">Segera hadir</span>';
    const html = `<section class="card"><h3>${label}</h3><ul>${body}</ul>${action}</section>`;
    (list.length ? connectedCards : pendingCards).push(html);
    return html;
  }).join('');

  const maxAct = Math.max(1, ...activity.map((a) => a.count));
  const bars = activity.map((a) =>
    `<div class="bar" title="${esc(a.day)}: ${a.count} post"><i style="height:${a.count ? Math.max(8, Math.round((a.count / maxAct) * 100)) : 0}%"></i></div>`).join('');
  const totalAct = activity.reduce((n, a) => n + a.count, 0);

  const destOptions = destinations.map((d) =>
    `<option value="${esc(d.id)}">${esc(d.platform)} · ${esc(d.name || d.username || d.id)}</option>`).join('');
  const rows = posts.map((x) =>
    `<tr><td><span class="post-title" title="${esc(String(x.text || ''))}">${esc(String(x.text || '').slice(0, 220))}</span></td><td>${x.status==='published'?'✓ ':x.status==='failed'?'✕ ':'◷ '}${esc(x.status)}</td><td>${esc(x.scheduled_at || '-')}</td></tr>`).join('')
    || '<tr><td colspan="3" class="muted">Belum ada post. Yuk buat post pertamamu.</td></tr>';

  const getStarted = [
    ['Hubungkan akun platform', destinations.length > 0, '#akun'],
    ['Buat atau jadwalkan post pertama', posts.length > 0 || (counts.total || 0) > 0, '#buat-post'],
    ['Hubungkan AI (Claude/ChatGPT) lewat MCP', (counts.apiKeys || 0) > 0, '/dashboard/mcp'],
  ];
  const doneCount = getStarted.filter(([, done]) => done).length;
  const checklist = [['Daftar akun BeresKonten', Boolean(user)], ...getStarted.map(([l, d]) => [l, d])];
  const hourWib = Number(new Intl.DateTimeFormat('id-ID', { hour: 'numeric', hour12: false, timeZone: 'Asia/Jakarta' }).format(new Date()));
  const greeting = hourWib < 11 ? 'Selamat pagi' : hourWib < 15 ? 'Selamat siang' : hourWib < 19 ? 'Selamat sore' : 'Selamat malam';
  const todayId = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date());
  const platformsConnected = new Set(destinations.map((d) => d.platform)).size;
  const guides = [
    ['Hubungkan akun platform', 'Sambungkan Fanspage, Instagram, Threads, TikTok, dan lainnya.', '#akun'],
    ['Buat & jadwalkan post', 'Satu caption bisa tayang ke banyak akun sekaligus.', '#buat-post'],
    ['Hubungkan AI lewat MCP', 'Minta Claude/ChatGPT jadwalkan konten untukmu.', '/dashboard/mcp'],
    ['API key untuk developer', 'REST API dan MCP memakai key yang sama.', '/dashboard/api-key'],
    ['Baca panduan API', 'Referensi endpoint dan contoh pemakaian.', '/docs/api-reference'],
    ['Pengaturan & langganan', 'Profil, trial, dan paket BeresKonten.', '/dashboard/settings'],
  ];

  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dashboard BeresKonten</title>
<link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/bereskonten-app.png">
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f7fb;color:#1C2C50;font:15px/1.6 system-ui,sans-serif}
.layout{display:grid;grid-template-columns:260px 1fr;min-height:100dvh}
aside{background:#fff;border-right:1px solid #e1e6ef;padding:20px 16px;display:flex;flex-direction:column;gap:6px}
.logo{font-size:23px;font-weight:800;letter-spacing:-.6px;margin-bottom:14px}.logo span{color:#EC4380}
aside h4{margin:16px 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#8a97ad}
aside a{color:#273650;text-decoration:none;padding:7px 10px;border-radius:10px;display:block}
aside a:hover,aside a.active{background:#fff0f6;color:#bc215b;font-weight:650}
aside ul{list-style:none;margin:0;padding:0}aside li{padding:5px 10px;font-size:14px}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#10734c;margin-right:8px}
.plus{float:right;background:#EC4380;color:#fff;border-radius:8px;padding:0 9px;font-weight:800}
.sidefoot{margin-top:auto;border-top:1px solid #eef1f6;padding-top:12px}
main{padding:24px 22px 90px;max-width:1100px;width:100%;margin:auto}
h1{font-size:28px;letter-spacing:-.6px;margin:0 0 4px}h2{font-size:19px;margin:28px 0 12px}h3{margin:0 0 8px;font-size:16px}
.muted{color:#586680}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:14px}
.card{background:#fff;border:1px solid #e1e6ef;border-radius:18px;padding:18px}.card ul{margin:0 0 14px;padding-left:18px}
.btn{display:inline-block;background:#EC4380;color:#fff;border:0;border-radius:12px;padding:10px 16px;font-weight:650;text-decoration:none;cursor:pointer}
.btn.ghost{background:#fff0f6;color:#bc215b}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:14px}.stat b{display:block;font-size:26px}
label{display:block;margin:10px 0}input,textarea,select{width:100%;padding:11px 12px;border:1px solid #ced6e3;border-radius:12px;font:inherit}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e1e6ef;border-radius:14px;overflow:hidden}
td,th{padding:10px 12px;border-bottom:1px solid #eef1f6;text-align:left}
.ok{background:#e2f7ee;border:1px solid #bfe8d2;border-radius:12px;padding:12px 14px}
.health{color:#10734c;font-size:12px;font-weight:700}
.chart{display:flex;align-items:flex-end;gap:3px;height:120px;padding-top:10px}
.bar{flex:1;height:100%;display:flex;align-items:flex-end;background:#f2f5fa;border-radius:4px}
.bar i{display:block;width:100%;background:#EC4380;border-radius:4px;min-height:2px}
.checklist{position:fixed;right:16px;bottom:16px;width:min(320px,calc(100vw - 32px));background:#fff;border:1px solid #e1e6ef;border-radius:18px;padding:16px;box-shadow:0 18px 44px #1c2c5022;z-index:40}
.checklist ul{list-style:none;margin:8px 0 0;padding:0}.checklist li{padding:4px 0}
.checklist .done{color:#10734c}
@media(max-width:820px){.layout{grid-template-columns:1fr}aside{border-right:0;border-bottom:1px solid #e1e6ef}}

main{padding-top:18px}
.stats{grid-template-columns:repeat(4,1fr);gap:10px}.stat{padding:12px 14px}.stat b{font-size:22px}
.grid{gap:10px}.card{padding:14px}
.accounts-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
.accounts-grid .card{padding:12px 14px}.accounts-grid h3{font-size:14px;margin:0}
.accounts-grid ul{margin:4px 0 8px;padding-left:16px;font-size:14px}
.two-col{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}
.chart{height:84px}
details.guides summary,details.more-platforms summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:700}
.guides .grid{grid-template-columns:repeat(3,1fr)}
h2{margin:20px 0 10px;font-size:17px}
@media(max-width:820px){.stats{grid-template-columns:repeat(2,1fr)}.accounts-grid,.two-col,.guides .grid{grid-template-columns:1fr}}

/* Perbaikan visual hasil cek browser: sidebar pin, judul 2 baris, ruang rapat */
aside{position:sticky;top:0;height:100dvh;overflow:hidden;padding:14px 14px 10px;gap:0}
.side-head{flex:none;padding-bottom:8px;border-bottom:1px solid #eef1f6}
.side-head p{margin:0;font-size:14px;line-height:1.4}
.side-head .btn{width:100%;justify-content:center;margin-top:6px}
.side-nav{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:2px 2px 8px 0;scrollbar-width:thin}
aside h2{margin:10px 0 2px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#47566e;display:flex;align-items:center;justify-content:space-between}
aside a{padding:5px 10px;line-height:1.35}
aside li{padding:2px 10px;line-height:1.4}
.plus{float:none;min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;padding:0 12px}
.sidefoot{flex:none;border-top:1px solid #e1e6ef;padding-top:8px}
.sidefoot .plat{margin:0 0 6px;font-size:14px}
.sidefoot .prof{margin:0;line-height:1.4}
.sidefoot .prof a{display:inline-flex;padding:0 6px;color:#bc215b;font-weight:700}
.logo{margin-bottom:4px;line-height:1.25}
main{padding:18px 22px 28px}
h1{overflow-wrap:break-word}
.post-title{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;line-height:1.45}
td:first-child{width:56%}
.btn{min-height:44px;display:inline-flex;align-items:center;justify-content:center}
.checklist{padding:12px 14px}
@media(max-width:820px){aside{position:static;height:auto;overflow:visible}.side-nav{overflow:visible}main{padding:16px 16px 24px}td:first-child{width:auto}}
${A11Y_CSS}</style></head><body><a class="skip" href="#konten">Lewati ke konten utama</a><div class="layout">
${sidebarHtml({ user, active: 'overview', destinations, counts, platformsConnected })}
<main id="konten">
<h1>${greeting}, ${esc(firstName)}</h1>
<p class="muted">${esc(todayId)} · Ini ringkasan BeresKonten kamu. Konten tayang, urusan beres.</p>
${ok ? `<p class="ok">${esc(ok)}</p>` : ''}
${user ? userProfileHtml(user) : '<p class="card">Kamu belum masuk. <a href="/login">Masuk</a> atau <a href="/register">daftar gratis</a></p>'}
<p><a class="btn" href="#buat-post">Buat post</a> <a class="btn ghost" href="#akun">Hubungkan akun</a></p>
<section class="card" id="get-started">
<h3>Mulai di BeresKonten <span class="muted">${doneCount} dari 3 selesai</span>
<button class="btn ghost" type="button" aria-label="Sembunyikan kartu mulai di BeresKonten" style="float:right;padding:8px 14px;min-height:44px;min-width:44px" onclick="document.getElementById('get-started').hidden=true">Sembunyikan</button></h3>
<ul style="list-style:none;padding:0;margin:8px 0 0">${getStarted.map(([label, done, href]) => `<li style="padding:6px 0" class="${done ? 'health' : ''}">${done ? '✓' : '○'} <a href="${href}">${esc(label)}</a></li>`).join('')}</ul>
</section>
<details class="guides card" style="margin-top:14px"><summary>Pelajari BeresKonten (${guides.length} panduan)</summary>
<div class="grid" style="margin-top:10px">${guides.map(([t, d, href]) => `<section class="card"><h3>${esc(t)}</h3><p class="muted">${esc(d)}</p><p><a href="${href}">Buka</a></p></section>`).join('')}</div></details>
<section class="stats">
<div class="card stat"><b>${destinations.length}</b>Akun terhubung</div>
<div class="card stat"><b>${counts.published || 0}</b>Post terbit</div>
<div class="card stat"><b>${counts.scheduled || 0}</b>Terjadwal</div>
<div class="card stat"><b>${counts.failed || 0}</b>Gagal</div>
</section>
<div class="two-col"><section><h2 id="aktivitas">Aktivitas 30 hari terakhir</h2>
<div class="card">${totalAct ? `<div class="chart" role="img" aria-label="Grafik batang aktivitas post 30 hari terakhir, total ${totalAct} post">${bars}</div><p class="muted">${totalAct} post dibuat dalam 30 hari terakhir.</p>` : '<p class="muted" style="margin:0">Belum ada aktivitas post dalam 30 hari terakhir. Grafik muncul setelah post pertama dibuat.</p>'}</div></section>
<section><h2 id="post-terakhir">Post terakhir</h2>
<table><caption class="muted" style="text-align:left;padding:10px 12px">Post terakhir dan statusnya</caption><tr><th scope="col">Konten</th><th scope="col">Status</th><th scope="col">Jadwal</th></tr>${rows}</table></section></div>
<h2 id="akun">Akun terhubung</h2>
${connectedCards.length ? `<div class="accounts-grid">${connectedCards.join('')}</div>` : '<p class="card muted">Belum ada akun terhubung. Hubungkan platform pertamamu di bawah ini.</p>'}
<details class="more-platforms card" style="margin-top:10px"><summary>Platform belum terhubung (${pendingCards.length})</summary>
<div class="accounts-grid" style="margin-top:10px">${pendingCards.join('')}</div></details>
<h2 id="buat-post">Buat post / jadwalkan</h2>
<form class="card" method="post" action="/dashboard/schedule">
<label for="f-tujuan">Tujuan posting</label><select id="f-tujuan" name="destination_id">${destOptions || '<option value="">Hubungkan akun dulu</option>'}</select>
<label for="f-caption">Caption</label><textarea id="f-caption" name="caption" rows="4" required placeholder="Tulis caption kontenmu"></textarea>
<label for="f-media">URL media (foto/video publik, bila perlu)</label><input id="f-media" name="media_url" type="url" placeholder="https://...">
<label for="f-jadwal">Jadwal tayang (WIB)</label><input id="f-jadwal" name="scheduled_at" type="datetime-local">
<button class="btn" type="submit">Jadwalkan</button>
<p class="muted">Kosongkan jadwal untuk tayang secepatnya lewat antrean.</p>
</form>
</main></div>
<dialog id="all-platforms" style="border:1px solid #e1e6ef;border-radius:18px;padding:22px;max-width:min(560px,92vw)">
<h3>Semua platform</h3><p class="muted">Satu akun BeresKonten bisa menampung banyak akun di tiap platform.</p>
<div class="grid">${cards}</div>
<form method="dialog"><button class="btn" style="margin-top:14px">Tutup</button></form></dialog>
<section class="checklist" aria-label="Checklist mulai">
<b>Mulai di BeresKonten</b> <span class="muted">${checklist.filter(([,d])=>d).length}/${checklist.length} selesai</span>
<ul>${checklist.map(([label, done]) => `<li class="${done ? 'done' : ''}">${done ? '✓' : '○'} ${esc(label)}</li>`).join('')}</ul>
</section>
</body></html>`;
}
