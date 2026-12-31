import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { icon } from '../../../packages/ui/src/dashboard-icons.js';
import { calendarClient } from './dashboard-calendar-client.js';

const names = {instagram:'Instagram',facebook:'Facebook',tiktok:'TikTok',youtube:'YouTube',
  threads:'Threads',linkedin:'LinkedIn',telegram:'Telegram',pinterest:'Pinterest',x:'X'};
const platform = key => Object.hasOwn(names,key) ? names[key] : key || 'Lainnya';
const label = d => (d.name || d.username || 'Akun sosial')+' · '+platform(d.platform);
const dialog = (id,title,content) => `<dialog class="bk-modal" id="${id}" aria-labelledby="${id}-title">
  <div class="cal-head"><h2 class="bk-heading" id="${id}-title">${title}</h2>
    <button type="button" class="bk-button" data-close aria-label="Tutup">${icon('x')}</button>
  </div>${content}</dialog>`;

export function calendar({month, calendar, destinations=[], report, error}, statuses) {
  if (error || !Array.isArray(calendar?.data)) return `<div class="bk-ui bk-card" role="alert">${esc(error || 'Kalender tidak tersedia.')}
    <a class="bk-button" href="/dashboard/calendar">Muat ulang</a></div>`;
  const targets = new Map(destinations.map(d=>[d.id,d]));
  const events = calendar.data.map(e=>{
    const ids = [...new Set([...(e.destination_ids || []), ...(e.deliveries || []).map(d=>d.destination_id)])];
    const accounts = ids.map(id=>targets.get(id)).filter(Boolean);
    return {date:e.date, text:e.text || 'Post tanpa caption', status:statuses[e.status] || e.status,
      time:e.scheduled_at ? new Date(e.scheduled_at).toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}) : '',
      ids:accounts.map(d=>String(d.id)), names:accounts.map(label)};
  });
  const payload = JSON.stringify({month,events}).replaceAll('<','\\u003c');
  const options = destinations.map(d=>`<option data-platform="${esc(d.platform)}" value="${esc(d.id)}">${esc(label(d))}</option>`).join('');
  const networks = [...new Set(destinations.map(d=>d.platform))].map(key=>`<option value="${esc(key)}">${esc(platform(key))}</option>`).join('');
  const compose = options ? `<form class="bk-stack" method="post" action="/dashboard/schedule">
    <label class="bk-field">Akun tujuan (wajib)<select class="bk-input" name="destination_id" required><option value="">Pilih akun</option>${options}</select></label>
    <label class="bk-field">Jadwal tayang (WIB)<input class="bk-input" type="datetime-local" step="60" name="scheduled_at" aria-describedby="cal-date-note" required></label>
    <p id="cal-date-note" class="bk-help" hidden>Waktu awal sudah lewat. Pilih tanggal dan jam yang akan datang sebelum menyimpan.</p>
    <label class="bk-field">Caption (wajib)<textarea class="bk-input" name="caption" rows="4" maxlength="2200" required></textarea></label>
    <label class="bk-field">URL media (opsional)<input class="bk-input" name="media_url" type="url" placeholder="https://"></label>
    <button class="bk-button bk-button--primary">Jadwalkan</button></form>` :
    '<p>Hubungkan akun sebelum menjadwalkan post.</p><a class="bk-button" href="/dashboard/accounts">Hubungkan akun</a>';
  const csv = `<form class="bk-stack" method="post" enctype="multipart/form-data">
    <input type="hidden" name="action" value="import">
    <p class="bk-help">Baris pertama harus berisi nama kolom berikut. URL media opsional.</p>
    <code>text,scheduled_at,destination_ids,media_url</code>
    <p class="bk-help">Contoh waktu WIB <code>2027-01-15T09:00:00+07:00</code>. Pisahkan beberapa ID akun dengan titik koma.</p>
    <details><summary>ID akun tujuan</summary>${destinations.map(d=>`<p>${esc(label(d))}<br><code>${esc(d.id)}</code></p>`).join('') || 'Belum ada akun.'}</details>
    <label class="bk-field">Berkas CSV (wajib)<input class="bk-input" type="file" name="csv" accept=".csv,text/csv" required></label>
    <button class="bk-button bk-button--primary">Impor jadwal</button></form>`;
  return `<div class="bk-ui bk-stack bk-calendar">
    <noscript>Aktifkan JavaScript untuk menampilkan kalender interaktif.</noscript>
    ${report ? `<div role="status" class="bk-card">Impor CSV · ${report.created} berhasil, ${report.failed} gagal. ${report.rows ? 'Periksa baris '+esc(report.rows)+'.' : ''}</div>` : ''}
    <div class="cal-head">
      <div class="cal-switch" role="group" aria-label="Tampilan kalender">
        <button type="button" data-view="month">Bulan</button><button type="button" data-view="week">Minggu</button>
      </div>
      <div class="bk-row">
        <button type="button" class="bk-button" id="cal-import" aria-haspopup="dialog">Impor CSV</button>
        <button type="button" class="bk-button bk-button--primary" id="cal-new" aria-haspopup="dialog">${icon('plus')} Buat post</button>
      </div>
    </div>
    <section class="bk-card cal-panel" aria-labelledby="cal-title">
      <div class="cal-tools">
        <div class="cal-head"><h2 class="bk-heading" id="cal-title" tabindex="-1" aria-live="polite"></h2>
          <div class="bk-row">
            <button class="bk-button" id="cal-prev" aria-label="Periode sebelumnya">${icon('left')}</button>
            <button class="bk-button" id="cal-today">Hari ini</button>
            <button class="bk-button" id="cal-next" aria-label="Periode berikutnya">${icon('right')}</button>
          </div>
        </div>
        <div class="cal-filters">
          <label class="bk-field">Platform<select id="cal-platform" class="bk-input"><option value="">Semua platform</option>${networks}</select></label>
          <label class="bk-field">Akun<select id="cal-account" class="bk-input"><option value="">Semua akun</option>${options}</select></label>
          <button id="cal-reset" class="bk-button">Atur ulang</button>
        </div>
        <p class="bk-help" id="cal-summary" role="status"></p>
        <button class="bk-button" id="cal-retry" hidden>Coba lagi</button>
      </div>
      <div id="cal-grid" role="region" aria-labelledby="cal-title" aria-describedby="cal-summary"></div>
    </section>
    <section class="bk-card" id="cal-agenda" aria-label="Agenda"></section>
    ${dialog('cal-compose','Buat post',compose)}
    ${dialog('cal-csv','Impor CSV',csv)}
    <script type="application/json" id="cal-source">${payload}</script>
    <script>${calendarClient}</script>
  </div>`;
}
