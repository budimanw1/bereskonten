import { agencyPanel } from './asset-panels.js';
import { maskedKeyId, safeKeyName } from '../../../packages/shared/src/key-metadata.js';
import { webhookPanel } from './webhook-panel.js';
import { displayAccount } from '../../../packages/ui/src/account-label.js';
// Presentation only. Keep action, method, input names and option values aligned with the existing forms.
import { connectButton } from '../../../packages/ui/src/connect-button.js';
import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { icon, platformIcon } from '../../../packages/ui/src/dashboard-icons.js';

function block(glyph, title, content, id = '', extra = '') {
  return `<section class="block ${extra}"${id ? ` id="${id}"` : ''}>
    <h2>${icon(glyph)}${title}</h2>${content}</section>`;
}
const note = text => `<p class="preview-msg">${text}</p>`;
const choices = (legend, children) => `<fieldset><legend>${legend}</legend><div class="choices">${children}</div></fieldset>`;
const copy = (id, label) => `<button type="button" data-copy="${id}" aria-describedby="${id}-status">${label}</button>`;
const feedback = id => `<p role="status" id="${id}-status"></p>`;
const entry = (name, text) => `<div class="subtle"><h3>${name}</h3><p>${text}</p></div>`;
const radios = (name, options, current) => options.map(([value, text]) =>
  `<label class="choice"><input type="radio" name="${name}" value="${value}"${value === current ? ' checked' : ''}>${text}</label>`).join('');
export { settingsView } from './profile-settings.js';

export function keyListView(keys) {
  return `<div class="split">
    ${block('gear','Buat API key',`<p>Gunakan nama yang menjelaskan tujuan integrasi. Simpan key setelah dibuat.</p>
      <form id="key-create" method="post" action="/dashboard/api-key"><label>Nama kunci<input name="name" required maxlength="80" placeholder="Misalnya Integrasi toko" autocomplete="off"></label>
      <div class="actions"><button class="primary" type="submit">Buat API key</button></div></form>
      <p role="status" id="key-progress"></p>${newKeyView()}`)}
    ${block('link','Panduan koneksi',`<p>Gunakan API key untuk menghubungkan aplikasi dengan BeresKonten.</p>
      <div class="options-stack"><a href="/docs/api-reference">Referensi REST API</a><a href="/dashboard/mcp">Hubungkan klien MCP</a><a href="/dashboard/integrations">Integrasi webhook dan OAuth</a></div>`)}
  </div>
  ${block('list','API key yang ada',keys.length ? `<ul class="account-list">${keys.map(r =>
    `<li><div><strong>${esc(safeKeyName(r.name))}</strong>
      <p>ID ${maskedKeyId(r.id)} · Izin ${esc(r.scopes || 'read,write')} · ${r.revoked_at?'Dicabut':Date.parse(r.expires_at)<=Date.now()?'Kedaluwarsa':'Aktif'}</p>
      <small>Dibuat ${esc(r.created_at)} · Terakhir dipakai ${esc(r.last_used_at || 'belum tercatat')} · Berakhir ${esc(r.expires_at || 'tidak ditentukan')}</small>
      ${r.revoked_at ? '' : `<form method="post" action="/dashboard/api-key/revoke"><input type="hidden" name="id" value="${esc(String(r.id).slice(0,8))}"><button type="submit">Cabut kunci</button></form>`}
    </div></li>`).join('')}</ul>` : '<p>Belum ada API key. Buat key pertama lewat formulir di atas.</p>')}
  <script>(() => {
    const form=document.getElementById('key-create');
    const submit=form.querySelector('button');
    const panel=document.getElementById('one-time-key');
    const output=document.getElementById('created-key');
    const message=document.getElementById('key-progress');
    let left=false;
    window.addEventListener('pagehide',()=>{left=true;});
    window.addEventListener('pageshow',e=>{if(e.persisted) location.replace('/dashboard/api-key');});
    form.onsubmit=async e=>{
      e.preventDefault();
      if (submit.disabled) return;
      submit.disabled=true;
      message.textContent='Membuat kunci…';
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),20000);
      try {
        const res=await fetch(form.action,{
          method:'POST',body:new FormData(form),headers:{accept:'application/json'},
          signal:controller.signal,mode:'same-origin',cache:'no-store',redirect:'error'
        });
        if (!res.ok) throw new Error();
        const data=await res.json();
        if (left) return;
        if (!data.api_key || !data.id) throw new Error();
        output.textContent=data.api_key;
        document.getElementById('created-ref').textContent=data.id.slice(0,8)+'••••';
        message.textContent='Kunci dibuat. Salin sekarang.';
        panel.hidden=false;
        form.hidden=true;
        output.focus();
      } catch {
        message.textContent='Hasil belum terkonfirmasi. Muat ulang daftar sebelum membuat kunci lain.';
        submit.disabled=false;
      } finally { clearTimeout(timer); }
    };
  })();</script>`;
}

export function newKeyView(key='',id='') {
  return `<div id="one-time-key" ${key?'':'hidden'}>${block('check','API key berhasil dibuat',`
    ${note('Simpan sekarang. Key hanya ditampilkan sekali. Jangan bagikan kepada orang lain.')}
    <p>ID <span id="created-ref">${maskedKeyId(id)}</span></p>
    <code class="key" id="created-key" tabindex="0">${esc(key)}</code>
    <div class="lineup">${copy('created-key','Salin API key')}<a href="/dashboard/api-key">Kembali ke daftar key</a></div>
    ${feedback('created-key')}
    <p>Gunakan header <code>Authorization: Bearer &lt;API_KEY&gt;</code> untuk REST API atau MCP di <code>/mcp</code>.</p>`)}</div>
    <script>
      (() => {
        const clear=()=>{
          document.getElementById('created-key').textContent='';
          document.getElementById('one-time-key').hidden=true;
        };
        addEventListener('pagehide',clear);
        addEventListener('storage',e=>{if (!e.key || e.key==='bk.choices.v1.clear') clear();});
        document.addEventListener('bk-account-removed',clear);
      })();
    </script>`;
}

export { billingView } from './billing-view.js';

// Brand marks from Simple Icons (https://simpleicons.org), bundled locally.
const brandPaths = {
  instagram: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
  facebook: 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z',
  threads: 'M18.263 11.097c-.03-3.486-1.92-5.586-5.111-5.586-2.13 0-3.922.963-4.863 2.499l2.062 1.438c.535-.843 1.272-1.543 2.628-1.543 1.528 0 2.318.85 2.544 2.431a15 15 0 0 0-2.236-.173c-4.125 0-6.068 1.867-6.068 4.336s1.943 3.99 4.804 3.99c3.139 0 5.013-2.115 5.781-4.735.798.361 1.348 1.204 1.348 2.47 0 3.387-3.907 5.232-7.22 5.232-4.885 0-8.077-3.207-8.077-8.424 0-6.392 4.223-10.487 9.9-10.487 3.808 0 5.69 1.671 6.97 3.914l2.108-1.475C21.44 2.078 18.331 0 13.663 0 6.227 0 1.168 5.277 1.168 12.934c0 7 4.953 11.066 10.856 11.066 4.878 0 9.809-2.846 9.809-7.716 0-2.545-1.46-4.231-3.569-5.187m-6.33 4.855c-1.077 0-2.026-.512-2.026-1.453 0-1.483 1.822-1.934 3.606-1.934.678 0 1.34.045 1.927.173-.422 1.927-1.671 3.215-3.508 3.214Z',
  tiktok: 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
};
function socialMark(key) {
  if (!Object.hasOwn(brandPaths, key)) return platformIcon(key);
  const color = { instagram:'#C13584', facebook:'#0866FF' }[key] || '#101114';
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${color}"><path d="${brandPaths[key]}"/></svg>`;
}

export { connectButton };

export function accountsView(data = {}, notice = '', connect = {}) {
  const platforms = [
    ['instagram', 'Instagram', 'Business atau Creator', 'meta'],
    ['facebook', 'Facebook', 'Fanspage', 'meta'],
    ['threads', 'Threads', 'Profil Threads', 'threads'],
    ['tiktok', 'TikTok', 'Akun TikTok', 'tiktok'],
    ['youtube', 'YouTube', 'Channel', 'youtube'],
    ['linkedin', 'LinkedIn', 'Profil atau Page', 'linkedin'],
    ['pinterest', 'Pinterest', 'Akun bisnis / board', 'pinterest'],
    ['x', 'X', 'Akun X · posting berbayar pay-per-use', 'x'],
    ['telegram', 'Telegram', 'Channel/group via bot sendiri', 'telegram'],
    ['discord', 'Discord', 'Channel server via bot', 'discord'],
  ];
  const accounts = Array.isArray(data.data) ? data.data.map(displayAccount) : [];
  const s = data.summary || {};
  const ready = Array.isArray(data.data) && s.active_accounts != null;
  const full = ready && s.account_limit != null && Number(s.active_accounts) >= Number(s.account_limit);
  const dateLabel = value => {
    const d = new Date(value);
    if (!value || isNaN(d.getTime())) return '—';
    return d.getUTCDate() + ' ' + 'Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des'.split(' ')[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  };
  const reconnect = accounts.filter(a=>a.status==='needs_reauth' || a.publishing_access==='reconnect');
  const reconnectOptions=platforms.filter(([key])=>reconnect.some(a=>a.platform===key));
  const rows = accounts.map(a => {
    const platformName = platforms.find(p => p[0] === a.platform)?.[1] || a.platform || 'Platform tidak tersedia';
    const label = a.name || a.username || platformName;
    const initial = esc(Array.from(String(label).trim().replace(/^@/, ''))[0]?.toUpperCase() || '•');
    return `<li class="social-account">
    <span class="social-avatar">${a.picture_url ? `<img src="${esc(a.picture_url)}" alt="" loading="lazy">` : `<span aria-hidden="true">${initial}</span>`}<span class="social-platform" title="${esc(platformName)}">${socialMark(a.platform)}</span></span>
    <span class="social-main"><strong>${esc(label)}</strong>${a.username && a.username !== label ? `<small>${esc(a.username)}</small>` : ''}
      </span><span class="social-network">${esc(platformName)}</span><span class="social-date"><span class="date-prefix">Tersambung </span>${dateLabel(a.connected_since)}</span>
    ${a.platform === 'tiktok' && a.tiktok_business ? `<span class="social-date">${esc(a.tiktok_business.status_label)}${a.tiktok_business.connect_path && a.tiktok_business.status !== 'connected' ? ` · <a href="${esc(a.tiktok_business.connect_path)}">Sambungkan Business</a>` : ''}</span>` : ''}
    <span class="state">${reconnect.includes(a)?'Periksa izin':a.publishing_access==='manual'?'Manual':a.publishing_access==='unknown'?'Izin belum pasti':esc(a.status_label || 'Tersambung')}</span>
    <form class="disconnect" method="post" action="/dashboard/accounts/disconnect" data-confirm="Lepas ${esc(label)} dari BeresKonten? Token lokal dihapus jika tidak dipakai tujuan lain. Izin di platform tetap berlaku.">
      <input type="hidden" name="id" value="${esc(a.id)}">
      <button type="submit" aria-label="Putuskan ${esc(label)}">Putuskan</button>
    </form></li>`;
  }).join('');
  const success = /^(Koneksi dan token lokal dihapus|Tujuan dilepas)/.test(notice) || notice === 'Akun berhasil diputuskan.' || notice === 'Tautan sambung berhasil dicabut.' || Boolean(connect.created_url);
  const page = Number(data.page || 1);
  const pages = Number(data.total_pages || 1);
  const pageLink = (n, label) => `<a class="bk-button" data-account-page="${n}" href="/dashboard/accounts?page=${n}">${label}</a>`;
  const pagination = pages > 1 ? `<nav class="account-pages" aria-label="Halaman akun sosial">
    ${page > 1 ? pageLink(page-1,'Sebelumnya') : ''}<span>Halaman ${page} dari ${pages}</span>
    ${page < pages ? pageLink(page+1,'Berikutnya') : ''}</nav>` : '';
  return `<div class="bk-ui social-content"><p class="plan bk-help" data-billing-plan="${esc(s.plan_label || '')}" data-billing-usage="${esc(s.active_accounts)}" data-billing-limit="${esc(s.account_limit)}">${ready ? `<span>${esc(s.active_accounts)}${s.account_limit != null ? ' dari ' + esc(s.account_limit) : ''} akun aktif${s.plan_label ? ' · Paket ' + esc(s.plan_label) : ''}.</span>` : ''}
    <a href="/dashboard/billing">Ganti paket</a></p>
    ${notice ? `<p class="feedback" role="${success ? 'status' : 'alert'}">${esc(notice)}</p>` : ''}
    <p class="bk-help">Status koneksi tidak menjamin izin terbit. Periksa akses platform sebelum menjadwalkan.</p>
    ${ready && reconnect.length ? `<section class="bk-card bk-stack" role="status" aria-labelledby="account-reconnect">
      <h2 id="account-reconnect" class="bk-heading">Periksa izin akun sosial</h2>
      <p>Hubungkan ulang akun yang sama jika akses ditolak atau kedaluwarsa. Untuk bot, periksa izin di platform.</p>
      <div class="bk-row" style="flex-wrap:wrap">${reconnectOptions.map(([,name,,route])=>`<a class="bk-button" style="min-height:max(44px,2.75rem);height:auto;white-space:normal" href="/auth/${route}/start">Hubungkan ulang ${esc(name)}</a>`).join('')}</div>
    </section>` : ''}
    <p id="social-busy" role="status" hidden>Memuat…</p>
    <section class="bk-card social-panel"><h2 id="linked" class="bk-heading">Akun terhubung</h2>
    ${!ready ? `<div class="surface empty" role="alert">Daftar akun gagal dimuat. <a href="/dashboard/accounts">Coba lagi</a></div>` :
      !rows && (page>1 || Number(s.active_accounts)>0) ? `<div class="surface empty" role="status">Tidak ada akun yang cocok pada halaman ini. <a href="/dashboard/accounts">Lihat semua akun</a></div>` :
      !rows ? `<div class="surface empty"><p>Hubungkan akun sosial pertama untuk mulai menjadwalkan konten.</p>${connectButton}</div>` :
      `<div class="social-columns" aria-hidden="true"><span>Akun</span><span>Platform</span><span>Tersambung</span><span>Status</span><span>Aksi</span></div><ul class="social-list" aria-labelledby="linked">${rows}</ul>`}
    ${pagination}
    <p class="bk-help">Tombol Putuskan melepas tujuan ini dan menghapus token lokal terakhir jika tidak dipakai akun lain. Untuk mencabut izin, hapus BeresKonten dari pengaturan aplikasi di platform asal. <a href="/privacy#meta">Penghapusan data Meta</a></p></section>
    ${connect.shopee_seller ? `<section class="bk-card social-panel" aria-labelledby="shopee-seller-title">
      <h2 id="shopee-seller-title" class="bk-heading">Shopee Seller</h2>
      <p>${esc(connect.shopee_seller.status_label)}</p>
      ${connect.shopee_seller.note ? `<p class="bk-help">${esc(connect.shopee_seller.note)}</p>` : ''}
      ${connect.shopee_seller.chat ? `<p class="bk-help">Chat pembeli: ${esc(connect.shopee_seller.chat.status_label)}. Balasan otomasi wajib disetujui manusia.</p>` : ''}
      ${connect.shopee_seller.shops?.length ? `<ul class="account-list">${connect.shopee_seller.shops.map(shop => `<li><strong>${esc(shop.shop_name || ('Toko ' + shop.shop_id))}</strong><span>${esc(shop.region || '')} · tersambung ${dateLabel(shop.connected_at)}</span></li>`).join('')}</ul>` : ''}
      ${connect.shopee_seller.connect_path ? `<p><a class="bk-button" href="${esc(connect.shopee_seller.connect_path)}">Sambungkan toko Shopee</a></p>` : ''}
    </section>` : ''}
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
        <p id="connect-note">Instagram dan Facebook memakai koneksi Meta. X berbayar pay-per-use dari kredit app pemilik (estimasi USD 0,015/post tanpa URL, USD 0,20/post berisi URL). Telegram memakai bot milikmu sendiri dari BotFather. Discord mengundang bot ke server (perlu Manage Server).</p>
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
        ${connectLinkBlock(connect, full)}
      </div>
    </dialog></div>`;
}

// Backend connect with a link: form buat tautan sambung untuk dikirim ke
// perangkat lain/klien, tautan hasil tampil sekali, daftar aktif + cabut.
function connectLinkBlock(connect = {}, full = false) {
  const links = (connect.links || []).filter(l => l.status === 'pending');
  const workspaces = connect.workspaces || [];
  const platformName = p => ({ meta: 'Facebook / Instagram (Meta)', threads: 'Threads', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn', pinterest: 'Pinterest', x: 'X', telegram: 'Telegram', discord: 'Discord' }[p] || p);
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
        <option value="x">X (posting berbayar pay-per-use)</option>
        <option value="telegram">Telegram (bot sendiri dari BotFather)</option>
        <option value="discord">Discord (undang bot ke server)</option>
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
    `<li><strong>${esc(w.name)}</strong><span>${esc(w.colour)} · ${esc(w.timezone)} · ${esc(w.account_count ?? '—')} akun${w.is_default ? ' · Aktif' : ''}</span>${w.id?`<a href="/dashboard/members?workspace_id=${encodeURIComponent(w.id)}" aria-label="Lihat anggota ${esc(w.name)}">Lihat anggota</a>`:''}</li>`).join('')}</ul>`
    : '<p>Belum ada workspace. Isi formulir Workspace baru untuk memulai.</p>';
  return `${notice ? (notice==='Workspace berhasil dibuat.' ? `<p class="notice" role="status">${esc(notice)}</p>` : `<p role="alert">${esc(notice)}</p>`) : ''}` +
    block('dash','Workspace kamu',`<p>Grup akun untuk posting sebagai satu brand. Tiap workspace punya akun, jadwal, dan anggota sendiri.</p>${rows}<a href="/dashboard/members">Lihat anggota dan peran</a>`) +
    block('plus','Workspace baru',`<form method="post" action="/dashboard/workspaces"><div class="options-stack">
      <label>Nama workspace (wajib)<input name="name" required maxlength="80" placeholder="Misalnya, Brand Indonesia"></label>
      ${choices('Warna',radios('colour',['Default','Biru','Hijau','Kuning','Merah','Ungu','Pink','Cyan'].map(v=>[v,v]),'Default'))}
      <label>Zona waktu<select name="timezone"><option>Asia/Jakarta</option><option>Asia/Tokyo</option></select></label>
      <div class="actions"><button class="primary" type="submit">Buat workspace</button></div></div></form>`);
}

export function membersView(user, data = {}) {
  if (!data.workspace?.id || !data.your_role || !Array.isArray(data.members)) {
    return block('user','Anggota belum dapat dimuat',`<p role="alert">${esc(data.notice || 'Periksa akses workspace lalu coba lagi.')}</p>
      <a href="/dashboard/workspaces">Pilih workspace</a>`);
  }
  const ws = data.workspace;
  const role = data.your_role;
  const members = data.members || [];
  const invites = data.pending_invites || [];
  const workspaces = data.workspaces || [];
  const roleLabel = r => ({ owner: 'Owner', admin: 'Admin', member: 'Member' }[r] || r);
  const wsLinks = workspaces.length > 1
    ? `<div class="row wrap">${workspaces.map(w =>
        `<a href="/dashboard/members?workspace_id=${esc(w.id)}" ${w.id===ws.id?'aria-current="page"':''}>${esc(w.name)} (${esc(roleLabel(w.role))})</a>`).join('')}</div>` : '';
  const memberRows = members.length ? `<ul class="account-list">${members.map(m =>
    `<li><strong>${esc(m.name || m.email)}</strong><span>${esc(m.email)} · ${esc(roleLabel(m.role))}${m.user_id === user?.id ? ' · Kamu' : ''}</span>${
      role === 'owner' && m.role !== 'owner'
        ? `<form method="post" action="/dashboard/members/remove" data-confirm="Keluarkan ${esc(m.name || m.email)} dari workspace ${esc(ws.name)}?"><input type="hidden" name="workspace_id" value="${esc(ws.id)}"><input type="hidden" name="member_id" value="${esc(m.id)}"><button type="submit" aria-label="Keluarkan ${esc(m.name || m.email)}">Keluarkan</button></form>` : ''}</li>`).join('')}</ul>`
    : '<p>Belum ada anggota.</p>';
  const inviteRows = invites.length ? `<ul class="account-list">${invites.map(i =>
    `<li><strong>${esc(i.email)}</strong><span>${esc(roleLabel(i.role))} · berlaku sampai ${esc(String(i.expires_at).slice(0, 10))}</span>${
      role === 'owner'
        ? `<form method="post" action="/dashboard/members/revoke" data-confirm="Cabut undangan untuk ${esc(i.email)}? Tautan ini tidak bisa dipakai lagi."><input type="hidden" name="workspace_id" value="${esc(ws.id)}"><input type="hidden" name="invite_id" value="${esc(i.id)}"><button type="submit" aria-label="Cabut undangan untuk ${esc(i.email)}">Cabut undangan</button></form>` : ''}</li>`).join('')}</ul>` : '';
  const inviteBlock = role === 'owner'
    ? block('mail','Undang anggota',`${data.notice && data.invite_link ? `<p class="notice" role="status">${esc(data.notice)}</p>` : ''}
      ${data.invite_link ? `<div class="lineup align-end"><label>Tautan undangan<input id="invite-link" value="${esc(data.invite_link)}" readonly></label>${copy('invite-link','Salin tautan')}</div>${feedback('invite-link')}` : ''}
      <form method="post" action="/dashboard/members/invite"><input type="hidden" name="workspace_id" value="${esc(ws.id)}">
      <fieldset><legend>Undangan berlaku selama 7 hari</legend><div class="options-stack">
      <label>Email (wajib)<input type="email" autocomplete="email" name="email" required placeholder="nama@contoh.id"></label>
      ${choices('Peran',radios('role',[['admin','Admin'],['member','Member']],'member'))}
      <div class="actions"><button class="primary" type="submit">Buat undangan</button></div></div></fieldset></form>
      ${inviteRows ? `<h3>Undangan menunggu</h3>${inviteRows}` : ''}`)
    : block('mail','Undang anggota',note('Hanya pemilik workspace yang bisa mengundang anggota.'));
  return block('user',`Anggota workspace${ws.name ? ' · ' + esc(ws.name) : ''}`,`${data.notice && !data.invite_link ? `<p role="alert">${esc(data.notice)}</p>` : ''}${wsLinks}${memberRows}
    <div class="sets">${entry('Owner','Pemilik workspace. Mengundang, mencabut undangan, dan mengeluarkan anggota.')}
    ${entry('Admin','Anggota dengan peran admin.')}
    ${entry('Member','Anggota biasa.')}</div>`)
    + inviteBlock;
}

export function integrationsView() {
  return '<nav class="bk-ui bk-row" aria-label="Bagian integrasi"><a class="bk-button" href="#agency">Agency Connect</a><a class="bk-button" href="#webhooks">Webhook</a><a class="bk-button" href="/dashboard/media">Media</a></nav>'
    + block('link','Agency Connect',agencyPanel,'agency')
    + block('link','Webhook',webhookPanel,'webhooks')
    + block('gear','Aplikasi OAuth','<p>Daftar aplikasi OAuth belum tersedia di halaman ini.</p><a href="/dashboard/accounts">Kelola koneksi akun sosial</a>');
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

export function affiliateView(page) {
  const date = value => Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'})+' WIB'
    : 'Waktu tidak tersedia';
  const path='/dashboard/affiliate';
  const content = !page
    ? `<p role="alert">Riwayat belum dapat dimuat. <a href="${path}">Coba lagi</a></p>`
    : !page.data.length
      ? '<p>Belum ada penerimaan undangan yang dapat ditampilkan di halaman ini.</p>'
      : `<ul class="bk-stack">${page.data.map(row=>`<li>
        <strong>Undangan workspace diterima</strong>
        <p><time datetime="${esc(row.occurred_at)}">${esc(date(row.occurred_at))}</time> · Belum dinilai</p>
        <small>ID peristiwa ${esc(row.event_id)}</small>
      </li>`).join('')}</ul>`;
  return `<div class="bk-ui bk-stack referral-log">
    <style>
      .referral-log{max-width:44rem;min-width:0;overflow-wrap:anywhere}
      .referral-log li{padding-block:.75rem;border-block-end:1px solid var(--color-bk-line)}
      .referral-log ul{padding:0;list-style:none}
      .referral-log nav{display:flex;flex-wrap:wrap;gap:1rem}
      .referral-log a{display:inline-flex;align-items:center;min-height:2.75rem;white-space:normal}
      .referral-log a:focus-visible{outline:3px solid var(--color-bk-focus,currentColor);outline-offset:3px}
    </style>
    ${block('user','Catatan undangan',`<p>Aturan komisi belum tersedia. Catatan ini hanya menunjukkan undangan workspace yang kamu kirim dan telah diterima. Penerimaan undangan tidak membuktikan pembelian atau hak komisi.</p>
      <a href="/dashboard/members">Kelola undangan anggota</a>`)}
    ${block('chart','Riwayat undangan',content+`<nav aria-label="Halaman riwayat">
      ${page?.previous?`<a href="${path}">Kembali ke catatan terbaru</a>`:''}
      ${page?.next?`<a href="${path}?before=${encodeURIComponent(page.next)}">Catatan sebelumnya</a>`:''}
    </nav>`)}
  </div>`;
}
