// Server-rendered dashboard. Keep the session, D1 queries and scheduling in index.js.
import { userProfileHtml } from './google-auth.js';
import { appFrame, shellStyles } from './shell.js';
import { dashboardClient } from './dashboard-client.js';
import { icon, platformIcon } from './dashboard-icons.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const platforms = new Map([
  ['facebook', ['Facebook Fanspage', '/auth/meta/start']],
  ['instagram', ['Instagram', '/auth/meta/start']],
  ['threads', ['Threads', '/auth/threads/start']],
  ['tiktok', ['TikTok', '/auth/tiktok/start']],
  ['youtube', ['YouTube', '/auth/youtube/start']], ['linkedin', ['LinkedIn']], ['x', ['X']],
  ['telegram', ['Telegram']], ['discord', ['Discord']], ['pinterest', ['Pinterest']],
]);
const statusLabels = new Map([
  ['scheduled', ['Terjadwal', 0]], ['published', ['Terbit', 1]],
  ['draft', ['Draf', 2]], ['failed', ['Gagal', 3]],
  ['partially_published', ['Terbit sebagian', 2]], ['action_required', ['Perlu tindakan', 2]],
  ['action_needed', ['Perlu tindakan', 2]], ['cancelled', ['Dibatalkan', 4]],
  ['expired', ['Kedaluwarsa', 4]], ['sending', ['Mengirim', 0]],
  ['unknown', ['Belum pasti', 4]], ['needs_reauth', ['Perlu login', 3]],
]);
const label = key => platforms.get(key)?.[0] || key || 'Akun';
const account = d => d.name || d.username || label(d.platform);
const wib = value => {
  if (!value || !Number.isFinite(Date.parse(value))) return '';
  return new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16);
};
function ids(value) {
  try {
    const items = Array.isArray(value) ? value : JSON.parse(value);
    return Array.isArray(items) ? items : [];
  } catch { return []; }
}
function publicMedia(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

function summary(posts, counts, today) {
  // Each line tracks creation dates in the visible sample, never invented trends.
  const days = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(today) - (6 - i) * 86400000).toISOString().slice(0, 10));
  return ['scheduled','published','draft','failed'].map((status, i) => {
    const values = days.map(day => posts.filter(p => p.status === status && wib(p.created_at).startsWith(day)).length);
    const peak = Math.max(1, ...values);
    const line = values.map((v, j) => (j ? 'L' : 'M') + (j * 20) + ' ' + (36 - 30 * v / peak)).join(' ');
    const color = ['#526fee','#15aa7e','#ed9d25','#eb526e'][i];
    return `<a class="stat" href="#post-terakhir" data-filter="${status}" style="--accent:${color};--tint:${color}18">
      <span class="row"><span class="stamp">${icon(['clock','check','edit','alert'][i])}</span>${statusLabels.get(status)[0]}</span>
      <strong>${Number(counts[status]) || 0}</strong>
      <svg class="spark" viewBox="0 0 120 44" preserveAspectRatio="none" aria-hidden="true">
        <title>Post terbaru yang dibuat 7 hari terakhir (WIB) · ${values.join(', ')}</title>
        <defs><linearGradient id="g${i}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>
        <path fill="url(#g${i})" d="${line} V44 H0Z"/><path d="${line}" stroke="${color}" stroke-width="2" fill="none"/>
      </svg></a>`;
  }).join('');
}

function postRow(p, byId) {
  const targets = ids(p.destination_ids).map(id => byId.get(id)).filter(Boolean);
  const names = targets.map(d => label(d.platform) + ' · ' + account(d)).join(', ') || 'Tujuan tidak tersedia';
  const keys = [...new Set(targets.map(d => d.platform))];
  const title = String(p.text || '').trim() || 'Konten tanpa teks';
  const [state, tone] = statusLabels.get(p.status) || [p.status || 'Tanpa status', 4];
  const when = wib(p.scheduled_at);
  const date = when ? new Date(when.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('id-ID', {
    day:'numeric', month:'short', year:'numeric', timeZone:'Asia/Jakarta',
  }) : '';
  const media = publicMedia(p.media_url);
  const photo = media && !/\.(mp4|webm|mov)(\?|$)/i.test(media);
  return `<tr data-status="${esc(p.status)}" data-day="${when.slice(0,10)}" data-when="${when}" data-platform="${esc(keys.join(' '))}">
    <td><div class="row">
      <span class="thumb">${icon(photo ? 'photo' : 'feed')}${photo ? `<img loading="lazy" referrerpolicy="no-referrer" src="${esc(media)}" alt="">` : ''}</span>
      <div class="grow"><button class="plain title" type="button" data-detail>${esc(title)}</button>
        <div class="network">${keys.slice(0,3).map(platformIcon).join('')}<span class="cut">${esc(keys.length ? label(keys[0]) + (targets.length > 1 ? ' +' + (targets.length - 1) : '') : names)}</span></div>
      </div></div>
      <template><div class="stack">
        <b>${esc(names)}</b><p class="caption">${esc(title)}</p>
        ${p.text ? '<button type="button" data-copy-text>Salin caption</button><span role="status" class="meta"></span>' : ''}
        <p>${esc(state)} · ${when ? date + ' ' + when.slice(11) + ' WIB' : 'Tanpa jadwal'}</p>
        ${media ? `<a class="rose" href="${esc(media)}" target="_blank" rel="noopener noreferrer">Buka media</a>` : ''}
        ${p.status === 'failed' ? '<p class="note">Periksa koneksi akun dan status pengiriman sebelum membuat post baru. <a href="#akun">Lihat koneksi akun</a></p>' : ''}
      </div></template>
    </td>
    <td>${when ? `${date} <div class="meta">${when.slice(11).replace(':','.')}</div>` : '—'}</td>
    <td><span class="tag s${tone}">${esc(state)}</span></td>
    <td><button data-detail class="ico" aria-label="Detail konten ${esc(title.slice(0,56))}">${icon('more')}</button></td>
  </tr>`;
}

function accounts(destinations, detailed = false) {
  const keys = new Set([...destinations.map(d => d.platform), ...platforms.keys()]);
  return [...keys].slice(0, detailed ? keys.size : Math.max(4, new Set(destinations.map(d => d.platform)).size)).map(key => {
    const selected = destinations.filter(d => d.platform === key);
    const url = platforms.get(key)?.[1];
    const names = selected.map(d => esc(account(d))).join(', ');
    return `<div class="between wrap">
      <div class="row">${platformIcon(key)}<div>${esc(label(key))}${detailed && names ? `<div class="meta">${names}</div>` : ''}</div></div>
      <div class="row wrap">
        ${selected.length ? '<span class="tag s1">Terhubung</span>' : ''}
        ${url && (detailed || !selected.length)
          ? `<a class="plain rose" href="${url}">${selected.length ? 'Hubungkan lagi' : 'Hubungkan'}</a>`
          : !selected.length ? '<span class="meta">Belum tersedia</span>' : ''}
      </div></div>`;
  }).join('');
}

function composer(destinations) {
  const options = destinations.map(d => `<option value="${esc(d.id)}">${esc(label(d.platform))} · ${esc(account(d))}</option>`).join('');
  return `<section id="buat-post" class="box pad stack panel">
    <h2>Buat post</h2>
    ${options ? `<form method="post" action="/dashboard/schedule" class="stack" id="schedule">
      <div class="formgrid">
        <div class="stack">
          <label class="field">Akun tujuan<select id="f-tujuan" name="destination_id" required>${destinations.length > 1 ? '<option value="">Pilih satu akun</option>' : ''}${options}</select></label>
          <label class="field">Caption<textarea id="f-caption" name="caption" aria-describedby="length" rows="6" placeholder="Tulis caption kontenmu…" maxlength="2200" required></textarea></label>
          <small id="length">0 / 2200 karakter</small>
          <label class="field">URL media publik (opsional)<input type="url" id="f-media" name="media_url" placeholder="https://…" pattern="https?://.+" title="Gunakan URL HTTP atau HTTPS"></label>
          <label class="field">Jadwal tayang (WIB)<input type="datetime-local" id="f-jadwal" name="scheduled_at" step="60" aria-describedby="when-hint"></label>
          <small id="when-hint">Tanpa jadwal, post langsung masuk antrean. Waktu mengikuti WIB.</small>
          <div class="row wrap"><button type="button" class="tiny" id="date-from-grid" hidden></button>
            <button type="button" class="plain rose" id="clear-time" hidden>Kosongkan jadwal</button></div>
        </div>
        <div class="preview stack"><h3>Pratinjau</h3><div class="box">
          <div class="pad" id="preview-account"></div>
          <img id="preview-image" hidden alt="Pratinjau media" referrerpolicy="no-referrer">
          <p class="pad caption" id="preview-caption"></p></div>
          <small id="preview-note" role="status"></small><span id="preview-date" class="meta"></span>
        </div>
      </div>
      <div class="actions"><button type="button" data-dismiss>Tutup</button>
        <button type="submit" class="primary" id="send">${icon('calendar')}<span>Jadwalkan</span></button></div>
    </form>` : '<p>Hubungkan akun tujuan sebelum membuat post.</p><a class="primary" href="#akun">Hubungkan akun</a>'}
    </section>`;
}


function panels({ destinations, posts, user, counts, activity }) {
  const max = Math.max(1, ...activity.map(a => a.count));
  const bars = activity.map(a => `<i title="${esc(a.day)} · ${Number(a.count)} post" style="height:${100 * a.count / max}%"></i>`).join('');
  const steps = [
    [destinations.length, '#akun', 'Hubungkan akun platform'],
    [counts.total, '#buat-post', 'Jadwalkan post pertama'],
    [counts.apiKeys, '/dashboard/mcp', 'Hubungkan AI lewat MCP'],
  ];
  const media = [...new Set(posts.map(p => publicMedia(p.media_url)).filter(Boolean))];
  const links = [...new Set(posts.flatMap(p => String(p.text || '').match(/https:\/\/[^\s<>"]+/gi) || [])
    .map(publicMedia).filter(Boolean))];
  return `<div id="panels">
    ${composer(destinations)}
    <section id="akun" class="box channels panel">
      <div class="between"><h2>Koneksi akun</h2><a class="plain rose" href="/dashboard/accounts">Kelola akun</a></div>
      ${accounts(destinations, true)}
    </section>
    <section id="profil" class="box pad panel"><h2>Profil</h2>${userProfileHtml(user)}
      <a href="/dashboard/settings">Profil & preferensi</a> · <a href="/dashboard/billing">Langganan</a>
    </section>
    <section id="panduan" class="box pad stack panel">
      <h2>Mulai di BeresKonten · ${steps.filter(s => s[0]).length}/3</h2>
      ${steps.map(([done, href, text]) => `<a href="${href}">${done ? '✓' : '○'} ${text}</a>`).join('')}
      <h3>Panduan & akses</h3>
      <a href="/docs/api-reference">Panduan API</a><a href="/dashboard/api-key">API key</a>
      <a href="/dashboard/affiliate">Ajak & dapatkan</a><a href="/dashboard/integrations">Integrasi</a>
      <a href="/dashboard/accounts">Kelola koneksi akun sosial</a>
      <a href="/dashboard/members">Anggota</a><a href="/dashboard/billing">Paket & tagihan</a>
    </section>
    <section id="linimasa" class="box pad stack panel">
      <h2>Linimasa</h2>
      <p class="muted">Post terbit dan terbit sebagian dari antrean terbaru, diurutkan menurut jadwal WIB.</p>
      <div class="history-list">${posts.map((p, i) => ({p, i})).filter(({p}) =>
        ['published','partially_published'].includes(p.status))
        .sort((a,b) => wib(b.p.scheduled_at).localeCompare(wib(a.p.scheduled_at)))
        .map(({p, i}) => `<button type="button" class="history-post" data-row="${i}">
          <small>${wib(p.scheduled_at).replace('T',' ') || 'Jadwal tidak tercatat'} · ${statusLabels.get(p.status)[0]}</small>
          <span>${esc(p.text || 'Konten tanpa teks')}</span>
        </button>`).join('') || '<p>Belum ada post yang terbit di antrean terbaru.</p>'}</div>
      <a href="#post-terakhir">Lihat semua status</a>
    </section>
    <section id="aktivitas" class="box pad stack panel"><h2>Aktivitas 30 hari terakhir</h2>
      <div class="bars" role="img" aria-label="Jumlah post dibuat per hari (UTC)">${bars}</div>
      <p>${activity.reduce((sum, a) => sum + Number(a.count), 0)} post dibuat dalam 30 hari terakhir (UTC).</p>
      <details class="activity-values"><summary>Rincian harian</summary>
        <dl>${activity.map(a => `<div><dt>${esc(a.day)}</dt><dd>${Number(a.count)} post</dd></div>`).join('')}</dl>
      </details>
      <h3>Status seluruh post</h3>
      <div class="metric-list">${['scheduled','published','draft','failed'].map(k =>
        `<div><span>${statusLabels.get(k)[0]}</span><strong>${Number(counts[k]) || 0}</strong></div>`).join('')}</div>
      <p class="muted">Status lain, termasuk terbit sebagian, bisa dilihat di filter antrean.</p>
    </section>
    <section id="ide" class="box pad stack panel"><h2>Papan ide</h2>
      <p>Pilih draf untuk menyalin caption ke post baru. Draf asli tetap tersimpan.</p>
      ${posts.filter(p => p.status === 'draft').map(p => `<button class="reuse" data-caption>${esc(p.text)}</button>`).join('') || '<p class="muted">Belum ada draf di antrean terbaru.</p>'}
      <div class="row wrap"><a class="primary" href="#buat-post">Buat post</a><a href="/docs/ide">Panduan ide konten</a></div>
    </section>
    <section id="media" class="box pad stack panel"><h2>Pustaka media</h2>
      <p>Pilih media dari post terbaru untuk digunakan kembali.</p>
      <label class="field">Cari media<input type="search" data-library-search placeholder="Nama file atau domain"></label>
      <small role="status" data-library-count></small>
      ${media.map(url => `<button class="asset-row" type="button" data-media="${esc(url)}">
        ${icon(/\.(mp4|webm|mov)(\?|$)/i.test(url) ? 'feed' : 'photo')}
        <span><strong>${esc(new URL(url).pathname.split('/').pop() || 'Media')}</strong>
        <small>${esc(new URL(url).hostname)}</small></span><span>Gunakan</span></button>`).join('') || '<p class="muted">Belum ada media HTTPS di antrean terbaru.</p>'}
      <a href="/docs/media">Panduan media</a>
    </section>
    <section id="tautan" class="box pad stack panel"><h2>Tautan singkat</h2>
      <p>Salin atau buka tautan HTTPS yang sudah ada di caption terbaru.</p>
      <label class="field">Cari tautan<input type="search" data-library-search placeholder="Kata kunci atau domain"></label>
      <small role="status" data-library-count></small>
      ${links.map(url => `<div class="link-item"><div class="row">
        <a class="grow" href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(url)}<span class="sr-only"> (tab baru)</span></a>
        <button class="tiny" data-copy-link type="button">Salin</button></div><small role="status"></small></div>`).join('') || '<p class="muted">Tidak ada tautan di caption terbaru.</p>'}
      <a href="/docs/link">Panduan tautan singkat</a>
    </section>
  </div>`;
}

export function dashboardHomeHtml({ user, destinations = [], counts = {}, posts = [], activity = [], ok = '' }) {
  const now = new Date();
  const today = wib(now).slice(0,10);
  const localDate = now.toLocaleDateString('id-ID', { weekday:'long', day:'numeric', month:'short', year:'numeric', timeZone:'Asia/Jakarta' });
  const byId = new Map(destinations.map(d => [d.id, d]));
  const statusOptions = [...new Set([...Array.from(statusLabels.keys()).slice(0,4), ...posts.map(p => p.status)])];
  const scope = counts.total > posts.length ? `Filter dan kalender mencakup ${posts.length} post terbaru dari ${Number(counts.total)} post.` : '';
  return `<!doctype html>
<html lang="id"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Dasbor · BeresKonten</title><link rel="icon" href="/favicon.ico">
  <link rel="apple-touch-icon" href="/bereskonten-app.png">
  <style>${shellStyles}</style>
</head><body id="dasbor" data-today="${today}">
${appFrame({ user, total: destinations.length, counts })}
  <div id="view">
    <div class="heading between">
      <div><h1>Dasbor</h1><p>Konten tayang, urusan beres.</p></div>
      <a class="date-link with" href="#kalender">${icon('calendar')}${esc(localDate)}${icon('down')}</a>
    </div>
    ${ok ? `<p class="notice" role="status">${esc(ok)}</p>` : ''}
    <section class="stats" aria-label="Semua post menurut status">${summary(posts, counts, today)}</section>
    <div class="cols">
      <section id="post-terakhir" class="box">
        <div class="boxt between">
          <h2 id="queue-title" tabindex="-1">Antrean konten</h2>
          <button id="filter-toggle" class="tiny" aria-controls="filters" aria-expanded="false">${icon('filter')}Filter</button>
        </div>
        ${scope ? `<p class="scope meta">${scope}</p>` : ''}
        <div id="filter-summary" class="row wrap" hidden></div>
        <div id="filters" class="row wrap" hidden>
          <input id="query" type="search" placeholder="Cari konten…" aria-label="Cari konten">
          <select id="status" aria-label="Filter status"><option value="">Semua status</option>
            ${statusOptions.map(s => `<option value="${esc(s)}">${esc(statusLabels.get(s)?.[0] || s)}</option>`).join('')}
          </select>
          <select id="platform" aria-label="Filter platform"><option value="">Semua platform</option>
            ${[...new Set(destinations.map(d => d.platform))].map(k => `<option value="${esc(k)}">${esc(label(k))}</option>`).join('')}
          </select>
          <input type="date" aria-label="Tanggal tayang WIB" id="day">
          <button class="plain rose" id="reset">Reset</button>
        </div>
        <div class="tablewrap" tabindex="0" role="region" aria-label="Antrean konten, gulir untuk melihat semua kolom">
          <table aria-label="Antrean konten"><thead><tr><th scope="col">Konten</th><th scope="col">Jadwal (WIB)</th><th scope="col">Status</th><th aria-label="Aksi"></th></tr></thead>
          <tbody>${posts.map(p => postRow(p, byId)).join('')}</tbody></table>
          <div class="empty" id="empty" ${posts.length ? 'hidden' : ''}>${posts.length ? 'Tidak ada post terbaru yang sesuai dengan filter.' : 'Belum ada post.'}
            <button class="tiny" id="empty-reset" type="button" hidden>Hapus filter</button>
            <a class="plain rose" href="${destinations.length ? '#buat-post' : '#akun'}">${destinations.length ? 'Buat post' : 'Hubungkan akun'}</a></div>
        </div>
        <div class="between paging"><span class="meta" id="range" role="status"></span><div class="row" id="pages"></div></div>
      </section>
      <div class="stack rail">
        <section id="kalender" class="box cal">
          <div class="between"><h2 id="month" aria-live="polite">Kalender</h2><div class="row">
            <button class="ico" id="prev" aria-label="Bulan sebelumnya">${icon('left')}</button>
            <button class="ico" id="next" aria-label="Bulan berikutnya">${icon('right')}</button>
          </div></div>
          <div class="week" id="week"></div>
          <div class="day-note" id="day-note" role="status" hidden></div>
          <div class="between calfooter"><button id="today" class="plain">Hari ini</button>
            <button id="all-days" class="plain rose">Semua tanggal</button></div>
        </section>
        <section class="box channels"><div class="between"><h2>Koneksi akun</h2><a href="#akun" class="plain rose">Kelola</a></div>
          ${accounts(destinations)}
        </section>
      </div>
    </div>
    ${panels({ destinations, posts, counts, user, activity })}
  </div>
</main>
<a href="#buat-post" class="primary float">${icon('plus')}Buat post</a>
<dialog id="popup" aria-label="Detail"><button id="close" class="ico" aria-label="Tutup">${icon('x')}</button><div id="content"></div></dialog>
<script>${dashboardClient}</script>
</body></html>`;
}

