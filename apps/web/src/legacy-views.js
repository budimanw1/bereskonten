import { callbackCleanup } from '../../../packages/ui/src/callback-cleanup.js';
import { tokens, accessibility, wordmarkStyles, publicBrand, escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { navyTokens } from '../../../packages/ui/src/settings-theme.js';
import { publicBoot } from '../../../packages/ui/src/public-theme.js';

const styles = `
${tokens}${accessibility}${wordmarkStyles}${navyTokens}
*{box-sizing:border-box}
body{margin:0;background:var(--bk-page);color:var(--bk-ink);font:1rem/1.55 var(--bk-font)}
header,main{width:min(calc(100% - 2rem),42rem);margin:auto;overflow-wrap:anywhere}
header,nav,footer{display:flex;align-items:center;gap:.5rem 1rem;flex-wrap:wrap}
header{justify-content:space-between;padding-block:var(--bk-space)}
main{background:var(--bk-paper);border:1px solid var(--bk-line);border-radius:var(--bk-radius);padding:var(--bk-space);margin-bottom:2rem}
h1{font-size:clamp(1.4rem,4vw,2rem);margin:0;line-height:1.25}
h2{font-size:1.125rem}
footer,details{margin-top:1rem;padding-top:.75rem;border-top:1px solid var(--bk-line)}
a{color:var(--bk-ink);text-underline-offset:.2em}
a:hover{color:var(--bk-focus)}
a,button,summary{min-height:2.75rem;cursor:pointer}
nav a,footer a,.primary,#msg a,#actions a{display:inline-flex;align-items:center}
.primary,button{background:var(--action-fill);color:white;border:1px solid var(--bk-control);padding:.65rem 1rem;font-weight:600;border-radius:var(--bk-field);text-decoration:none}
.primary:hover,button:hover{background:var(--action-hover);color:white}
button:disabled{opacity:.7;cursor:progress}
input,select,textarea{display:block;width:100%;min-height:3rem;margin:.25rem 0 1rem;padding:.625rem;background:var(--bk-page);border:1px solid var(--bk-control);border-radius:var(--bk-field);color:inherit}
aside,[role=alert],#msg{padding:1rem;background:var(--bk-page);border-radius:var(--bk-field);margin-block:1rem}
[role=alert]{border-inline-start:4px solid var(--bk-danger)}
#demo :is(input,textarea,select,button){font:inherit;min-width:0;max-width:100%;white-space:normal}
#demo label{display:block;font-weight:600}
#demo :is(input,textarea,select){font-weight:400}
main :is(input,textarea,select,a,summary,button):focus-visible{outline:3px solid var(--bk-focus,currentColor);outline-offset:3px}
main summary,main button,main a.btn{min-height:max(44px,2.75rem);max-width:100%;overflow-wrap:anywhere}
main a.btn{display:inline-flex;align-items:center}
main :is(ul,ol){padding-inline-start:1.25rem}
pre{white-space:pre-wrap;overflow-wrap:anywhere}
.skip:not(:focus){position:absolute;clip-path:inset(100%)}
@media(max-width:32rem){.primary,button{width:100%;justify-content:center}}
`;

export function legacyDocument(title, content) {
  const archive = /^(Dokumentasi|Changelog|API Reference|Checklist)/.test(title);
  return `<!doctype html><html lang="id"><head>${callbackCleanup}<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title.replace(/ BeresKonten$/, ''))} | BeresKonten</title>
<link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/bereskonten-app.png">
<meta property="og:image" content="https://bereskonten.pages.dev/bereskonten-og.png">
<script>${publicBoot}</script><style>${styles}</style></head>
<body><a class="skip" href="#utama">Lewati navigasi</a>
<header>${publicBrand}<nav aria-label="Utama"><a href="/dashboard">Dasbor</a><a href="/docs">Panduan</a></nav></header>
<main id="utama" tabindex="-1"><h1>${esc(title)}</h1>
${archive ? `<aside>Arsip ini dapat memuat informasi lama. Gunakan panduan terbaru untuk menyiapkan integrasi.</aside>
<a class="primary" href="/docs">Buka panduan terbaru</a><details><summary>Baca arsip dokumentasi</summary>${content}</details>` : content}
</main></body></html>`;
}

export function inviteDocument() {
  return legacyDocument('Undangan workspace', `
<p id="msg" role="status" aria-atomic="true">Memeriksa undangan…</p>
<p id="actions" hidden><a class="primary" href="/login">Masuk</a> <a href="/register">Daftar</a></p>
<button type="button" id="retry" hidden>Coba terima lagi</button>
<noscript>Aktifkan JavaScript dan buka kembali tautan lengkap dari pengundang.</noscript>
<script>
const token = new URLSearchParams(location.hash.slice(1)).get('token') || '';
try { sessionStorage.removeItem('bk_invite_token'); } catch {}
document.querySelector('.skip').addEventListener('click', e => {
  e.preventDefault();
  document.getElementById('utama').focus();
});
const retry = document.getElementById('retry');
retry.addEventListener('click', () => { retry.disabled = true; location.reload(); });
const msg = document.getElementById('msg');
if (!token) { msg.textContent = 'Tautan undangan tidak lengkap. Minta tautan baru ke pemilik workspace.'; }
else if (!navigator.onLine) { msg.textContent = 'Kamu offline. Sambungkan internet untuk menerima undangan.'; retry.hidden = false; }
else fetch('/invite/accept', { mode:'same-origin', redirect:'error', method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) })
  .then(async r => { const d = await r.json().catch(() => ({}));
    if (r.ok && d.ok === true && d.workspace) {
      history.replaceState(null, '', location.pathname);
      msg.innerHTML = 'Kamu sekarang anggota workspace <b></b>. <a href="/dashboard/members">Buka halaman anggota</a>';
      msg.querySelector('b').textContent = d.workspace?.name || 'yang mengundangmu'; }
    else if (r.status === 401) { msg.textContent = 'Masuk dulu dengan email yang diundang, lalu buka lagi tautan ini.';
      document.getElementById('actions').hidden = false; }
    else {
      const reason = d.error?.code;
      const reasons = {
        email_mismatch:'Akun ini berbeda. Buka tautan asli di jendela pribadi lalu masuk dengan alamat email yang diundang.',
        invite_used:'Undangan sudah digunakan atau dicabut. Periksa daftar workspace sebelum meminta tautan baru.',
        invite_expired:'Undangan kedaluwarsa. Minta tautan baru kepada pemilik workspace.',
        invite_revoked:'Pemilik workspace sudah mencabut undangan. Hubungi pemilik jika kamu masih perlu akses.',
        workspace_not_found:'Workspace sudah tidak tersedia. Hubungi pengundang.',
        invalid_token:'Tautan tidak valid. Buka kembali tautan lengkap dari pengundang.',
        invite_not_found:'Undangan tidak ditemukan. Minta tautan baru kepada pemilik workspace.'
      };
      msg.textContent = Object.hasOwn(reasons,reason) ? reasons[reason] :
        'Penerimaan belum terkonfirmasi. Periksa keanggotaan sebelum mencoba lagi.';
      if (reason==='invite_used') {
        const link = document.createElement('a');
        link.href = '/dashboard/workspaces';
        link.textContent = 'Lihat workspace';
        msg.append(' ',link);
      }
      if (r.status >= 500 || r.status === 429 || r.ok) retry.hidden = false;
    }
  }).catch(() => { msg.textContent = 'Status belum diketahui. Periksa koneksi dan keanggotaan sebelum mencoba lagi.'; retry.hidden = false; });
</script>`);
}

export function demoProfile(u) {
  return `<aside><strong>${esc(u.display_name || u.username || 'Akun TikTok')}</strong> ${u.username ? '@' + esc(u.username) : ''}
  <p>Pengikut ${esc(u.follower_count ?? '—')} · Mengikuti ${esc(u.following_count ?? '—')} · Suka ${esc(u.likes_count ?? '—')} · Video ${esc(u.video_count ?? '—')}</p>${esc(u.bio_description || '')}</aside>`;
}
export function demoVideos(videos) {
  return `<details><summary>Video publik terakhir</summary><ul>${videos.map(v => `<li>${esc(v.title || v.id || 'Tanpa judul')}</li>`).join('')}</ul></details>`;
}
export function demoForm(origin) {
  return `<p id="demo-warning"><strong>Demo ini mengirim konten sungguhan ke TikTok.</strong> Gunakan akun yang diizinkan dan foto yang boleh dibagikan.</p>
<details><summary>Periksa sebelum mengirim</summary><ol>
<li>Pastikan akun TikTok yang tersambung benar. Jika identitas belum jelas, hentikan demo.</li>
<li>Periksa caption dan foto. Hindari tautan pribadi atau bertoken.</li>
<li>Pilih draf atau terbit langsung. Periksa status di TikTok sebelum mencoba lagi.</li>
</ol></details>
<form method="post" action="/demo/publish" id="demo" aria-describedby="demo-warning">
<label>Caption (maksimal 2.200 karakter)<textarea name="caption" rows="5" maxlength="2200">Tes BeresKonten: konten tayang, urusan beres.</textarea></label>
<label>URL foto publik (HTTPS, wajib)<input type="url" required pattern="https://.+" aria-describedby="demo-photo-help" name="media_url" value="${esc(origin)}/bereskonten-og.png"></label>
<p id="demo-photo-help">Gunakan URL foto publik yang diawali https:// dan boleh dibagikan.</p>
<label>Tujuan<select name="mode" aria-describedby="demo-mode"><option value="MEDIA_UPLOAD" selected>Draf ke kotak masuk (bawaan aman)</option><option value="DIRECT_POST">Terbit langsung · cek privasi dahulu</option></select></label>
<label>Privasi TikTok<select name="privacy_level" required><option value="">Pilih privasi</option><option value="SELF_ONLY">Hanya saya</option><option value="MUTUAL_FOLLOW_FRIENDS">Teman saling mengikuti</option><option value="FOLLOWER_OF_CREATOR">Pengikut</option><option value="PUBLIC_TO_EVERYONE">Semua orang</option></select></label>
<p id="demo-mode">Pilihan privasi wajib dan divalidasi terhadap creator-info akun. Sandbox dapat membatasi hasil ke Hanya saya.</p>
<label><input type="checkbox" name="music_usage_confirmed" value="1" required> Saya menyetujui Music Usage Confirmation TikTok.</label>
<button type="submit">Kirim ke TikTok</button><p role="status" aria-atomic="true"></p></form>
<script>(() => {
  const form = document.getElementById('demo'), button = form.querySelector('button'), note = form.querySelector('[role=status]');
  let dirty = false;
  form.oninput = () => { dirty = true; };
  addEventListener('beforeunload', e => { if (dirty && !button.disabled) { e.preventDefault(); e.returnValue = ''; } });
  addEventListener('pageshow', () => { button.disabled = false; note.textContent = ''; });
  form.onsubmit = e => {
    if (button.disabled) return e.preventDefault();
    if (!navigator.onLine) { note.textContent = 'Kamu offline. Sambungkan internet dan kirim lagi.'; return e.preventDefault(); }
    if (!confirm(form.elements.mode.value==='DIRECT_POST'?'Terbitkan sekarang? Konten bisa terlihat publik. Lanjutkan hanya jika privasi sudah dipastikan.':'Kirim draf ke kotak masuk TikTok?')) return e.preventDefault();
    button.disabled = true;
    note.textContent = 'Mengirim ke TikTok…';
  };
})();</script>`;
}
export function demoStatus(body, id) {
  const status = typeof body?.data?.status === 'string' ? body.data.status : '';
  const labels = { PUBLISH_COMPLETE:'Terbit', SEND_TO_USER_INBOX:'Terkirim ke kotak masuk', FAILED:'Gagal', PROCESSING_UPLOAD:'Sedang diunggah', PROCESSING_DOWNLOAD:'Sedang diunduh' };
  const label = Object.hasOwn(labels, status) ? labels[status] : status;
  if (body === null && !id) return '<p>ID kiriman belum tersedia. Periksa aplikasi TikTok.</p><a href="/demo">Kembali ke demo</a>';
  return `<p role="status">${esc(label || 'Status belum tersedia. Periksa kembali sebelum mengirim ulang.')}</p>
  ${id ? `<p>ID kiriman · ${esc(id)}</p><a class="primary" href="/demo/status?publish_id=${encodeURIComponent(id)}">Periksa status</a>` : ''}
  <footer><a href="/demo">Kembali ke demo</a></footer>`;
}
