import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { icon } from '../../../packages/ui/src/dashboard-icons.js';
import { profileStyles } from './profile-settings-styles.js';
import { profileClient } from './profile-settings-client.js';

const sections = [
  ['profil','Profil','user'], ['keamanan','Keamanan','key'], ['mode','Mode','panel'],
  ['jam-posting','Jam tayang','clock'], ['preferensi','Preferensi','gear'],
  ['notifikasi','Notifikasi','bell'], ['hapus-akun','Hapus akun','alert']
];
const notifications = [
  ['Post gagal','Post gagal diterbitkan'], ['Akun perlu hubung ulang','Akun perlu dihubungkan ulang'],
  ['Rekap mingguan','Rekap mingguan'], ['Post outlier','Post dengan performa tidak biasa'],
  ['Mulai','Panduan memulai'], ['Pengumuman BeresKonten','Pengumuman BeresKonten']
];
const field = (label,name,attrs) => `<label class="bk-field">${label}<input class="bk-input" name="${name}" ${attrs}></label>`;
const choose = (label,name,options,current) => `<label class="bk-field">${label}
  <select class="bk-input" name="${name}">${options.map(option=>{
    const [value,text] = Array.isArray(option) ? option : [option,option];
    return `<option value="${esc(value)}"${value===current?' selected':''}>${esc(text)}</option>`;
  }).join('')}</select></label>`;
function timezone(label,name,current='Asia/Jakarta') {
  const local = [['Asia/Jakarta','WIB · Jakarta'],['Asia/Makassar','WITA · Makassar'],['Asia/Jayapura','WIT · Jayapura']];
  const zones = Intl.supportedValuesOf?.('timeZone') || [];
  const rest = [...new Set([current,...zones])].filter(z=>!local.some(([key])=>key===z));
  return choose(label,name,[...local,...rest],current);
}
function form(content,button,action='/dashboard/settings') {
  return `<form method="post" action="${action}" data-save>
    ${content}
    <div class="pf-row pf-actions"><p role="status" tabindex="-1"></p>
      <button class="bk-button bk-button--primary" type="submit">${button}</button></div>
  </form>`;
}

function security(v) {
  const password = v.has_password ? `<details>
    <summary>Ganti kata sandi</summary>
    ${form(`<p>Gunakan minimal 8 karakter. Setelah disimpan, sesi di perangkat lain akan berakhir.</p>
      ${field('Kata sandi saat ini','current_password','type="password" autocomplete="current-password" required')}
      <div class="pf-grid">
        ${field('Kata sandi baru','new_password','type="password" autocomplete="new-password" minlength="8" required')}
        ${field('Konfirmasi kata sandi baru','confirm_password','type="password" autocomplete="new-password" minlength="8" required')}
      </div>`,'Simpan kata sandi','/dashboard/settings/password')}
    </details>` : '<p>Akun ini belum memiliki kata sandi. Gunakan metode masuk yang sudah terhubung.</p>';
  return `<div>${password}</div>
    <div class="pf-row pf-line"><div><strong>Google</strong>
      <p>${v.google_connected?esc(v.google_email || 'Akun Google terhubung'):'Hubungkan Google untuk masuk dengan akun yang sama.'}</p></div>
      ${v.google_connected?'<span class="pf-good">Terhubung</span>':'<a class="bk-button" href="/auth/google/connect">Hubungkan Google</a>'}
    </div>`;
}

function slot({time='',label=''}={}) {
  return `<div class="pf-slot">
    ${field('Waktu tayang','posting_time',`type="time" required step="60" value="${esc(time)}"`)}
    ${field('Label (opsional)','posting_label',`maxlength="40" placeholder="Mis. Pagi" value="${esc(label)}"`)}
    <button type="button" class="bk-button" data-remove aria-label="Hapus jam tayang ${esc(time)}">Hapus</button>
  </div>`;
}
function schedule(v) {
  const rows = v.posting_times || [];
  const zone = v.workspace_timezone || 'Asia/Jakarta';
  const next = v.next_queue?.scheduled_at;
  const stamp = next ? new Date(next).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:zone}) : '';
  return form(`<p>Jam tayang berlaku untuk seluruh ruang kerja. Hanya pemilik atau admin yang dapat mengubahnya.</p>
    <input type="hidden" name="workspace_id" value="${esc(v.workspace_id || 'main')}">
    ${timezone('Zona waktu ruang kerja','workspace_timezone',zone)}
    <div class="pf-next"><strong>Jadwal antrean berikutnya</strong>
      <p>${stamp?esc(stamp+' · '+zone):rows.length?'Waktu tayang berikutnya belum tersedia.':'Belum ada jam tayang. Tambahkan waktu tayang untuk menggunakan antrean otomatis.'}</p></div>
    <div class="pf-list">${rows.map(slot).join('')}</div>
    <template>${slot()}</template>
    <div class="pf-row"><button type="button" class="bk-button" data-add>${icon('plus')}Tambah jam tayang</button>
      <span role="status" data-count>${rows.length} dari 12 jadwal</span></div>
    <p>Pilih waktu yang berbeda untuk setiap jadwal. Penambahan dan penghapusan berlaku setelah disimpan.</p>`,'Simpan jam tayang');
}

function danger(v,email) {
  return `<p>Akun BeresKonten, ruang kerja milikmu, dan data terkait akan dihapus permanen. Anggota lain akan kehilangan akses ke ruang kerja tersebut.</p>
    <div><button type="button" class="bk-button pf-remove" aria-haspopup="dialog" id="pf-open">Hapus akun…</button></div>
    <dialog class="bk-card" id="pf-dialog" aria-labelledby="pf-confirm" aria-describedby="pf-warning">
      <form action="/account/delete" method="post">
        <h2 class="bk-heading" id="pf-confirm">Hapus akun permanen?</h2>
        <p id="pf-warning">Kamu akan menghapus akun <strong>${esc(email)}</strong>, termasuk ruang kerja milikmu, post, dan koneksi akun. Tindakan ini tidak dapat dibatalkan.</p>
        ${field('Ketik hapus untuk mengonfirmasi','confirm','required autocomplete="off" autocapitalize="none" pattern="hapus" title="Ketik hapus dengan huruf kecil"')}
        ${v.has_password?field('Kata sandi saat ini','password','type="password" required autocomplete="current-password"'):''}
        <p role="alert" tabindex="-1"></p>
        <div class="pf-row"><button type="button" class="bk-button" autofocus data-cancel>Batal</button>
          <button type="submit" class="bk-button pf-final">Hapus permanen</button></div>
      </form>
    </dialog>`;
}

export function settingsView(user, v={}, saved=false) {
  const name = v.name ?? user.name ?? '';
  const email = v.email || user.email || '';
  const mode = v.mode || 'creator';
  const panels = {
    profil:form(`<div class="pf-row"><div class="pf-person">
        <span aria-hidden="true">${esc(Array.from(name.trim() || email)[0]?.toUpperCase())}</span>
        <div><strong>${esc(email)}</strong><p>${user.email_verified_at?'Email terverifikasi':'Verifikasi email belum tercatat'}</p></div>
      </div><a href="/auth/logout">Keluar</a></div>
      <div class="pf-grid">
        ${field('Nama tampilan','name',`required maxlength="80" autocomplete="name" value="${esc(name)}"`)}
        ${timezone('Zona waktu pribadi','timezone',v.timezone)}
      </div>`,'Simpan profil'),
    keamanan:security(v),
    mode:form(`<fieldset><legend>Sesuaikan ringkasan dasbor dan menu utama.</legend>
      <div class="pf-grid">${[['creator','Kreator & Bisnis','Fokus pada konten, akun sosial, dan jadwal tayang.'],
        ['developer','Pengembang','Akses cepat ke kunci API, integrasi, dan MCP.']].map(([id,title,desc])=>`
        <label class="pf-choice"><input type="radio" name="mode" value="${id}"${mode===id?' checked':''}>
          <span><strong>${title}</strong><small>${desc}</small></span></label>`).join('')}</div></fieldset>`,'Simpan mode'),
    'jam-posting':schedule(v),
    preferensi:form(`<div class="pf-grid">
      ${choose('Bahasa','lang',[['id','Bahasa Indonesia'],['en','Bahasa Inggris']],v.lang)}
      ${choose('Tema','theme',['Ikuti mode','Terang','Gelap','Sistem'],v.theme)}
      ${choose('Warna aksen','accent',['Navy',['Pink','Merah muda'],'Ungu','Oranye','Monokrom'],v.accent || 'Navy')}
      ${choose('Hapus media setelah terbit','media_delete',['Langsung','1 hari','7 hari','30 hari'],v.media_delete ?? '30 hari')}
      </div><p>Tema dan aksen diterapkan setelah preferensi disimpan.</p>`,'Simpan preferensi'),
    notifikasi:form(`<fieldset><legend>Pilih jenis pemberitahuan yang ingin kamu terima.</legend>
      <div class="pf-grid">${notifications.map(([key,label])=>`<label class="pf-choice">
        <input type="hidden" name="notif_${key}" value="0">
        <input type="checkbox" name="notif_${key}" value="1"${v['notif_'+key]?' checked':''}>${label}</label>`).join('')}</div>
      </fieldset>`,'Simpan notifikasi'),
    'hapus-akun':danger(v,email)
  };
  return `<style>${profileStyles}</style><div class="bk-ui pf" id="pf">
    <nav class="bk-card" aria-label="Di halaman ini"><strong>Di halaman ini</strong>
      <div>${sections.map(([key,label])=>`<a href="#${key}">${label}</a>`).join('')}</div>
    </nav>
    <div class="pf-main">
      ${v.error?`<p class="bk-card" role="alert">${esc(String(v.error).replaceAll('Jam posting','Jam tayang').replaceAll('jam posting','jam tayang'))}</p>`:saved?'<p class="bk-card pf-good" role="status">Pengaturan tersimpan.</p>':''}
      ${sections.map(([key,title,glyph])=>`<section class="bk-card" id="${key}" tabindex="-1" aria-labelledby="pf-${key}">
        <h2 class="bk-heading" id="pf-${key}">${icon(glyph)}${title}</h2>${panels[key]}
      </section>`).join('')}
    </div>
    <script>${profileClient}</script>
  </div>`;
}
