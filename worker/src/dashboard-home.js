// Dashboard umum BeresKonten — Overview semua platform, data asli dari DB.
import { userProfileHtml } from './google-auth.js';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const PLATFORM_CARDS = [
  ['facebook', 'Facebook Fanspage', '/auth/meta/start'],
  ['instagram', 'Instagram', '/auth/meta/start'],
  ['threads', 'Threads', '/auth/threads/start'],
  ['tiktok', 'TikTok', '/auth/tiktok/start'],
  ['youtube', 'YouTube', null],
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

  const cards = PLATFORM_CARDS.map(([key, label, connect]) => {
    const list = byPlatform[key] || [];
    const body = list.length
      ? list.map((d) => `<li><b>${esc(d.name || d.username || key)}</b>${d.username ? ' · ' + esc(d.username) : ''} <span class="health">Sehat</span></li>`).join('')
      : '<li class="muted">Belum terhubung</li>';
    const action = connect
      ? `<a class="btn${list.length ? ' ghost' : ''}" href="${connect}">${list.length ? 'Hubungkan lagi' : 'Hubungkan'}</a>`
      : '<span class="muted">Segera hadir</span>';
    return `<section class="card"><h3>${label}</h3><ul>${body}</ul>${action}</section>`;
  }).join('');

  const maxAct = Math.max(1, ...activity.map((a) => a.count));
  const bars = activity.map((a) =>
    `<div class="bar" title="${esc(a.day)}: ${a.count} post"><i style="height:${Math.round((a.count / maxAct) * 100)}%"></i></div>`).join('');
  const totalAct = activity.reduce((n, a) => n + a.count, 0);

  const destOptions = destinations.map((d) =>
    `<option value="${esc(d.id)}">${esc(d.platform)} · ${esc(d.name || d.username || d.id)}</option>`).join('');
  const rows = posts.map((x) =>
    `<tr><td>${esc(String(x.text || '').slice(0, 80))}</td><td>${esc(x.status)}</td><td>${esc(x.scheduled_at || '-')}</td></tr>`).join('')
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
</style></head><body><div class="layout">
<aside>
<div class="logo">Beres<span>Konten</span></div>
<p class="muted" style="margin:0 0 6px"><b>Workspace utama</b> · <a href="/dashboard/workspaces" style="display:inline;padding:0">Semua workspace</a></p>
<h4>Akun <a class="plus" href="#akun" aria-label="Hubungkan akun">+</a></h4>
<ul>${sidebarAccounts}</ul>
<p><a class="btn" href="#buat-post" style="text-align:center">+ Post baru</a></p>
<h4>Menu</h4>
<a class="active" href="/dashboard">Overview</a>
<a href="#post-terakhir">Post <span class="health">${counts.total ?? posts.length}</span></a>
<a href="/dashboard/accounts">Komentar</a><a href="/dashboard/accounts">Pesan masuk</a>
<h4>Terbitkan</h4>
<a href="#buat-post">Kalender & jadwal</a><a href="#post-terakhir">Post</a><a href="/dashboard/accounts">Media & akun</a>
<h4>Terlibat</h4>
<a href="/dashboard/accounts">Komentar</a><a href="/dashboard/accounts">Otomasi</a><a href="/dashboard/accounts">Pesan</a><a href="#aktivitas">Analitik</a>
<div class="sidefoot">
<a href="/dashboard/mcp">Hubungkan AI (MCP)</a>
<a href="/dashboard/affiliate">Ajak & dapatkan</a>
<a href="/dashboard/api-key">API key</a>
<a href="/dashboard/settings">Pengaturan</a>
<p class="card" style="padding:12px;margin:12px 0"><b>${platformsConnected}/10 platform terhubung</b><br><button class="btn ghost" type="button" onclick="document.getElementById('all-platforms').showModal()">Semua platform</button></p>
${user ? `<p style="margin:12px 0 0"><b>${esc(user.name || user.email)}</b><br><small class="muted">${esc(user.email)}<br>${user.account_type ? esc(user.account_type) + '<br>' : ''}${user.trial_active ? `Pro Trial · sisa ${user.trial_days_left} hari` : 'Pro Trial berakhir'}</small><br><a href="/auth/logout" style="padding:0;color:#bc215b;font-weight:650">Keluar</a></p>` : '<p><a href="/login">Masuk</a> · <a href="/register">Daftar</a></p>'}
</div>
</aside>
<main>
<h1>${greeting}, ${esc(firstName)}</h1>
<p class="muted">${esc(todayId)} · Ini ringkasan BeresKonten kamu. Konten tayang, urusan beres.</p>
${ok ? `<p class="ok">${esc(ok)}</p>` : ''}
${user ? userProfileHtml(user) : '<p class="card">Kamu belum masuk. <a href="/login">Masuk</a> atau <a href="/register">daftar gratis</a></p>'}
<p><a class="btn" href="#buat-post">Buat post</a> <a class="btn ghost" href="#akun">Hubungkan akun</a></p>
<section class="card" id="get-started">
<h3>Mulai di BeresKonten <span class="muted">${doneCount} dari 3 selesai</span>
<button class="btn ghost" type="button" style="float:right;padding:4px 12px" onclick="document.getElementById('get-started').hidden=true">Sembunyikan</button></h3>
<ul style="list-style:none;padding:0;margin:8px 0 0">${getStarted.map(([label, done, href]) => `<li style="padding:6px 0" class="${done ? 'health' : ''}">${done ? '✓' : '○'} <a href="${href}">${esc(label)}</a></li>`).join('')}</ul>
</section>
<h2>Pelajari BeresKonten</h2>
<div class="grid">${guides.map(([t, d, href]) => `<section class="card"><h3>${esc(t)}</h3><p class="muted">${esc(d)}</p><p><a href="${href}">Buka</a></p></section>`).join('')}</div>
<section class="stats">
<div class="card stat"><b>${destinations.length}</b>Akun terhubung</div>
<div class="card stat"><b>${counts.published || 0}</b>Post terbit</div>
<div class="card stat"><b>${counts.scheduled || 0}</b>Terjadwal</div>
<div class="card stat"><b>${counts.failed || 0}</b>Gagal</div>
</section>
<h2 id="aktivitas">Aktivitas 30 hari terakhir</h2>
<section class="card"><div class="chart">${bars}</div>
<p class="muted">${totalAct ? `${totalAct} post dibuat dalam 30 hari terakhir.` : 'Belum ada aktivitas post dalam 30 hari terakhir.'}</p></section>
<h2 id="akun">Akun terhubung</h2>
<div class="grid">${cards}</div>
<h2 id="buat-post">Buat post / jadwalkan</h2>
<form class="card" method="post" action="/dashboard/schedule">
<label>Tujuan posting <select name="destination_id">${destOptions || '<option value="">Hubungkan akun dulu</option>'}</select></label>
<label>Caption <textarea name="caption" rows="4" required placeholder="Tulis caption kontenmu"></textarea></label>
<label>URL media (foto/video publik, bila perlu) <input name="media_url" type="url" placeholder="https://..."></label>
<label>Jadwal tayang (WIB) <input name="scheduled_at" type="datetime-local"></label>
<button class="btn" type="submit">Jadwalkan</button>
<p class="muted">Kosongkan jadwal untuk tayang secepatnya lewat antrean.</p>
</form>
<h2 id="post-terakhir">Post terakhir</h2>
<table><tr><th>Konten</th><th>Status</th><th>Jadwal</th></tr>${rows}</table>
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
