// Presentation only. Keep action, method, input names and option values aligned with the existing forms.
import { escapeUI as esc } from './ui-system.js';
import { icon, platformIcon } from './dashboard-icons.js';

function formatDate(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Tanggal tidak tersedia';
  return new Date(value).toLocaleString('id-ID', {
    timeZone:'Asia/Jakarta', year:'numeric', month:'short', day:'numeric',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23',
  }) + ' WIB';
}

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
        <label>Email<input autocomplete="email" name="email" type="email" inputmode="email" value="${esc(v.email ?? user?.email)}"></label>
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
      <form method="post"><label>Nama key<input name="name" placeholder="Contoh: Integrasi konten" autocomplete="off" required></label>
      <div class="actions"><button class="primary" type="submit">Buat API key</button></div></form>`)}
    ${block('link','Panduan koneksi',`<p>Gunakan API key untuk menghubungkan aplikasi dengan BeresKonten.</p>
      <div class="options-stack"><a href="/docs/api-reference">Referensi REST API</a><a href="/dashboard/mcp">Hubungkan klien MCP</a></div>`)}
  </div>
  ${block('list','API key yang ada',keys.length ? `<ul class="account-list">${keys.map(r =>
    `<li><strong>${esc(r.name)}</strong><time datetime="${esc(r.created_at)}">${formatDate(r.created_at)}</time></li>`).join('')}</ul>` : '<p>Belum ada API key. Buat key pertama lewat formulir di atas.</p>')}`;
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
  return block('clock','Status langganan',`
    <div class="lineup"><strong>${user?.trial_active ? `Pro Trial · sisa ${esc(user.trial_days_left)} hari` : 'Masa uji coba tidak aktif'}</strong>
    <a href="/docs/paket">Panduan paket</a></div>
    <p>Masa uji coba Pro berlangsung 14 hari. Lihat paket yang direncanakan sebelum memilih layanan.</p>
    ${note('Pembayaran, isi saldo, dan penggunaan voucher belum tersedia di halaman ini.')}`) +
    block('list','Paket & harga',`
      <p>Bandingkan kuota akun, jumlah unggahan, serta estimasi biaya bulanan dan tahunan di halaman harga BeresKonten.</p>
      <div class="lineup"><a class="primary" href="/#harga">Bandingkan paket</a><span class="meta">Harga rencana peluncuran</span></div>`) +
    block('feed','Riwayat invoice','<p>Belum ada invoice yang ditampilkan.</p>');
}

export function accountsView() {
  const items = [['instagram','Instagram Business atau Creator','meta'],['facebook','Facebook Fanspage','meta'],
    ['threads','Threads','threads'],['tiktok','TikTok','tiktok'],['youtube','YouTube','youtube']];
  return block('link','Hubungkan akun sosial',`
    <p>Instagram dan Fanspage memakai koneksi Meta. Pilih Hubungkan untuk masuk melalui halaman resmi platform.</p>
    <ul class="account-list">${items.map(([iconKey,name,provider]) =>
      `<li><strong class="with">${platformIcon(iconKey)}${name}</strong>
      <a href="/auth/${provider}/start" aria-label="Hubungkan ${name}">Hubungkan</a></li>`).join('')}</ul>
    <a class="primary" href="/dashboard#akun">Lihat koneksi di dasbor</a>`)
    + block('idea','Platform lain','<p>Koneksi langsung LinkedIn, X, Telegram, Discord, dan Pinterest belum tersedia dari halaman ini.</p>');
}

export function workspacesView(workspaces = [], notice = '') {
  const rows = workspaces.length ? `<ul class="account-list">${workspaces.map(w =>
    `<li><div class="workspace-name"><strong>${esc(w.name)}</strong>
        <span class="meta">${esc(w.colour)} · ${esc(w.timezone)} · ${esc(w.account_count ?? 0)} akun${w.is_default ? ' · Utama' : ''}</span></div>
        <a href="/dashboard/members?workspace_id=${encodeURIComponent(w.id)}" aria-label="Lihat anggota ${esc(w.name)}">Lihat anggota</a></li>`).join('')}</ul>`
    : '<p>Belum ada workspace.</p>';
  return `${notice ? `<p class="${notice === 'Workspace berhasil dibuat.' ? 'notice' : 'preview-msg'}" role="status">${esc(notice)}</p>` : ''}` +
    block('dash','Workspace kamu',`<p>Grup akun untuk posting sebagai satu brand. Tiap workspace punya akun, jadwal, dan anggota sendiri.</p>${rows}<a href="/dashboard/members">Lihat anggota dan peran</a>`) +
    block('plus','Workspace baru',`<form method="post" action="/dashboard/workspaces"><div class="options-stack">
      <label>Nama workspace<input name="name" required minlength="2" maxlength="80" placeholder="Misalnya, Brand Indonesia"></label>
      ${choices('Warna',radios('colour',['Default','Biru','Hijau','Kuning','Merah','Ungu','Pink','Cyan'].map(v=>[v,v]),'Default'))}
      <label>Zona waktu<select name="timezone"><option>Asia/Jakarta</option><option>Asia/Tokyo</option></select></label>
      <div class="actions"><button class="primary" type="submit">Buat workspace</button></div></div></form>`);
}

export function membersView(user, data = {}) {
  const ws = data.workspace || {};
  const role = data.your_role;
  if (!ws.id || !role) {
    return block('alert','Daftar anggota belum tersedia', `
      <p role="alert">${esc(data.notice || 'Pilih workspace untuk membuka daftar anggotanya.')}</p>
      <a href="/dashboard/workspaces">Pilih workspace</a>`);
  }
  const members = data.members || [];
  const invites = data.pending_invites || [];
  const workspaces = data.workspaces || [];
  const roleLabel = r => ({ owner: 'Owner', admin: 'Admin', member: 'Member' }[r] || r);
  const wsLinks = workspaces.length > 1
    ? `<div class="row wrap">${workspaces.map(w =>
        `<a href="/dashboard/members?workspace_id=${encodeURIComponent(w.id)}" ${w.id === ws.id ? 'aria-current="page"' : ''}>${esc(w.name)} (${esc(roleLabel(w.role))})</a>`).join('')}</div>` : '';
  const memberRows = members.length ? `<ul class="account-list">${members.map(m =>
    `<li><strong>${esc(m.name || m.email)}</strong><span>${esc(m.email)} · ${esc(roleLabel(m.role))}${m.user_id === user?.id ? ' · Kamu' : ''}</span>${
      role === 'owner' && m.role !== 'owner'
        ? `<form method="post" action="/dashboard/members/remove" data-confirm="Keluarkan ${esc(m.name || m.email)} dari ${esc(ws.name)}?"><input type="hidden" name="workspace_id" value="${esc(ws.id)}"><input type="hidden" name="member_id" value="${esc(m.id)}"><button type="submit">Keluarkan</button></form>` : ''}</li>`).join('')}</ul>`
    : '<p>Belum ada anggota.</p>';
  const inviteRows = invites.length ? `<ul class="account-list">${invites.map(i =>
    `<li><strong>${esc(i.email)}</strong><span>${esc(roleLabel(i.role))} · berlaku sampai ${formatDate(i.expires_at)}</span>${
      role === 'owner'
        ? `<form method="post" action="/dashboard/members/revoke" data-confirm="Cabut undangan untuk ${esc(i.email)}?"><input type="hidden" name="workspace_id" value="${esc(ws.id)}"><input type="hidden" name="invite_id" value="${esc(i.id)}"><button type="submit">Cabut undangan</button></form>` : ''}</li>`).join('')}</ul>` : '';
  const inviteBlock = role === 'owner'
    ? block('mail','Undang anggota',`${data.invite_link ? `<div class="lineup align-end"><label>Tautan undangan untuk penerima<input id="invite-link" value="${esc(data.invite_link)}" readonly></label>${copy('invite-link','Salin tautan')}</div>${feedback('invite-link')}` : ''}
      <form method="post" action="/dashboard/members/invite"><input type="hidden" name="workspace_id" value="${esc(ws.id)}">
      <fieldset><legend>Undangan berlaku selama 7 hari</legend><div class="options-stack">
      <label>Email<input type="email" name="email" required placeholder="nama@contoh.id"></label>
      ${choices('Peran',radios('role',[['admin','Admin'],['member','Member']],'member'))}
      <div class="actions"><button class="primary" type="submit">Buat undangan</button></div></div></fieldset></form>
      ${inviteRows ? `<h3>Undangan menunggu · ${invites.length}</h3>${inviteRows}` : ''}`)
    : block('mail','Undang anggota',note('Hanya pemilik workspace yang bisa mengundang anggota.'));
  return block('user',`Anggota workspace${ws.name ? ' · ' + esc(ws.name) : ''}`,`${data.notice ? `<p class="${data.invite_link ? 'notice' : 'preview-msg'}" role="status">${esc(data.notice)}</p>` : ''}${wsLinks}<p>Peran kamu · <strong>${esc(roleLabel(role))}</strong></p>${memberRows}
    <div class="sets">${entry('Owner','Pemilik workspace. Mengundang, mencabut undangan, dan mengeluarkan anggota.')}
    ${entry('Admin','Anggota dengan peran admin.')}
    ${entry('Member','Anggota biasa.')}</div>`)
    + inviteBlock;
}

export function integrationsView() {
  const events = ['Post terbit','Post gagal','Post terjadwal','Post dihapus','Akun terhubung','Akun terputus','Akun perlu hubung ulang'];
  return block('link','Webhook',`<p>Terima pemberitahuan peristiwa BeresKonten melalui permintaan POST ke server kamu.</p>
    ${note('Penambahan webhook dari halaman ini belum tersedia.')}
    <details><summary>Contoh pengaturan webhook</summary><fieldset disabled><legend>Konfigurasi webhook</legend><div class="options-stack">
    <label>URL tujuan<input type="url" placeholder="https://server-kamu.example/webhook"></label>
    ${choices('Peristiwa',events.map(e=>`<label class="choice"><input type="checkbox"> ${e}</label>`).join(''))}
    ${unavailable('Tambah webhook')}</div></fieldset></details><a href="/docs/api/webhook">Panduan webhook</a>`)
    + block('gear','Aplikasi OAuth','<p>Belum ada aplikasi yang ditampilkan.</p>');
}

export function mcpView() {
  return block('link','Koneksi MCP',`<p>Hubungkan asisten AI untuk membantu penjadwalan, statistik, dan komentar.</p>
    <div class="lineup align-end"><label>URL server MCP<input id="server" value="https://bereskonten.pages.dev/mcp" readonly></label>
    ${copy('server','Salin URL')}</div>${feedback('server')}`)
    + block('list','Cara menghubungkan',`<ol><li>Tambahkan URL di atas sebagai konektor khusus pada klien MCP.</li>
    <li>Ikuti petunjuk autentikasi di klien yang digunakan.</li><li>Minta asisten menampilkan statistik atau jadwal konten.</li></ol>
    <p class="subtle">Contoh permintaan setelah terhubung<br><strong>“Tampilkan jadwal konten minggu ini.”</strong></p>
    <div class="row wrap"><a href="/docs/mcp">Panduan MCP</a><a href="/dashboard/api-key">Kelola API key</a></div>`);
}

export function affiliateView() {
  return block('user','Program afiliasi',`<p>Komisi 20% dari pembayaran teman yang kamu ajak masuk ke saldo BeresKonten.</p>
    ${note('Tautan referral pribadi belum tersedia. Kamu bisa melihat status paket di halaman Langganan.')}
    <a href="/dashboard/billing">Lihat langganan</a>`) + block('chart','Referral kamu','<p>Belum ada referral, konversi, atau komisi yang ditampilkan.</p>');
}

