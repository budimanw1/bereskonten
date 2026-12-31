import { publicPalette, tokens, accessibility, wordmarkStyles, publicBrand } from '../../../packages/ui/src/ui-system.js';
// Halaman callback Meta — hasil enhance ChatGPT (6.3 Astra High), dipasang Arya.
// Dipanggil metaCallbackPage({ ok: true, destinations }) / ({ ok: false, error }).
export function metaCallbackPage({ ok, destinations = [], error, platform = 'Meta', retryUrl } = {}) {
  const URLS = {
    dashboard: '/dashboard',
    meta: '/auth/meta/start',
    instagram: '/auth/meta/start',
    threads: '/auth/threads/start',
    tiktok: '/auth/tiktok/start',
  };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const success = ok === true;
  const accounts = Array.isArray(destinations) ? destinations.filter((d) => d && typeof d === 'object') : [];
  const title = success ? `${platform} berhasil tersambung` : `${platform} belum tersambung`;
  const errorText = typeof error === 'string' ? error : (error?.error_message || error?.message || '');
  const errorType = (error && typeof error === 'object' && (error.error_type || error.type)) || '';
  const starts = { Meta: URLS.meta, Threads: URLS.threads, YouTube: '/auth/youtube/start',
    LinkedIn: '/auth/linkedin/start', Pinterest: '/auth/pinterest/start', TikTok: URLS.tiktok };
  const retry = retryUrl || starts[platform] || '/dashboard/accounts';
  const icons = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l4 4L19 6"/></svg>',
    error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7"/></svg>',
    retry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 1 2.6 6.4"/><path d="M3 4v8h8"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 22v-9h3l.5-3.5H14V7.3c0-1 .3-1.8 1.8-1.8H18V2.3c-.4-.1-1.7-.3-3.2-.3C11.6 2 10 3.9 10 7v2.5H7V13h3v9z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
    threads: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M20 8c-1-4-4-6-8-6C6 2 3 6 3 12s3 10 9 10c5 0 9-3 9-7 0-3.5-3.5-5.5-8-5.5-3.3 0-5 1.5-5 3.5s1.5 3 3.5 3c3.5 0 5-2.5 5-5.5S15 6 12 6c-1.5 0-2.7.6-3.5 1.6"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 2h3a5 5 0 0 0 5 5v3.5a8.5 8.5 0 0 1-5-1.6V16a6.5 6.5 0 1 1-6.5-6.5c.5 0 1 .1 1.5.2v3.7a3 3 0 1 0 1.5 2.6V2z"/></svg>',
    account: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/></svg>',
  };
  const platforms = {
    facebook: { label: 'Facebook Fanspage', icon: 'facebook' },
    facebook_page: { label: 'Facebook Fanspage', icon: 'facebook' },
    instagram: { label: 'Instagram', icon: 'instagram' },
    threads: { label: 'Threads', icon: 'threads' },
    tiktok: { label: 'TikTok', icon: 'tiktok' },
  };
  const cards = accounts.map(({ platform, name }) => {
    const info = platforms[String(platform ?? '').trim().toLowerCase()];
    const label = info?.label || String(platform ?? '').trim() || 'Akun sosial';
    const icon = info?.icon || 'account';
    return `<li class="account-card"><span class="platform-icon ${icon}">${icons[icon]}</span><div class="account-info"><span class="platform-label">${esc(label)}</span><strong class="account-name" dir="auto">${esc(String(name ?? '').trim() || 'Akun tanpa nama')}</strong></div><span class="badge">${icons.check}Tersambung</span></li>`;
  }).join('');
  const connectButtons = [['instagram', 'Instagram'], ['threads', 'Threads'], ['tiktok', 'TikTok']]
    .map(([id, label]) => `<a class="button secondary" href="${esc(URLS[id])}" aria-label="Hubungkan akun ${label}"><span class="social-icon ${id}">${icons[id]}</span>${label}</a>`).join('');

  const body = success ? `
    <div class="hero">
      <div class="status-icon success">${icons.check}</div>
      <h1 id="page-title">${esc(title)}</h1>
      <p class="description">Akun ${esc(platform)} kamu sudah terhubung ke BeresKonten. ${accounts.length ? 'Sekarang kamu bisa mulai menyiapkan konten.' : 'Periksa akun tujuan di dashboard sebelum membuat postingan.'}</p>
    </div>
    <section class="section" aria-labelledby="accounts-title">
      <div class="section-heading"><h2 id="accounts-title">Akun terhubung</h2><span class="count">${accounts.length} akun</span></div>
      ${accounts.length ? `<ul class="account-list">${cards}</ul>` : '<p class="empty-state">Belum ada akun tujuan yang terdeteksi. Periksa pilihan akun dan izin akses platform, lalu hubungkan kembali jika diperlukan.</p>'}
    </section>
    <section class="guide" aria-labelledby="next-title">
      <h2 id="next-title">Langkah selanjutnya</h2>
      <ol class="steps">${accounts.length
        ? '<li>Buka dashboard dan pilih Buat post.</li><li>Pilih akun tujuan, lalu siapkan konten dan caption.</li><li>Pilih waktu tayang atau terbitkan sekarang.</li>'
        : '<li>Buka pengaturan akun di dashboard.</li><li>Periksa akun yang tersedia untuk dihubungkan.</li><li>Hubungkan ulang jika akun belum muncul.</li>'}</ol>
    </section>
    <nav class="actions" aria-label="Navigasi utama">
      <a class="button primary" href="${URLS.dashboard}">Ke dasbor ${icons.arrow}</a>
      ${accounts.length ? '' : `<a class="button secondary" href="${esc(retry)}">${icons.retry} Hubungkan ulang ${esc(platform)}</a>`}
    </nav>
    <section class="connect" aria-labelledby="connect-title">
      <h2 id="connect-title">Hubungkan akun lainnya</h2>
      <p>Kelola lebih banyak akun dari satu dashboard.</p>
      <nav class="social-buttons" aria-label="Hubungkan platform lain">${connectButtons}</nav>
    </section>` : `
    <div class="hero">
      <div class="status-icon failure">${icons.error}</div>
      <h1 id="page-title">${esc(platform)} belum tersambung</h1>
      <p class="description">Proses menghubungkan akun ${esc(platform)} belum berhasil. Tenang, kamu bisa mencobanya kembali.</p>
      ${errorText ? `<p class="description" role="alert">Pesan dari ${esc(platform)}: ${esc(errorText)}${errorType ? ` (${esc(errorType)})` : ''}</p>` : ''}
    </div>
    <section class="guide" aria-labelledby="retry-title">
      <h2 id="retry-title">Sebelum mencoba lagi</h2>
      <ol class="steps">
        <li>Pastikan kamu masuk ke akun yang benar.</li>
        <li>Pilih akun yang ingin dihubungkan.</li>
        <li>Tinjau dan setujui izin yang diperlukan hingga proses selesai.</li>
      </ol>
    </section>
    <nav class="actions" aria-label="Pilihan tindakan">
      <a class="button primary" href="${esc(retry)}">${icons.retry} Coba lagi</a>
      <a class="button secondary" href="${URLS.dashboard}">Ke dasbor</a>
    </nav>`;

  return `<!DOCTYPE html>
<html lang="id"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#1C2C50"><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer">
<title>${esc(title)} | BeresKonten</title>
<style>
${tokens}${publicPalette}
${accessibility}
${wordmarkStyles}
:root{--navy:#1C2C50;--navy-hover:#12203e;--pink:#EC4380;--background:#f5f7fb;--muted:#52617a;--border:#e0e6ef;--green:#10734c;--green-soft:#e8f8ef;--red:#b42336;--red-soft:#fff0f2;--radius:16px}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--background);color:var(--navy);line-height:1.6;-webkit-font-smoothing:antialiased}
h1,h2,p,ul,ol{margin:0}svg{display:block;width:20px;height:20px;flex-shrink:0}a{color:inherit;text-decoration:none}
a:focus-visible{outline:3px solid #b52159;outline-offset:4px}
.page{width:min(100%,620px);margin:0 auto;padding:40px 20px 28px}
.brand{display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:28px;font-size:23px;font-weight:800;letter-spacing:-1px}
.brand-mark{position:relative;display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:var(--navy);color:#fff;font-size:26px;font-weight:800;line-height:1}
.brand-mark::after{content:"";position:absolute;right:-2px;bottom:-2px;width:12px;height:12px;border:3px solid var(--background);border-radius:50%;background:var(--pink)}
.panel{position:relative;overflow:hidden;padding:36px;border:1px solid var(--border);border-radius:24px;background:#fff;box-shadow:0 12px 40px rgba(28,44,80,.07)}
.panel::before{content:"";position:absolute;inset:0 0 auto;height:4px;background:linear-gradient(90deg,var(--navy) 75%,var(--pink) 75%)}
.hero{text-align:center}
.status-icon{display:grid;place-items:center;width:76px;height:76px;margin:4px auto 22px;border-radius:50%}
.status-icon svg{width:38px;height:38px}
.success{background:var(--green-soft);color:var(--green);box-shadow:0 0 0 8px #f4fcf7}
.failure{background:var(--red-soft);color:var(--red);box-shadow:0 0 0 8px #fff7f8}
h1{font-size:clamp(23px,5vw,29px);font-weight:750;letter-spacing:-.8px;line-height:1.3}
.description{max-width:430px;margin:10px auto 0;color:var(--muted);font-size:15px}
.section{margin-top:28px}
.section-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
h2{font-size:15px;font-weight:700}
.count{padding:3px 10px;border-radius:20px;background:#eef2f9;font-size:12px;font-weight:650;white-space:nowrap}
.account-list{display:grid;gap:10px;padding:0;list-style:none}
.account-card{display:grid;grid-template-columns:44px minmax(0,1fr) auto;align-items:center;gap:12px;padding:15px;border:1px solid var(--border);border-radius:var(--radius);background:#fcfdff}
.platform-icon{display:grid;place-items:center;width:44px;height:44px;border-radius:13px;background:#edf1f8}
.platform-icon svg{width:25px;height:25px}
.facebook{color:#1767d1}.platform-icon.facebook{background:#eaf2ff}
.instagram{color:#b62461}.platform-icon.instagram{background:#fff0f6}
.threads,.tiktok{color:#171923}
.account-info{min-width:0}
.platform-label{display:block;color:var(--muted);font-size:12px;overflow-wrap:anywhere}
.account-name{display:block;font-size:15px;font-weight:700;line-height:1.4;overflow-wrap:anywhere}
.badge{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:20px;background:var(--green-soft);color:var(--green);font-size:12px;font-weight:650;white-space:nowrap}
.badge svg{width:14px;height:14px}
.guide{margin-top:24px;padding:18px 20px;border:1px solid #e4eaf4;border-radius:var(--radius);background:#f5f8fd}
.guide h2{margin-bottom:10px}
.steps{display:grid;gap:10px;padding:0;list-style:none;counter-reset:step}
.steps li{display:flex;align-items:flex-start;gap:10px;color:var(--muted);font-size:14px;counter-increment:step}
.steps li::before{content:counter(step);display:grid;flex:0 0 23px;place-items:center;height:23px;border-radius:50%;background:#e3eaf6;color:var(--navy);font-size:12px;font-weight:700}
.empty-state{padding:18px;border:1px dashed #c8d3e3;border-radius:var(--radius);background:#fafbfe;color:var(--muted);font-size:14px;text-align:center}
.actions{display:grid;gap:12px;margin-top:24px}
.button{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:48px;padding:12px 16px;border:1px solid transparent;border-radius:12px;font-size:14px;font-weight:650;text-align:center;transition:background .18s,border-color .18s,box-shadow .18s,transform .18s;touch-action:manipulation}
.primary{min-height:52px;background:var(--navy);color:#fff;font-size:15px;box-shadow:0 4px 12px rgba(28,44,80,.14)}
.secondary{border-color:var(--border);background:#fff;color:var(--navy)}
.button:active{transform:translateY(1px)}
@media(hover:hover){.primary:hover{background:var(--navy-hover);box-shadow:0 6px 18px rgba(28,44,80,.22);transform:translateY(-1px)}.secondary:hover{border-color:var(--pink);background:#fff6fa}}
.connect{margin-top:28px;padding-top:24px;border-top:1px solid var(--border);text-align:center}
.connect p{margin-top:4px;color:var(--muted);font-size:13px}
.social-buttons{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:16px}
.social-buttons .button{padding:12px 8px;font-size:13px}
.social-icon{display:inline-flex}.social-icon svg{width:19px;height:19px}
.footer{margin-top:24px;color:var(--muted);font-size:13px;text-align:center}
.footer-dot{display:inline-block;width:6px;height:6px;margin:0 5px 2px;border-radius:50%;background:var(--pink)}
@media(max-width:520px){.page{padding:26px 14px 22px}.brand{margin-bottom:22px;font-size:21px}.panel{padding:28px 20px;border-radius:20px}.status-icon{width:66px;height:66px}.status-icon svg{width:33px;height:33px}.description{font-size:14px}.account-card{grid-template-columns:42px minmax(0,1fr);gap:8px 12px;padding:14px}.platform-icon{grid-row:span 2;width:42px;height:42px}.badge{grid-column:2;justify-self:start}.guide{padding:16px}.social-buttons{grid-template-columns:1fr}.social-buttons .button{font-size:14px}}
@media(prefers-reduced-motion:reduce){.button{transition:none}.button:hover,.button:active{transform:none}}
.button.primary{background:var(--bk-action);color:white}
.button.primary:hover{background:var(--bk-hover)}
.panel{border-radius:var(--bk-radius);overflow-wrap:anywhere}
.button{border-radius:var(--bk-field);max-width:100%;text-align:center}
@media(max-width:42rem){.social-buttons{grid-template-columns:minmax(0,1fr)}}
@media(max-width:22rem){.account-card{grid-template-columns:minmax(0,1fr)}.account-card .badge{grid-column:1}}
header.brand .bk-brand{font-size:1.3rem}
body{--navy:var(--bk-ink);--background:var(--bk-page);--border:var(--bk-line);--muted:var(--bk-muted);color:var(--bk-ink);background:var(--bk-page)}
.panel :is(.account-card,.secondary){background:var(--bk-paper);color:var(--bk-ink)}
.panel :is(.guide,.count,.empty-state,.steps li::before),.panel .secondary:hover{background:var(--bk-page);border-color:var(--bk-line)}
.secondary .social-icon{display:grid;place-items:center;background:white;border-radius:50%;padding:2px}
.section-heading,.actions{flex-wrap:wrap}
.panel .status-icon{box-shadow:none}
@media(max-width:24rem){.panel .account-card{grid-template-columns:minmax(0,1fr)}.panel .account-card>*{grid-column:1}}
</style></head>
<body><div class="page">
<header class="brand">${publicBrand}</header>
<main class="panel" aria-labelledby="page-title">${body}</main>
<footer class="footer">BeresKonten<span class="footer-dot" aria-hidden="true"></span>Konten tayang, urusan beres.</footer>
</div></body></html>`;
}
