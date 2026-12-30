// Presentation only. Keep action, method, input names and option values aligned with the existing forms.
import { escapeUI as esc } from './ui-system.js';
import { icon, platformIcon } from './dashboard-icons.js';

function block(glyph, title, content, id = '', extra = '') {
  return `<section class="block ${extra}"${id ? ` id="${id}"` : ''}>
    <h2>${icon(glyph)}${title}</h2>${content}</section>`;
}
const note = text => `<p class="preview-msg">${text}</p>`;
const choices = (legend, children) => `<fieldset><legend>${legend}</legend><div class="choices">${children}</div></fieldset>`;
const copy = (id, label) => `<button type="button" data-copy="${id}" aria-describedby="${id}-status">${label}</button>`;
const feedback = id => `<p role="status" id="${id}-status"></p>`;
const unavailable = text => `<button type="button" disabled>${text}</button>`;
const entry = (name, text) => `<div class="subtle"><h3>${name}</h3><p>${text}</p></div>`;
const radios = (name, options, current) => options.map(([value, text]) =>
  `<label class="choice"><input type="radio" name="${name}" value="${value}"${value === current ? ' checked' : ''}>${text}</label>`).join('');
const select = (name, title, options, current) =>
  `<label>${title}<select name="${name}">${options.map(opt => `<option${opt === current ? ' selected' : ''}>${opt}</option>`).join('')}</select></label>`;

export function settingsView(user, values, saved) {
  const v = values || {};
  const times = [['morning','Pagi','06:30'],['midday','Siang','12:00'],['afternoon','Sore','16:00'],['evening','Malam','19:30']];
  const notices = ['Post gagal','Akun perlu hubung ulang','Rekap mingguan','Post outlier','Mulai','Pengumuman BeresKonten'];
  const firstVisit = Object.keys(v).length === 0;
  return `${saved ? '<p class="notice" role="status">Pengaturan tersimpan.</p>' : ''}
    <nav class="tabs" aria-label="Bagian pengaturan">
      <a href="#profil">Profil</a><a href="#preferensi">Preferensi</a><a href="#jam-posting">Jadwal</a>
      <a href="#notifikasi">Notifikasi</a><a href="#keamanan">Keamanan</a><a href="#hapus-akun">Hapus akun</a>
    </nav>
    <form method="post">
    ${block('user', 'Profil', `
      <div class="lineup">
        <div><strong>${esc(user?.name || user?.email)}</strong><p>${esc(user?.email)} · ${user?.email_verified_at ? 'Email terverifikasi' : 'Verifikasi email belum tercatat'}</p></div>
        <a href="/auth/logout">Keluar</a>
      </div>
      <div class="sets">
        <label>Nama<input autocomplete="name" name="name" value="${esc(v.name ?? user?.name)}"></label>
        <label>Email<input autocomplete="email" name="email" inputmode="email" value="${esc(v.email ?? user?.email)}"></label>
      </div>
      <p>Perubahan email profil tidak mengganti alamat yang dipakai untuk masuk.</p>`,'profil')}
    ${block('gear','Preferensi',`
      ${choices('Mode',radios('mode',[['creator','Creator & Bisnis'],['developer','Developer']],v.mode))}
      ${choices('Bahasa',radios('lang',[['id','Bahasa Indonesia'],['en','English']],v.lang))}
      <div class="sets">
        ${select('theme','Tema',['Ikuti mode','Terang','Gelap','Sistem'],v.theme)}
        ${select('accent','Warna aksen',['Pink','Navy','Ungu','Oranye','Monokrom'],v.accent)}
      </div>`,'preferensi')}
    ${block('clock','Jadwal & media',`
      <p>Jam posting dalam Waktu Indonesia Barat (WIB).</p>
      <div class="sets times">${times.map(([k,l,t]) => `<label>${l}<input type="time" name="${k}" value="${esc(v[k] ?? t)}"></label>`).join('')}</div>
      ${select('media_delete','Hapus media setelah terbit',['Langsung','1 hari','7 hari','30 hari'],v.media_delete ?? '30 hari')}`,'jam-posting')}
    ${block('bell','Notifikasi',`
      ${choices('Pilih pemberitahuan yang ingin diterima', notices.map(n =>
        `<label class="choice"><input type="checkbox" name="notif_${n}"${firstVisit || v['notif_' + n] ? ' checked' : ''}>${n}</label>`).join(''))}
      <div class="actions"><button class="primary" type="submit">Simpan pengaturan</button></div>`,'notifikasi')}
    </form>
    ${block('gear','Keamanan',`<p>Metode masuk saat ini · ${esc(user?.provider || 'Akun BeresKonten')}</p>
      ${note('Perubahan kata sandi dan penautan Google belum tersedia dari halaman ini.')}
      <div class="row wrap">${unavailable('Ganti kata sandi')}${unavailable('Hubungkan Google')}</div>`,'keamanan')}
    ${block('alert','Hapus akun',`<p>Penghapusan akun bersifat permanen dan mencakup post, media, akun terhubung, serta API key.</p>
      <p>Penghapusan mandiri belum tersedia. <a href="/docs/bantuan">Buka bantuan</a></p>${unavailable('Hapus akun')}`,'hapus-akun','danger')}`;
}

export function keyListView(keys) {
  return `<div class="split">
    ${block('gear','Buat API key',`<p>Gunakan nama yang menjelaskan tujuan integrasi. Simpan key setelah dibuat.</p>
      <form method="post"><label>Nama key<input name="name" value="Muse"></label>
      <div class="actions"><button class="primary" type="submit">Buat API key</button></div></form>`)}
    ${block('link','Panduan koneksi',`<p>Gunakan API key untuk menghubungkan aplikasi dengan BeresKonten.</p>
      <div class="options-stack"><a href="/docs/api-reference">Referensi REST API</a><a href="/dashboard/mcp">Hubungkan klien MCP</a><a href="/dashboard/integrations">Integrasi webhook dan OAuth</a></div>`)}
  </div>
  ${block('list','API key yang ada',keys.length ? `<ul class="account-list">${keys.map(r =>
    `<li><strong>${esc(r.name)}</strong><time>${esc(r.created_at)}</time></li>`).join('')}</ul>` : '<p>Belum ada API key. Buat key pertama lewat formulir di atas.</p>')}`;
}

export function newKeyView(key) {
  return block('check','API key berhasil dibuat',`
    ${note('Simpan sekarang. Key hanya ditampilkan sekali. Jangan bagikan kepada orang lain.')}
    <code class="key" id="created-key" tabindex="0">${esc(key)}</code>
    <div class="lineup">${copy('created-key','Salin API key')}<a href="/dashboard/api-key">Kembali ke daftar key</a></div>
    ${feedback('created-key')}
    <p>Gunakan header <code>Authorization: Bearer &lt;API_KEY&gt;</code> untuk REST API atau MCP di <code>/mcp</code>.</p>`);
}

export function billingView(user) {
  const plans = [['Starter','9.900','10 akun · 5 GB'],['Basic','14.900','25 akun · 10 GB'],['Pro','19.900','50 akun · 25 GB'],['Agency','99.000','200 akun · 100 GB']];
  return block('clock','Status langganan',`
    <div class="lineup"><strong>${user?.trial_active ? `Pro Trial · sisa ${esc(user.trial_days_left)} hari` : 'Masa uji coba tidak aktif'}</strong>
    <a href="/docs/paket">Panduan paket</a></div>
    <p>Pro Trial berlangsung 14 hari, dengan kuota 50 akun, penyimpanan 25 GB, post tanpa batas, serta akses API dan MCP.</p>
    ${note('Pembayaran, isi saldo, dan penggunaan voucher belum tersedia di halaman ini.')}
    <fieldset disabled><legend>Saldo & perpanjangan</legend><div class="options-stack">
      <div class="row wrap">${unavailable('Riwayat')}${unavailable('Top up')}</div>
      <label class="choice"><input type="checkbox">Perpanjang otomatis dari saldo</label>
      <div class="lineup align-end"><label>Kode voucher<input></label>${unavailable('Pakai')}</div>
    </div></fieldset>`) +
    block('list','Perbandingan paket',`
      <p>Gratis · 2 akun, 30 post per bulan, 1 GB, tanpa API dan MCP.</p>
      <div class="plans">${plans.map(([name,price,quota]) => `<div class="subtle"><h3>${name}</h3>
        <p class="price">Rp${price}<small> /bulan</small></p><p>${quota}</p></div>`).join('')}</div>
      <p>Periode bulanan, 3 bulan (hemat 7%), 6 bulan (hemat 10%), atau 12 bulan (hemat 17%). Metode pembayaran meliputi QRIS, VA, dan e-wallet.</p>`) +
    block('feed','Riwayat invoice','<p>Belum ada invoice yang ditampilkan.</p>');
}

// Brand marks from Simple Icons (https://simpleicons.org), bundled locally.
const brandPaths = {
  instagram: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
  facebook: 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z',
  threads: 'M18.263 11.097c-.03-3.486-1.92-5.586-5.111-5.586-2.13 0-3.922.963-4.863 2.499l2.062 1.438c.535-.843 1.272-1.543 2.628-1.543 1.528 0 2.318.85 2.544 2.431a15 15 0 0 0-2.236-.173c-4.125 0-6.068 1.867-6.068 4.336s1.943 3.99 4.804 3.99c3.139 0 5.013-2.115 5.781-4.735.798.361 1.348 1.204 1.348 2.47 0 3.387-3.907 5.232-7.22 5.232-4.885 0-8.077-3.207-8.077-8.424 0-6.392 4.223-10.487 9.9-10.487 3.808 0 5.69 1.671 6.97 3.914l2.108-1.475C21.44 2.078 18.331 0 13.663 0 6.227 0 1.168 5.277 1.168 12.934c0 7 4.953 11.066 10.856 11.066 4.878 0 9.809-2.846 9.809-7.716 0-2.545-1.46-4.231-3.569-5.187m-6.33 4.855c-1.077 0-2.026-.512-2.026-1.453 0-1.483 1.822-1.934 3.606-1.934.678 0 1.34.045 1.927.173-.422 1.927-1.671 3.215-3.508 3.214Z',
  tiktok: 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
  youtube: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
  linkedin: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.12.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 21.773.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.225 0z',
};
function socialMark(key) {
  const color = { instagram:'#C13584', facebook:'#0866FF', youtube:'#FF0033', linkedin:'#0A66C2' }[key] || '#101114';
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${color}"><path d="${brandPaths[key]}"/></svg>`;
}

export const connectButton = '<button type="button" class="bk-button bk-button--primary connect-trigger" aria-haspopup="dialog" aria-controls="connect-dialog">+ Hubungkan akun</button>';

export function accountsView(data = {}, notice = '', connect = {}) {
  const platforms = [
    ['instagram', 'Instagram', 'Business atau Creator', 'meta'],
    ['facebook', 'Facebook', 'Fanspage', 'meta'],
    ['threads', 'Threads', 'Profil Threads', 'threads'],
    ['tiktok', 'TikTok', 'Akun TikTok', 'tiktok'],
    ['youtube', 'YouTube', 'Channel', 'youtube'],
    ['linkedin', 'LinkedIn', 'Profil atau Page', 'linkedin'],
    ['pinterest', 'Pinterest', 'Akun bisnis / board', 'pinterest'],
  ];
  const accounts = data.data || [];
  const s = data.summary || {};
  const ready = s.active_accounts != null;
  const full = ready && s.account_limit != null && Number(s.active_accounts) >= Number(s.account_limit);
  const dateLabel = value => {
    const d = new Date(value);
    if (!value || isNaN(d.getTime())) return '—';
    return d.getUTCDate() + ' ' + 'Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des'.split(' ')[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  };
  const rows = accounts.map(a => {
    const platformName = platforms.find(p => p[0] === a.platform)?.[1] || a.platform;
    const initial = esc(String(a.name || '?').trim().charAt(0).toUpperCase() || '?');
    return `<li class="social-account">
    <span class="social-avatar">${a.picture_url ? `<img src="${esc(a.picture_url)}" alt="" loading="lazy">` : `<span aria-hidden="true">${initial}</span>`}<span class="social-platform" title="${esc(platformName)}">${brandPaths[a.platform] ? socialMark(a.platform) : platformIcon(a.platform)}</span></span>
    <span class="social-main"><strong>${esc(a.name || a.username || platformName)}</strong>${a.username ? `<small>${esc(a.username)}</small>` : ''}
      </span><span class="social-network">${esc(platformName)}</span><span class="social-date"><span class="date-prefix">Tersambung </span>${dateLabel(a.connected_since)}</span>
    <span class="state${a.status === 'active' ? ' active' : ''}">${esc(a.status_label || a.status)}</span>
    <form class="disconnect" method="post" action="/dashboard/accounts/disconnect" data-confirm="Putuskan koneksi ${esc(a.name)} dari BeresKonten?">
      <input type="hidden" name="id" value="${esc(a.id)}">
      <button type="submit" aria-label="Putuskan ${esc(a.name)}">Putuskan</button>
    </form></li>`;
  }).join('');
  const success = notice === 'Akun berhasil diputuskan.' || notice === 'Tautan sambung berhasil dicabut.' || Boolean(connect.created_url);
  const page = Number(data.page || 1);
  const pages = Number(data.total_pages || 1);
  const pageLink = (n, label) => `<a class="bk-button" data-account-page="${n}" href="/dashboard/accounts?page=${n}">${label}</a>`;
  const pagination = pages > 1 ? `<nav class="account-pages" aria-label="Halaman akun sosial">
    ${page > 1 ? pageLink(page-1,'Sebelumnya') : ''}<span>Halaman ${page} dari ${pages}</span>
    ${page < pages ? pageLink(page+1,'Berikutnya') : ''}</nav>` : '';
  return `<div class="bk-ui social-content"><p class="plan bk-help">${ready ? `<span>${esc(s.active_accounts)}${s.account_limit != null ? ' dari ' + esc(s.account_limit) : ''} akun aktif${s.plan_label ? ' · Paket ' + esc(s.plan_label) : ''}.</span>` : ''}
    <a href="/dashboard/billing">Ganti paket</a></p>
    ${notice ? `<p class="feedback" role="${success ? 'status' : 'alert'}">${esc(notice)}</p>` : ''}
    <p id="social-busy" role="status" hidden>Memuat…</p>
    <section class="bk-card social-panel"><h2 id="linked" class="bk-heading">Akun terhubung</h2>
    ${!ready ? `<div class="surface empty" role="alert">Daftar akun gagal dimuat. <a href="/dashboard/accounts">Coba lagi</a></div>` :
      !rows ? `<div class="surface empty"><p>Hubungkan akun sosial pertama untuk mulai menjadwalkan konten.</p>${connectButton}</div>` :
      `<div class="social-columns" aria-hidden="true"><span>Akun</span><span>Platform</span><span>Tersambung</span><span>Status</span><span>Aksi</span></div><ul class="social-list" aria-labelledby="linked">${rows}</ul>`}
    ${pagination}</section>
    <dialog class="bk-modal" id="connect-dialog" aria-labelledby="connect-title" aria-describedby="connect-note">
      <div class="connect-inner">
        <div class="connect-heading"><h2 id="connect-title">Hubungkan akun</h2>
          <button type="button" class="ico" id="connect-close" aria-label="Tutup" autofocus>${icon('x')}</button>
        </div>
        <p id="connect-error" role="alert" hidden></p>
        ${full ? '<p class="quota">Kuota akun paket ini sudah penuh. <a href="/dashboard/billing">Ganti paket</a></p>' : ''}
        <div class="connect-list">
          ${platforms.map(([key, name, type, provider]) => `<a class="connect-row" data-platform="${key}" ${full ? 'role="link" aria-disabled="true"' : `href="/auth/${provider}/start"`}>
            ${socialMark(key)}<span><strong>${name}</strong><small>${type}</small></span>
            <span class="connect-progress" role="status"></span>${icon('right')}
          </a>`).join('')}
        </div>
        <p id="connect-note">Instagram dan Facebook memakai koneksi Meta.</p>
        <button type="button" class="connect-row connect-link-row" id="connect-link-open"
          aria-haspopup="dialog" aria-controls="connect-link-dialog">
          ${icon('link')}<span><strong>Sambungkan lewat tautan</strong><small>Untuk HP/komputer lain atau klien</small></span>
          ${icon('right')}
        </button>
      </div>
    </dialog>
    <dialog class="bk-modal" id="connect-link-dialog" aria-describedby="link-help" aria-labelledby="connect-link-title">
      <div class="connect-inner">
        <div class="connect-heading"><h2 id="connect-link-title">Sambungkan lewat tautan</h2>
          <button type="button" class="ico" id="connect-link-close" aria-label="Tutup">${icon('x')}</button>
        </div>
        <p id="link-busy" role="status" hidden></p>
        ${connectLinkBlock(connect, full)}
      </div>
    </dialog></div>`;
}

// Backend connect with a link: form buat tautan sambung untuk dikirim ke
// perangkat lain/klien, tautan hasil tampil sekali, daftar aktif + cabut.
function connectLinkBlock(connect = {}, full = false) {
  const links = (connect.links || []).filter(l => l.status === 'pending');
  const workspaces = connect.workspaces || [];
  const platformName = p => ({ meta: 'Facebook / Instagram (Meta)', threads: 'Threads', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn', pinterest: 'Pinterest' }[p] || p);
  const rows = links.length ? `<ul class="account-list">${links.map(l =>
    `<li><strong>${esc(l.label || platformName(l.platform))}</strong>
    <span>${esc(platformName(l.platform))}${l.workspace_name ? ' · ' + esc(l.workspace_name) : ''} · ${l.single_use ? 'sekali pakai' : 'bisa dipakai ulang'} · berlaku sampai ${esc(String(l.expires_at).slice(0, 10))}</span>
    <form method="post" action="/dashboard/accounts/connect-link/revoke" data-confirm="Cabut tautan sambung ini?">
      <input type="hidden" name="id" value="${esc(l.id)}">
      <button class="bk-button" type="submit">Cabut</button></form></li>`).join('')}</ul>` : '';
  return `<div class="connect-link-card">
    <p id="link-help" class="bk-help">Kirim tautan ke perangkat lain atau ke klien. Mereka bisa menyambungkan akun ke workspace kamu tanpa masuk ke BeresKonten.</p>
    ${connect.created_url ? `<div class="link-result"><label>Tautan sambung (hanya ditampilkan sekali)<input class="bk-input" id="connect-link" value="${esc(connect.created_url)}" readonly></label>${copy('connect-link', 'Salin tautan')}</div>${feedback('connect-link')}` : ''}
    ${full ? '<p class="quota">Kuota akun penuh. <a href="/dashboard/billing">Ganti paket</a></p>' : `<form class="connect-link-form" method="post" action="/dashboard/accounts/connect-link"><div class="connect-link-grid">
      <label>Platform<select class="bk-input" name="platform">
        <option value="instagram">Instagram (Business atau Creator)</option>
        <option value="facebook">Facebook (Fanspage)</option>
        <option value="threads">Threads</option>
        <option value="tiktok">TikTok</option>
        <option value="youtube">YouTube (Channel)</option>
        <option value="linkedin">LinkedIn (Profil atau Page)</option>
        <option value="pinterest">Pinterest (Akun bisnis / board)</option>
      </select></label>
      ${workspaces.length > 1 ? `<label>Workspace<select class="bk-input" name="workspace_id">${workspaces.map(w =>
        `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join('')}</select></label>` : ''}
      <label>Label (opsional)<input class="bk-input" name="label" maxlength="80" placeholder="Misalnya, untuk klien Lemari Muslim"></label>
      <label>Berlaku selama<select class="bk-input" name="expires_hours">
        <option value="24">1 hari</option>
        <option value="72" selected>3 hari</option>
        <option value="168">7 hari</option>
        <option value="720">30 hari</option>
      </select></label>
      ${choices('Pemakaian', radios('usage', [['single', 'Sekali pakai'], ['reusable', 'Bisa dipakai ulang']], 'single'))}
      <div class="actions"><button class="bk-button bk-button--primary" type="submit">Buat tautan sambung</button></div>
    </div></form>`}
    ${rows ? `<h3>Tautan aktif</h3>${rows}` : ''}
  </div>`;
}

export function workspacesView(workspaces = [], notice = '') {
  const rows = workspaces.length ? `<ul class="account-list">${workspaces.map(w =>
    `<li><strong>${esc(w.name)}</strong><span>${esc(w.colour)} · ${esc(w.timezone)} · ${esc(w.account_count ?? 0)} akun${w.is_default ? ' · Aktif' : ''}</span></li>`).join('')}</ul>`
    : '<p>Belum ada workspace.</p>';
  return `${notice ? `<p class="notice" role="status">${esc(notice)}</p>` : ''}` +
    block('dash','Workspace kamu',`<p>Grup akun untuk posting sebagai satu brand. Tiap workspace punya akun, jadwal, dan anggota sendiri.</p>${rows}<a href="/dashboard/members">Lihat anggota dan peran</a>`) +
    block('plus','Workspace baru',`<form method="post" action="/dashboard/workspaces"><div class="options-stack">
      <label>Nama workspace<input name="name" required maxlength="80" placeholder="Misalnya, Brand Indonesia"></label>
      ${choices('Warna',radios('colour',['Default','Biru','Hijau','Kuning','Merah','Ungu','Pink','Cyan'].map(v=>[v,v]),'Default'))}
      <label>Zona waktu<select name="timezone"><option>Asia/Jakarta</option><option>Asia/Tokyo</option></select></label>
      <div class="actions"><button class="primary" type="submit">Buat workspace</button></div></div></form>`);
}

export function membersView(user, data = {}) {
  const ws = data.workspace || {};
  const role = data.your_role || 'owner';
  const members = data.members || [];
  const invites = data.pending_invites || [];
  const workspaces = data.workspaces || [];
  const roleLabel = r => ({ owner: 'Owner', admin: 'Admin', member: 'Member' }[r] || r);
  const wsLinks = workspaces.length > 1
    ? `<div class="row wrap">${workspaces.map(w =>
        `<a href="/dashboard/members?workspace_id=${esc(w.id)}">${esc(w.name)} (${esc(roleLabel(w.role))})</a>`).join('')}</div>` : '';
  const memberRows = members.length ? `<ul class="account-list">${members.map(m =>
    `<li><strong>${esc(m.name || m.email)}</strong><span>${esc(m.email)} · ${esc(roleLabel(m.role))}${m.user_id === user?.id ? ' · Kamu' : ''}</span>${
      role === 'owner' && m.role !== 'owner'
        ? `<form method="post" action="/dashboard/members/remove"><input type="hidden" name="workspace_id" value="${esc(ws.id)}"><input type="hidden" name="member_id" value="${esc(m.id)}"><button type="submit">Keluarkan</button></form>` : ''}</li>`).join('')}</ul>`
    : '<p>Belum ada anggota.</p>';
  const inviteRows = invites.length ? `<ul class="account-list">${invites.map(i =>
    `<li><strong>${esc(i.email)}</strong><span>${esc(roleLabel(i.role))} · berlaku sampai ${esc(String(i.expires_at).slice(0, 10))}</span>${
      role === 'owner'
        ? `<form method="post" action="/dashboard/members/revoke"><input type="hidden" name="workspace_id" value="${esc(ws.id)}"><input type="hidden" name="invite_id" value="${esc(i.id)}"><button type="submit">Cabut undangan</button></form>` : ''}</li>`).join('')}</ul>` : '';
  const inviteBlock = role === 'owner'
    ? block('mail','Undang anggota',`${data.notice ? `<p class="notice" role="status">${esc(data.notice)}</p>` : ''}
      ${data.invite_link ? `<div class="lineup align-end"><label>Tautan undangan<input id="invite-link" value="${esc(data.invite_link)}" readonly></label>${copy('invite-link','Salin tautan')}</div>${feedback('invite-link')}` : ''}
      <form method="post" action="/dashboard/members/invite"><input type="hidden" name="workspace_id" value="${esc(ws.id)}">
      <fieldset><legend>Undangan berlaku selama 7 hari</legend><div class="options-stack">
      <label>Email<input type="email" name="email" required placeholder="nama@contoh.id"></label>
      ${choices('Peran',radios('role',[['admin','Admin'],['member','Member']],'member'))}
      <div class="actions"><button class="primary" type="submit">Buat undangan</button></div></div></fieldset></form>
      ${inviteRows ? `<h3>Undangan menunggu</h3>${inviteRows}` : ''}`)
    : block('mail','Undang anggota',note('Hanya pemilik workspace yang bisa mengundang anggota.'));
  return block('user',`Anggota workspace${ws.name ? ' · ' + esc(ws.name) : ''}`,`${wsLinks}${memberRows}
    <div class="sets">${entry('Owner','Pemilik workspace. Mengundang, mencabut undangan, dan mengeluarkan anggota.')}
    ${entry('Admin','Anggota dengan peran admin.')}
    ${entry('Member','Anggota biasa.')}</div>`)
    + inviteBlock;
}

export function integrationsView() {
  const events = ['Post terbit','Post gagal','Post terjadwal','Post dihapus','Akun terhubung','Akun terputus','Akun perlu hubung ulang'];
  return block('link','Webhook',`<p>Terima pemberitahuan peristiwa BeresKonten melalui permintaan POST ke server kamu.</p>
    ${note('Penambahan webhook dari halaman ini belum tersedia.')}
    <fieldset disabled><legend>Konfigurasi webhook</legend><div class="options-stack">
    <label>URL tujuan<input type="url" placeholder="https://server-kamu.example/webhook"></label>
    ${choices('Peristiwa',events.map(e=>`<label class="choice"><input type="checkbox"> ${e}</label>`).join(''))}
    ${unavailable('Tambah webhook')}</div></fieldset><a href="/docs/api/webhook">Panduan webhook</a>`)
    + block('gear','Aplikasi OAuth','<p>Belum ada aplikasi yang ditampilkan.</p>');
}

export function mcpView() {
  return block('link','Koneksi MCP',`<p>Hubungkan asisten AI untuk membantu penjadwalan, statistik, dan komentar.</p>
    <div class="lineup align-end"><label>URL server MCP<input id="server" value="https://bereskonten.pages.dev/mcp" readonly></label>
    ${copy('server','Salin URL')}</div>${feedback('server')}`)
    + block('list','Cara menghubungkan',`<ol><li>Tambahkan URL di atas sebagai konektor khusus pada klien MCP.</li>
    <li>Ikuti petunjuk autentikasi di klien yang digunakan.</li><li>Minta asisten menampilkan statistik atau jadwal konten.</li></ol>
    <p>Claude · ChatGPT · Grok · Gemini · Cursor · Codex · Windsurf · OpenClaw · Hermes</p>
    <div class="row wrap"><a href="/docs/mcp">Panduan MCP</a><a href="/dashboard/api-key">Kelola API key</a></div>`);
}

export function affiliateView() {
  return block('user','Program afiliasi',`<p>Komisi 20% dari pembayaran teman yang kamu ajak masuk ke saldo BeresKonten.</p>
    ${note('Tautan referral pribadi belum tersedia.')}
    <a href="/dashboard/billing">Lihat langganan</a>`) + block('chart','Referral kamu','<p>Belum ada referral, konversi, atau komisi yang ditampilkan.</p>');
}

