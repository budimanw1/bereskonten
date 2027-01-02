import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { platformIcon } from '../../../packages/ui/src/dashboard-icons.js';
import { composeClient } from './dashboard-compose-client.js';

const networks = {
  instagram:'Instagram', facebook:'Facebook', threads:'Threads', tiktok:'TikTok',
  youtube:'YouTube', linkedin:'LinkedIn', pinterest:'Pinterest', telegram:'Telegram', x:'X', discord:'Discord'
};

function target(d) {
  const supported = Object.hasOwn(networks,d.platform);
  const network = supported ? networks[d.platform] : d.platform;
  const name = d.name || d.username || d.id;
  const handle = d.username && d.username !== name ? ' · '+d.username : '';
  return `<label class="cp-target">
    <input type="checkbox" data-id="${esc(d.id)}" data-net="${esc(d.platform)}"
      data-label="${esc(name+handle+' · '+network)}" ${supported?'':'disabled'}>
    ${platformIcon(d.platform)}
    <span><strong>${esc(name)}</strong><small>${esc(network+handle)}${supported?'':' · Belum didukung'}</small></span>
  </label>`;
}

function queueInfo(slot,times,message) {
  if (!slot) return `<p class="bk-help">${esc(message?.replaceAll('jam posting','jam tayang') || 'Jadwal antrean belum tersedia.')}</p>`;
  const next = new Date(slot.scheduled_at).toLocaleString('id-ID',{
    timeZone:slot.timezone, dateStyle:'medium', timeStyle:'short'
  });
  return `<p><strong>${esc(next)}</strong> · ${esc(slot.timezone)}</p>
    <p class="bk-help">${esc(times?.workspace_name || 'Workspace')} · ${slot.posting_times.map(t=>esc(t.time+(t.label?' ('+t.label+')':''))).join(' · ')}</p>
    <p class="bk-help">Perkiraan slot kosong berikutnya. Sistem memilih ulang slot saat disimpan.</p>`;
}

export function compose({destinations=[], slot, times, queueMessage, error}) {
  if (error || !destinations.length) return `<section class="bk-ui bk-card bk-stack">
    <h2 class="bk-heading">${error?'Editor belum dapat dimuat':'Belum ada akun yang dapat dipilih'}</h2>
    <p${error?' role="alert"':''}>${error?'Periksa koneksi internet dan muat ulang editor.':'Hubungkan akun sosial untuk mulai menyusun post.'}</p>
    <div class="bk-row"><a class="bk-button bk-button--primary" href="/dashboard/accounts">Periksa akun sosial</a>
    <a class="bk-button" href="/dashboard/compose">Muat ulang</a></div></section>`;

  return `<div class="bk-ui cp" id="cp" data-recovery-workspace="${esc(slot?.workspace_id || times?.workspace_id || '')}" data-workspace="${esc(slot?.workspace_id)}">
    <noscript>Aktifkan JavaScript untuk menyusun dan mengirim post.</noscript>
    <div id="cp-editor" class="cp-layout">
      <section class="bk-card cp-box cp-accounts" aria-labelledby="cp-targets">
        <div class="cp-between"><h2 class="bk-heading" id="cp-targets">Akun tujuan</h2>
          <span class="cp-count" id="cp-total" role="status">0 dipilih</span></div>
        ${destinations.length>6?'<input type="search" id="cp-find" class="bk-input" aria-label="Cari akun atau platform" placeholder="Cari akun atau platform">':''}
        <div class="cp-targets" role="group" aria-labelledby="cp-targets">${destinations.map(target).join('')}</div>
        <div class="bk-help" id="cp-none" hidden><span role="status">Tidak ada akun yang cocok.</span> <button class="bk-button" type="button" id="cp-clear">Hapus pencarian</button></div>
      </section>
      <section class="bk-card cp-box cp-content" aria-labelledby="cp-write">
        <div class="cp-between"><h2 class="bk-heading" id="cp-write">Konten</h2>
          <span class="bk-help" id="cp-count"></span></div>
        <label class="bk-field">Versi caption<select class="bk-input" id="cp-version"><option value="">Semua akun</option></select></label>
        <label class="bk-field"><span id="cp-label">Caption utama</span>
          <textarea class="bk-input" rows="7" id="cp-text" aria-describedby="cp-tip cp-count cp-recovery" placeholder="Tulis caption untuk semua akun…"></textarea>
          <small id="cp-recovery" class="bk-help">Simpan draf untuk melanjutkan nanti. Media tidak ikut dalam cadangan teks.</small></label>
        <details hidden id="cp-backup">
          <summary style="min-height:2.75rem;cursor:pointer">Cadangan caption di tab ini</summary>
          <p class="bk-help">Hanya versi caption yang sedang dibuka. Berlaku 30 menit atau sampai post disimpan, dikirim, atau kamu keluar. Jangan cadangkan data pribadi atau rahasia di perangkat bersama.</p>
          <div class="cp-between">
            <button type="button" class="bk-button" id="cp-keep">Cadangkan teks</button>
            <button type="button" class="bk-button" id="cp-restore" hidden>Pulihkan teks</button>
            <button type="button" class="bk-button" id="cp-forget" hidden>Hapus cadangan</button>
          </div>
          <p role="status" class="bk-help" id="cp-backup-note"></p>
        </details>
        <div class="cp-between"><p class="bk-help" id="cp-tip"></p>
          <button class="bk-button" type="button" id="cp-reset" hidden>Gunakan caption utama</button></div>
        <label class="bk-field">URL media<textarea class="bk-input" rows="3" inputmode="url" id="cp-url" placeholder="Satu URL HTTPS per baris. TikTok carousel maksimal 35 foto berurutan." aria-describedby="cp-media"></textarea></label>
        <p class="bk-help" id="cp-media"></p>
      </section>
      <section class="bk-card cp-box cp-tiktok" id="cp-tiktok" aria-labelledby="cp-tiktok-title" hidden>
        <h2 class="bk-heading" id="cp-tiktok-title">Pengaturan TikTok</h2>
        <p class="bk-help">Creator-info dibaca langsung dari TikTok. Pilih privasi sendiri; tidak ada pilihan bawaan. Sandbox tetap dibatasi TikTok sampai audit lolos.</p>
        <div id="cp-tiktok-panels" class="cp-box"></div>
      </section>
      <section class="bk-card cp-box cp-preview" aria-labelledby="cp-preview">
        <h2 class="bk-heading" id="cp-preview">Pratinjau</h2>
        <p class="bk-help" id="cp-prompt">Pilih akun tujuan untuk melihat versi yang akan dikirim.</p>
        <div class="cp-box" id="cp-sample" hidden>
          <select class="bk-input" id="cp-look" aria-label="Akun pratinjau"></select>
          <div class="cp-paper"><div class="cp-byline" id="cp-author"></div>
            <p id="cp-copy" tabindex="0"></p><p class="bk-help" id="cp-file"></p></div>
          <p class="bk-help" id="cp-info"></p>
          <p class="bk-help">Tampilan akhir mengikuti platform. Media tidak dimuat di sini.</p>
        </div>
      </section>
      <section class="bk-card cp-box cp-plan" aria-labelledby="cp-when">
        <h2 class="bk-heading" id="cp-when">Waktu tayang</h2>
        <div class="cp-options" role="group" aria-labelledby="cp-when">
          <label><input type="radio" name="cp-mode" value="date" checked>Atur jadwal</label>
          <label><input type="radio" name="cp-mode" value="queue">Antrean</label>
          <label><input type="radio" name="cp-mode" value="now">Sekarang</label>
        </div>
        <label class="bk-field" id="cp-manual">Tanggal dan waktu (WIB)
          <input type="datetime-local" class="bk-input" id="cp-date" step="60"></label>
        <div class="cp-inset" id="cp-queue" hidden>${queueInfo(slot,times,queueMessage)}
          <a href="/dashboard/settings" target="_blank" rel="noopener">Atur jam tayang di tab baru</a></div>
        <p class="bk-help" id="cp-now" hidden>Periksa tujuan sebelum mengonfirmasi. Waktu tayang mengikuti proses pengiriman platform.</p>
        <div class="cp-inset" id="cp-auth" hidden>
          <label class="bk-field">Kunci API dengan izin tulis<input type="password" autocomplete="off" spellcheck="false" id="cp-key" class="bk-input" aria-describedby="cp-access"></label>
          <p class="bk-help" id="cp-access"><span id="cp-access-note"></span> Kunci tidak disimpan.
            <a href="/dashboard/api-key" target="_blank" rel="noopener">Kelola kunci di tab baru</a></p>
        </div>
        <div id="cp-error" role="alert" tabindex="-1" hidden></div>
        <div class="cp-between cp-actions"><button class="bk-button" type="button" id="cp-draft" disabled>Simpan draf</button>
          <button class="bk-button bk-button--primary" type="button" id="cp-send" disabled>Jadwalkan</button></div>
        <p id="cp-progress" role="status" class="bk-help"></p>
      </section>
    </div>
    <section id="cp-done" class="bk-card cp-box" tabindex="-1" hidden>
      <h2 id="cp-result" class="bk-heading"></h2><p id="cp-detail"></p>
      <div class="bk-row"><a class="bk-button bk-button--primary" id="cp-status" href="/dashboard/queue">Lihat antrean</a>
        <a class="bk-button" href="/dashboard/compose">Buat post lagi</a></div>
    </section>
    <dialog id="cp-dialog" aria-labelledby="cp-title" class="bk-card">
      <div class="cp-box">
        <h2 id="cp-title" class="bk-heading">Terbitkan sekarang?</h2>
        <p>Pengiriman akan dimulai setelah dikonfirmasi. Post yang sudah tayang tidak dapat ditarik dari sini.</p>
        <ul id="cp-review" tabindex="0" aria-label="Daftar tujuan dan caption"></ul>
        <div class="cp-between cp-actions"><button type="button" class="bk-button" id="cp-cancel" autofocus>Kembali</button>
          <button type="button" class="bk-button bk-button--primary" id="cp-confirm">Terbitkan sekarang</button></div>
      </div>
    </dialog>
    <script>${composeClient}</script>
  </div>`;
}
