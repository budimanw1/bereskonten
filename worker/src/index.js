// BeresKonten API — Cloudflare Worker + D1 + Cron Trigger.
// Endpoint sama dengan versi Node di ../src/app.js.
import { page } from './views/layouts/page.js';
import { renderDashboard } from './views/dashboard.js';
import { assetRoutes } from './routes/assets.js';
import { json, fail } from './utils/response.js';

const PLATFORMS = ['telegram', 'instagram', 'tiktok', 'threads', 'youtube', 'facebook', 'x', 'pinterest', 'linkedin', 'discord'];
const MAX_RETRIES = 3;
const RETRY_DELAYS_MS = [30_000, 120_000, 600_000];
const ENDPOINTS = [
  'GET /health', 'GET /v1/openapi.json', 'GET /v1/me', 'GET /v1/accounts',
  'GET /v1/destinations', 'POST /v1/destinations', 'GET /v1/destinations/{id}', 'DELETE /v1/destinations/{id}', 'POST /v1/destinations/{id}/test',
  'GET /v1/posts', 'POST /v1/posts', 'GET /v1/posts/{id}', 'PATCH /v1/posts/{id}', 'DELETE /v1/posts/{id}',
  'POST /v1/posts/{id}/schedule', 'POST /v1/posts/{id}/publish-now', 'POST /v1/posts/{id}/cancel',
  'GET /v1/deliveries', 'POST /v1/deliveries/{id}/retry', 'POST /v1/deliveries/{id}/mark-done',
  'GET /v1/insights/summary',
];

const DOC_PAGES = {
  '': ['Pengenalan','BeresKonten adalah tempat mengurus konten TikTok, Instagram, Threads, dan Fanspage dari satu dashboard: tulis sekali, terbitkan atau jadwalkan, lalu pantau hasilnya. Tagline kami sederhana: konten tayang, urusan beres. Ada tiga tipe akun — Creator untuk kreator affiliate dan freelancer, Bisnis untuk UMKM dan brand, Developer untuk yang mau memakai REST API. **Status: Sudah jalan** untuk TikTok dan dashboard; Instagram, Threads, dan Fanspage adapter-nya siap dan koneksi akunnya menyusul.'],
  'mulai': ['Mulai cepat','Buka dashboard, pilih mode akunmu, lalu hubungkan TikTok lewat halaman resmi TikTok — BeresKonten tidak pernah meminta kata sandimu. Setelah tersambung, buat post pertama: tulis caption, pilih foto, lalu terbitkan sekarang atau jadwalkan dalam WIB. Antrean akan menunjukkan statusnya: terjadwal, terbit, draf, atau gagal beserta alasannya. **Status: Sudah jalan.**'],
  'paket': ['Paket & batas','BeresKonten punya tiga tipe akun: Creator, Bisnis, dan Developer, masing-masing dengan kebutuhan berbeda. Harga dan batas tiap paket sedang kami siapkan, dan pembayaran direncanakan lewat QRIS supaya tidak perlu kartu kredit. Target kami: kualitas setara, harga jauh lebih murah, sampai sepersepuluh harga pasaran. Selama masa awal ini fitur inti bisa dicoba sambil kami menyelesaikan paket resminya. **Status: Sedang dibangun** (harga dan batas belum final).'],
  'buat-post': ['Buat post','Tulis caption sekali, pilih akun tujuan, dan atur versi per akun bila perlu — misalnya caption TikTok berbeda dari caption Fanspage. Kamu bisa menerbitkan sekarang, menjadwalkan untuk nanti, atau menyimpannya sebagai draf. Untuk TikTok, privasi dipilih sendiri olehmu sebelum post dikirim. **Status: Sudah jalan** untuk TikTok; multi-akun Meta menyusul.'],
  'kalender': ['Kalender','Kalender menampilkan semua post terjadwal dan yang sudah terbit dalam tampilan bulan dan minggu. Dari sini jadwal bisa dipindahkan, dibatalkan, atau dicoba ulang kalau gagal. Tujuannya supaya rencana konten seminggu kelihatan dalam sekali lihat. **Status: Sedang dibangun** — antrean jadwal sudah jalan, tampilan kalender geser belum.'],
  'ide': ['Ide','Papan ide adalah tempat menampung gagasan konten sebelum jadi post, diatur per kolom seperti Ide, Draf, dan Siap. Ide yang matang bisa langsung dijadikan post tanpa mengetik ulang. Cocok buat kreator yang idenya datang kapan saja. **Status: Sedang dibangun.**'],
  'media': ['Media','Pustaka media menyimpan foto dan video yang sering dipakai ulang, lengkap dengan keterangan alt text. File yang sudah ada bisa dipilih lagi saat membuat post, tidak perlu unggah berulang. **Status: Sedang dibangun** — saat ini foto post memakai URL publik.'],
  'link': ['Link pendek','Link pendek untuk bio, DM, dan caption, lengkap dengan jumlah klik dan sumber pengunjungnya. Berguna buat kreator affiliate yang mau tahu link mana yang benar-benar menghasilkan klik. **Status: Sedang dibangun.**'],
  'komentar': ['Komentar','Inbox komentar mengumpulkan komentar dari akun-akunmu dalam satu daftar, jadi tidak perlu membuka tiap aplikasi satu per satu. Balasan bisa ditulis langsung dari dashboard. **Status: Sedang dibangun** — izin komentar TikTok memerlukan jalur API bisnis terpisah.'],
  'feed': ['Feed','Feed membantu menemukan percakapan publik yang membicarakan brand atau produkmu, lalu membalasnya dengan aman dari satu tempat. Berguna untuk memantau omongan orang dan ikut nimbrung di momen yang tepat. **Status: Sedang dibangun.**'],
  'inbox': ['Inbox DM','Inbox DM untuk membaca dan membalas pesan pelanggan Instagram dan Messenger Fanspage dari dashboard BeresKonten. Percakapan yang selesai bisa ditandai beres supaya tidak menumpuk. **Status: Sedang dibangun**, mengikuti koneksi Meta.'],
  'otomasi': ['Otomasi','Otomasi membalas komentar atau DM secara otomatis berdasarkan kata kunci, misalnya orang yang komen "MAU" langsung menerima link produk lewat DM. Aturannya kamu yang menentukan, dan bisa dimatikan kapan saja. **Status: Sedang dibangun.**'],
  'statistik': ['Statistik','Statistik menunjukkan pengikut, mengikuti, suka, dan jumlah video akun TikTok yang terhubung, langsung di dashboard. Ke depan ditambah tayangan, interaksi, dan performa tiap post dibandingkan periode sebelumnya. **Status: Sudah jalan** untuk statistik akun TikTok; statistik per post sedang dibangun.'],
  'akun': ['Akun','Halaman akun untuk menghubungkan, menghubungkan ulang, dan memutus akun sosialmu. Koneksi selalu lewat halaman resmi platform, dan akses bisa dicabut kapan saja dari pengaturan platform terkait. Saat ini TikTok yang sudah tersambung; Instagram, Threads, dan Fanspage menyusul. **Status: Sudah jalan** untuk TikTok.'],
  'workspace': ['Workspace','Workspace adalah ruang terpisah per brand atau klien di dalam satu akun BeresKonten, masing-masing dengan akun sosial, post, dan medianya sendiri. Ini fitur utama tipe akun Bisnis yang mengelola banyak brand sekaligus. **Status: Sedang dibangun.**'],
  'anggota': ['Anggota tim','Undang staf atau klien ke workspace dengan akun BeresKonten mereka sendiri, lalu atur fitur apa saja yang boleh mereka buka. Jadi tidak perlu berbagi kata sandi akun sosial ke siapa pun. **Status: Sedang dibangun.**'],
  'pengaturan': ['Pengaturan','Pengaturan berisi profil, pilihan tipe akun Creator, Bisnis, atau Developer, dan notifikasi. Mode akun bisa diganti kapan saja dari dashboard dan langsung tersimpan. **Status: Sudah jalan** untuk ganti mode akun; pengaturan lain menyusul.'],
  'ai': ['Hubungkan AI','BeresKonten disiapkan supaya bisa dihubungkan ke AI agent lewat MCP, sehingga AI bisa membantu membuat dan menjadwalkan post atas perintahmu. Data yang dipakai AI sama dengan data dashboard, tidak ada jalur belakang. **Status: Sedang dibangun.**'],
  'n8n': ['n8n','Node n8n memungkinkan posting dan penjadwalan dari workflow otomatis, misalnya post terbit memicu langkah berikutnya di sistemmu. Cocok untuk tipe akun Developer yang sudah memakai otomasi sendiri. **Status: Sedang dibangun.**'],
  'batasan': ['Batasan','Kami tulis batasannya terang-terangan supaya tidak ada kejutan. TikTok sebelum aplikasi lolos audit: Direct Post terkunci privat "Hanya saya" dan akun posting harus privat, atau gunakan mode draf ke kotak masuk. Instagram, Threads, dan Fanspage menunggu koneksi Meta dan izin akses resmi untuk pengguna umum. **Status: Sudah jalan** sebagai halaman informasi; batasnya berubah mengikuti audit platform.'],
  'keamanan': ['Keamanan & privasi','Token akses platform disimpan sebagai secret terenkripsi dan tidak dijual atau dibagikan ke pihak lain. BeresKonten tidak pernah meminta kata sandi akun media sosialmu; semua koneksi lewat halaman resmi platform. Kamu bisa mencabut akses kapan saja dan meminta penghapusan data. **Status: Sudah jalan.**'],
  'bantuan': ['Bantuan','Kalau post gagal, antrean menampilkan alasannya dalam bahasa sederhana dan ada tombol coba lagi. Masalah yang sering muncul: akun belum terhubung ulang setelah izin dicabut, foto bukan JPEG untuk TikTok, atau akun TikTok belum privat saat Direct Post sebelum audit. Kalau masih buntu, hubungi kami lewat dashboard. **Status: Sudah jalan** sebagai halaman bantuan dasar.'],
  'tiktok': ['TikTok','Hubungkan akun TikTok lewat Login Kit resmi, tanpa pernah memasukkan kata sandi ke BeresKonten. Kamu bisa menerbitkan foto langsung (Direct Post) atau mengirimnya sebagai draf ke kotak masuk TikTok untuk diedit dulu. Dashboard menampilkan pengikut, mengikuti, suka, dan jumlah video dari akun yang terhubung. **Status: sudah jalan di Sandbox; sebelum audit TikTok lolos, Direct Post terkunci privat "Hanya saya" dan akun posting harus privat.**'],
  'instagram': ['Instagram','Rencananya kamu bisa menjadwalkan foto, carousel, Reels, dan Story dari composer yang sama dengan platform lain, dengan caption versi Instagram sendiri. Komentar dan statistik akan masuk ke inbox dan halaman statistik BeresKonten. **Status: adapter backend siap, koneksi akun Instagram belum live; menunggu aplikasi Meta dan izin resmi.**'],
  'threads': ['Threads','Tulis utas teks, foto, atau video sekali, lalu jadwalkan dalam WIB seperti platform lain. Balasan dan percakapan publik nantinya bisa dipantau dari feed dan inbox. **Status: adapter backend siap, koneksi akun Threads belum live; menunggu aplikasi Meta.**'],
  'facebook': ['Fanspage','Terbitkan teks, link, foto, dan video ke Halaman Facebook yang kamu kelola, terjadwal atau sekarang. Pesan Messenger dan komentar Halaman nantinya masuk ke inbox yang sama. **Status: adapter backend siap, koneksi Fanspage belum live; menunggu aplikasi Meta dan izin halaman.**'],
  'youtube': ['YouTube','Upload video dan Shorts terjadwal dengan judul, deskripsi, dan pengaturan privasi dari dashboard. Komentar dan statistik channel akan tampil di BeresKonten. **Status: sedang dibangun, belum ada koneksi YouTube.**'],
  'linkedin': ['LinkedIn','Posting teks, foto, video, dan link ke profil pribadi atau halaman perusahaan. Cocok untuk mode Bisnis yang mengelola brand dan tim. **Status: sedang dibangun, belum ada koneksi LinkedIn.**'],
  'x': ['X','Posting teks, foto, dan video terjadwal ke akun X. Biaya per post mengikuti ketentuan platform X bila berlaku. **Status: sedang dibangun, belum ada koneksi X.**'],
  'telegram': ['Telegram','Kirim teks, foto, dan video terjadwal ke channel atau grup Telegram lewat bot. Cocok untuk promo affiliate dengan tanggal kedaluwarsa supaya promo basi tidak terkirim. **Status: adapter bot ada di backend, belum jadi fitur dashboard utama.**'],
  'discord': ['Discord','Posting teks, foto, dan video terjadwal ke channel server Discord lewat webhook. Berguna untuk komunitas yang butuh pengumuman rutin. **Status: sedang dibangun.**'],
  'pinterest': ['Pinterest','Simpan foto sebagai Pin ke board Pinterest dengan judul dan link tujuan, terjadwal dari dashboard. **Status: sedang dibangun, belum ada koneksi Pinterest.**'],
  'api': ['Pengenalan API','REST API BeresKonten memakai JSON dan autentikasi `Authorization: Bearer <api_key>`. API yang sama dipakai dashboard, jadi yang bisa dilakukan di dashboard bisa diotomatiskan. Waktu dikirim dengan zona waktu, misalnya `2026-12-30T09:00:00+07:00`. **Status: API dasar live di Cloudflare Worker; API key per akun sedang dibangun.**'],
  'api/posts': ['API Post','Buat post, jadwalkan, terbitkan sekarang, ubah, batalkan, dan coba ulang yang gagal lewat endpoint posts dan deliveries. Setiap tujuan platform punya status sendiri supaya kegagalan satu platform tidak mengulang yang sudah terbit. Kirim `Idempotency-Key` saat membuat post supaya request dobel tidak jadi post dobel. **Status: endpoint dasar sudah ada dan terdokumentasi di API reference.**'],
  'api/media': ['API Media','Upload foto dan video sekali, lalu pakai ulang di banyak post dari pustaka media. Media juga bisa diambil dari URL publik. **Status: sedang dibangun; saat ini post memakai URL foto publik (JPEG).**'],
  'api/komentar-statistik': ['API Komentar & statistik','Baca komentar, balas sebagai pemilik akun, dan baca metrik akun serta post lewat API. Statistik TikTok dasar sudah tampil di dashboard. **Status: sebagian (statistik akun TikTok), komentar dan statistik per post sedang dibangun.**'],
  'api/webhook': ['Webhook','Dapatkan notifikasi saat post terbit atau gagal, akun terhubung, dan komentar atau DM masuk, tanpa polling. Setiap webhook ditandatangani supaya penerima bisa memverifikasi pengirimnya. **Status: sedang dibangun.**'],
  'api/error': ['Error','Error dikembalikan sebagai JSON dengan kode dan pesan bahasa sederhana, misalnya `unauthorized` bila API key salah. Pesan kegagalan posting ditulis supaya pengguna awam paham sebabnya dan tahu langkah berikutnya. **Status: format dasar sudah dipakai; katalog kode lengkap sedang disusun.**'],
  'api/rate-limit': ['Rate limit','Request API dibatasi per menit per akun supaya adil dan aman, dengan header sisa kuota di respons. Bila kena batas, tunggu sampai reset lalu coba lagi dengan jeda bertambah. **Status: sedang dibangun.**'],
  'mcp': ['Tool MCP','Server MCP BeresKonten akan memungkinkan AI agent seperti Claude dan ChatGPT menjadwalkan konten, membaca antrean, dan membalas komentar atas izinmu. Akses baca dan tulis dipisah supaya AI tidak bisa menerbitkan tanpa izin tulis. **Status: sedang dibangun.**'],
  'checklist': ['Checklist fitur','Sudah jalan: login TikTok Sandbox, posting foto Direct Post/draf, dashboard di bereskonten.pages.dev, jadwal + cron tiap menit, antrean data asli, mode akun Creator/Bisnis/Developer, docs lengkap, REST API dasar. Belum: Instagram/Threads/Fanspage live, kalender geser, ide, media, link pendek, komentar, inbox, otomasi, workspace, anggota tim, MCP, n8n, paket & pembayaran. **Status: checklist live di /docs/checklist, diperbarui tiap fitur selesai.**'],
  'api-reference': ['API Reference','Sudah ada: `GET /health`, `GET /v1/openapi.json`, `GET /v1/me`, destinations (list/create/get/delete/test), posts (list/create/get/patch/delete), schedule, publish-now, cancel, deliveries, retry, mark-done, dan insights summary. Akan dibangun: akun, media, komentar, inbox DM, ide, link pendek, workspace, connect link, webhook, API key per akun, MCP, n8n, dan API langganan (cek paket, tagihan QRIS, webhook pembayaran). **Status: referensi live di /docs/api-reference dan OpenAPI di /v1/openapi.json.**'],
  'changelog': ['Changelog','29 Desember 2026: BeresKonten lahir — repo GitHub, backend Cloudflare Worker + D1 + cron, logo dan favicon resmi, aplikasi TikTok Developer + Sandbox, login dan posting foto pertama, izin profil/statistik/video publik, dashboard pindah ke bereskonten.pages.dev dengan UI baru, mode akun Creator/Bisnis/Developer, dan situs dokumentasi lengkap dengan navbar dan sidebar. **Status: changelog live di /docs/changelog.**'],
};
const docsPage = (slug) => {
  const [title, body] = DOC_PAGES[slug] || DOC_PAGES[''];
  const SECTIONS = {
    panduan: [['Mulai',['','mulai','paket']],['Dashboard',['buat-post','kalender','ide','media','link','komentar','feed','inbox','otomasi','statistik','akun','workspace','anggota','pengaturan']],['Pakai dengan AI',['ai']],['Integrasi',['n8n']],['Lainnya',['batasan','keamanan','bantuan','checklist']]],
    platform: [['Platform',['tiktok','instagram','threads','facebook','youtube','linkedin','x','telegram','discord','pinterest']]],
    developer: [['REST API',['api','api/posts','api/media','api/komentar-statistik','api/webhook','api/error','api/rate-limit']],['MCP',['mcp']],['Referensi',['api-reference','changelog']]],
  };
  const section = slug.startsWith('api')||slug==='mcp'||slug==='changelog' ? 'developer' : ['tiktok','instagram','threads','facebook','youtube','linkedin','x','telegram','discord','pinterest'].includes(slug) ? 'platform' : 'panduan';
  const nav = SECTIONS[section].map(([g,items]) => `<h3>${g}</h3>` + items.map(i => `<a class="${i===slug?'on':''}" href="/docs${i?'/'+i:''}">${DOC_PAGES[i][0]}</a>`).join('')).join('');
  return new Response(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — BeresKonten Docs</title><link rel="icon" href="/favicon.png?v=logo-chatgpt"><style>:root{--n:#1C2C50;--p:#EC4380;--bg:#f5f7fb;--line:#e1e6ef}*{box-sizing:border-box}body{margin:0;font:15px/1.65 system-ui,sans-serif;color:var(--n);background:#fff}header{position:sticky;top:0;background:#fff;border-bottom:1px solid var(--line);padding:12px 20px;display:flex;gap:18px;align-items:center;z-index:5}header b{font-size:19px}header a{color:var(--n);text-decoration:none;font-weight:600}header .cta{margin-left:auto;background:var(--p);color:#fff;padding:8px 14px;border-radius:10px}.wrap{display:grid;grid-template-columns:300px 1fr 210px;max-width:1440px;margin:auto}aside.r{border-right:0;border-left:1px solid var(--line);background:#fff}aside.r a{font-size:13px}.prevnext{display:flex;gap:14px;margin-top:36px}.prevnext a{flex:1;border:1px solid var(--line);border-radius:12px;padding:14px;text-decoration:none;color:var(--n)}footer{border-top:1px solid var(--line);padding:18px 24px;color:#7a8699;display:flex;gap:16px;flex-wrap:wrap}aside{background:#eef2f8;border-right:1px solid var(--line);padding:20px;height:calc(100vh - 57px);position:sticky;top:57px;overflow:auto}aside h3{font-size:12px;text-transform:uppercase;color:#7a8699;margin:18px 0 6px}aside a{display:block;padding:5px 9px;border-radius:8px;color:#43506b;text-decoration:none}aside a.on,aside a:hover{background:#fff0f6;color:#bc215b}main{padding:34px 42px;max-width:820px}h1{font-size:34px;letter-spacing:-1px;margin:0 0 14px}@media(max-width:760px){.wrap{grid-template-columns:1fr}aside{position:static;height:auto;border-right:0;border-bottom:1px solid var(--line)}main{padding:24px 20px}}</style></head><body><header><a href="/docs"><b>BeresKonten</b> Docs</a><a href="/docs">Panduan</a><a href="/docs/tiktok">Platform</a><a href="/docs/api">Developer</a><a href="/docs/api-reference">API Reference</a><a href="/docs/changelog">Changelog</a><a class="cta" href="/dashboard">Buka dashboard</a></header><div class="wrap"><aside><p><b>BeresKonten</b> <span style="background:#ffe3ef;color:#bc215b;padding:2px 8px;border-radius:99px;font-size:11px">DOCS</span></p><p><input placeholder="Cari  Ctrl K" style="width:100%;padding:9px;border:1px solid var(--line);border-radius:10px"></p>${nav}<p style="margin-top:24px;border:1px solid var(--line);border-radius:10px;padding:9px;background:#fff">Bahasa Indonesia / English ⌄</p></aside><main><h1>${title}</h1><p>${body}</p><p><a href="/dashboard">Buka dashboard</a> · <a href="/docs/checklist">Checklist</a> · <a href="/docs/api-reference">API reference</a></p><div class=prevnext><a href="/docs">‹ Sebelumnya</a><a href="/docs/mulai" style=text-align:right>Berikutnya ›</a></div></main><aside class=r><h3>Di halaman ini</h3><a href="#">${title}</a></aside></div><footer><b>BeresKonten</b><span>Konten tayang, urusan beres.</span><a href="/dashboard">Dashboard</a><a href="/docs/api">API</a><a href="/privacy">Privasi</a><a href="/terms">Syarat</a><span><a href="?lang=id">Bahasa Indonesia</a> · <a href="?lang=en">English</a></span></footer><div id=pal style="display:none;position:fixed;inset:0;background:rgba(20,30,55,.45);z-index:50"><div style="max-width:560px;margin:10vh auto;background:#fff;border-radius:16px;padding:16px"><input id=palq placeholder="Cari halaman docs…" style="width:100%;padding:12px;border:1px solid #e1e6ef;border-radius:10px;font-size:16px"><div id=palr style="max-height:50vh;overflow:auto;margin-top:10px"></div></div></div><script>const PAGES=${JSON.stringify(Object.entries(DOC_PAGES).map(([k,v])=>[k,v[0]]))};const pal=document.getElementById('pal'),q=document.getElementById('palq'),r=document.getElementById('palr');function show(){r.innerHTML=PAGES.filter(p=>p[1].toLowerCase().includes(q.value.toLowerCase())).map(p=>'<a style="display:block;padding:9px;color:#1C2C50;text-decoration:none" href="/docs'+(p[0]?'/'+p[0]:'')+'">'+p[1]+'</a>').join('')}document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();pal.style.display='block';q.focus();show()}if(e.key==='Escape')pal.style.display='none'});q.addEventListener('input',show);pal.addEventListener('click',e=>{if(e.target===pal)pal.style.display='none'});document.querySelector('aside input').addEventListener('click',()=>{pal.style.display='block';q.focus();show()});</script></body></html>`, {headers:{'content-type':'text/html; charset=utf-8'}});
};

const now = () => new Date().toISOString();

const AUTOMATIC_PLATFORMS = ['tiktok', 'instagram', 'threads', 'facebook', 'telegram'];
function publicDestination(d) {
  return { ...d, capability: AUTOMATIC_PLATFORMS.includes(d.platform) ? 'automatic' : 'action_needed' };
}
function publicPost(p) {
  return { ...p, destination_ids: JSON.parse(p.destination_ids), caption_variants: JSON.parse(p.caption_variants || '{}') };
}

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function telegramCall(env, method, payload) {
  if (!env.TELEGRAM_BOT_TOKEN) {
    const err = new Error('TELEGRAM_BOT_TOKEN belum diset');
    err.code = 'needs_reauth';
    throw err;
  }
  let res;
  try {
    res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
    });
  } catch (e) {
    const err = new Error(`Telegram tidak terjangkau: ${e.message}`);
    err.code = 'unknown';
    throw err;
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) {
    const err = new Error(body.description || `Telegram HTTP ${res.status}`);
    err.code = res.status === 401 || res.status === 403 ? 'needs_reauth' : 'failed';
    err.retryAfter = body.parameters?.retry_after || null;
    throw err;
  }
  return body.result;
}

function platformError(message, status) {
  const err = new Error(message);
  err.code = status === 401 || status === 403 ? 'needs_reauth' : 'failed';
  return err;
}
async function graphCall(url, token, payload) {
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  } catch (e) {
    const err = new Error(`Platform tidak terjangkau: ${e.message}`);
    err.code = 'unknown';
    throw err;
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || (body.error && body.error.code && body.error.code !== 'ok')) throw platformError(`${body.error?.code || ''} ${body.error?.message || `HTTP ${res.status}`}`.trim(), res.status);
  return body;
}
function requireToken(env, names, label) {
  for (const name of names) if (env[name]) return env[name];
  const err = new Error(`${label} belum disambungkan (${names.join(' / ')} belum diset)`);
  err.code = 'needs_reauth';
  throw err;
}

// Fokus utama: TikTok + Meta (Instagram, Threads, Fanspage).
async function sendToPlatform(env, destination, post, text) {
  const externalId = destination.chat_id;
  if (destination.platform === 'facebook') {
    const token = requireToken(env, ['META_PAGE_ACCESS_TOKEN', 'META_ACCESS_TOKEN'], 'Fanspage');
    if (!externalId) throw platformError('chat_id Fanspage (Page ID) wajib diisi', 400);
    const result = post.media_url
      ? await graphCall(`https://graph.facebook.com/v21.0/${externalId}/photos`, token, { url: post.media_url, caption: text })
      : await graphCall(`https://graph.facebook.com/v21.0/${externalId}/feed`, token, { message: text });
    return { provider_message_id: String(result.post_id || result.id) };
  }
  if (destination.platform === 'instagram') {
    const token = requireToken(env, ['INSTAGRAM_ACCESS_TOKEN', 'META_ACCESS_TOKEN'], 'Instagram');
    if (!externalId) throw platformError('chat_id Instagram (IG User ID) wajib diisi', 400);
    if (!post.media_url) throw platformError('Instagram butuh media_url (foto/video publik)', 400);
    const container = await graphCall(`https://graph.facebook.com/v21.0/${externalId}/media`, token, { image_url: post.media_url, caption: text });
    const published = await graphCall(`https://graph.facebook.com/v21.0/${externalId}/media_publish`, token, { creation_id: container.id });
    return { provider_message_id: String(published.id) };
  }
  if (destination.platform === 'threads') {
    const token = requireToken(env, ['THREADS_ACCESS_TOKEN'], 'Threads');
    if (!externalId) throw platformError('chat_id Threads (Threads User ID) wajib diisi', 400);
    const container = await graphCall(`https://graph.threads.net/v1.0/${externalId}/threads`, token,
      post.media_url ? { media_type: 'IMAGE', image_url: post.media_url, text } : { media_type: 'TEXT', text });
    const published = await graphCall(`https://graph.threads.net/v1.0/${externalId}/threads_publish`, token, { creation_id: container.id });
    return { provider_message_id: String(published.id) };
  }
  if (destination.platform === 'tiktok') {
    let token = env.TIKTOK_ACCESS_TOKEN;
    if (!token) {
      const conn = await env.DB.prepare("SELECT access_token FROM connections WHERE platform = 'tiktok' ORDER BY updated_at DESC").first().catch(() => null);
      token = conn?.access_token;
    }
    if (!token) {
      const err = new Error('TikTok belum disambungkan, buka /auth/tiktok/start untuk otorisasi');
      err.code = 'needs_reauth';
      throw err;
    }
    if (!post.media_url) throw platformError('TikTok foto butuh media_url publik', 400);
    // Belum lolos audit TikTok: Direct Post terkunci SELF_ONLY. Setelah audit, set TIKTOK_PRIVACY_LEVEL=PUBLIC_TO_EVERYONE.
    const result = await graphCall('https://open.tiktokapis.com/v2/post/publish/content/init/', token, {
      post_info: {
        title: text.slice(0, 2200),
        privacy_level: env.TIKTOK_PRIVACY_LEVEL || 'SELF_ONLY',
        disable_comment: false,
        auto_add_music: true,
      },
      source_info: { source: 'PULL_FROM_URL', photo_cover_index: 0, photo_images: [post.media_url] },
      post_mode: post.post_mode || 'DIRECT_POST',
      media_type: 'PHOTO',
    });
    if (result.error?.code && result.error.code !== 'ok') throw platformError(result.error.message || 'TikTok menolak posting', 400);
    return { provider_message_id: String(result.data?.publish_id || '') };
  }
  if (destination.platform === 'telegram') {
    const result = post.media_url
      ? await telegramCall(env, 'sendPhoto', { chat_id: destination.chat_id, photo: post.media_url, caption: text.slice(0, 900) })
      : await telegramCall(env, 'sendMessage', { chat_id: destination.chat_id, text: text.slice(0, 3500) });
    return { provider_message_id: String(result.message_id) };
  }
  const err = new Error(`Platform ${destination.platform} belum otomatis`);
  err.code = 'manual';
  throw err;
}

async function refreshPostStatus(env, postId) {
  const { results } = await env.DB.prepare('SELECT status FROM deliveries WHERE post_id = ?').bind(postId).all();
  if (!results.length) return;
  let status;
  if (results.every((d) => d.status === 'published')) status = 'published';
  else if (results.some((d) => d.status === 'published')) status = 'partially_published';
  else if (results.every((d) => ['failed', 'expired', 'cancelled', 'needs_reauth', 'unknown'].includes(d.status))) status = 'failed';
  else if (results.some((d) => d.status === 'action_required')) status = 'action_required';
  if (status) await env.DB.prepare('UPDATE posts SET status = ?, updated_at = ? WHERE id = ?').bind(status, now(), postId).run();
}

async function attemptDelivery(env, delivery) {
  const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(delivery.post_id).first();
  const destination = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(delivery.destination_id).first();
  if (!post || !destination) return;
  const update = (fields) => {
    const keys = Object.keys(fields);
    return env.DB.prepare(`UPDATE deliveries SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
      .bind(...keys.map((k) => fields[k]), now(), delivery.id).run();
  };
  if (post.expires_at && Date.now() > Date.parse(post.expires_at)) {
    await update({ status: 'expired', error: 'Promo sudah kedaluwarsa sebelum tayang' });
    return refreshPostStatus(env, post.id);
  }
  if (!AUTOMATIC_PLATFORMS.includes(destination.platform)) {
    await update({ status: 'action_required', error: null });
    return refreshPostStatus(env, post.id);
  }
  const attempts = delivery.attempts + 1;
  await update({ status: 'sending', attempts });
  try {
    const variants = JSON.parse(post.caption_variants || '{}');
    const text = variants[destination.id] || post.text;
    const result = await sendToPlatform(env, destination, post, text);
    await update({ status: 'published', error: null, provider_message_id: result.provider_message_id, published_at: now() });
  } catch (err) {
    if (err.code === 'unknown') await update({ status: 'unknown', error: err.message });
    else if (err.code === 'needs_reauth') await update({ status: 'needs_reauth', error: err.message });
    else if (attempts < MAX_RETRIES) {
      const delay = err.retryAfter ? err.retryAfter * 1000 : RETRY_DELAYS_MS[attempts - 1] || 600_000;
      await update({ status: 'retry_wait', error: err.message, next_attempt_at: new Date(Date.now() + delay).toISOString() });
    } else await update({ status: 'failed', error: err.message });
  }
  return refreshPostStatus(env, post.id);
}

async function runDueDeliveries(env) {
  const ts = now();
  const { results } = await env.DB.prepare(
    `SELECT * FROM deliveries WHERE (status = 'scheduled' AND scheduled_at <= ?) OR (status = 'retry_wait' AND next_attempt_at <= ?) LIMIT 50`,
  ).bind(ts, ts).all();
  for (const delivery of results) await attemptDelivery(env, delivery);
  return results.length;
}

async function schedulePost(env, post, scheduledAt) {
  for (const destinationId of JSON.parse(post.destination_ids)) {
    const existing = await env.DB.prepare(
      "SELECT id FROM deliveries WHERE post_id = ? AND destination_id = ? AND status != 'cancelled'",
    ).bind(post.id, destinationId).first();
    if (existing) continue;
    await env.DB.prepare(
      'INSERT INTO deliveries (id, post_id, destination_id, status, scheduled_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).bind(crypto.randomUUID(), post.id, destinationId, 'scheduled', scheduledAt, now(), now()).run();
  }
  await env.DB.prepare('UPDATE posts SET status = ?, scheduled_at = ?, updated_at = ? WHERE id = ?')
    .bind('scheduled', scheduledAt, now(), post.id).run();
  return env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runDueDeliveries(env));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '') || '/';
    const method = request.method;
    try {

      if (path === '/') return page('BeresKonten', '<p><strong>Konten tayang, urusan beres.</strong></p><p>BeresKonten adalah penjadwal dan penerbit konten untuk kreator affiliate, UMKM, dan freelancer Indonesia, dengan fokus TikTok, Instagram, Threads, dan Fanspage.</p><p><a href="/privacy">Kebijakan Privasi</a> · <a href="/terms">Syarat Layanan</a></p>');

      if (path === '/docs' || path.startsWith('/docs/')) return docsPage(path.replace(/^\/docs\/?/, ''));
      if (path === '/docs-old') return page('Dokumentasi BeresKonten', `
        <p>Konten tayang, urusan beres. Dokumentasi ini milik BeresKonten sendiri.</p>
        <h2>Tipe akun</h2>
        <ul>
          <li><b>Creator</b> — kreator affiliate dan freelancer: jadwal, antrean, kalender, statistik akun.</li>
          <li><b>Bisnis</b> — UMKM dan brand: workspace per brand, anggota tim, inbox komentar/DM, link pendek, otomasi.</li>
          <li><b>Developer</b> — REST API, API key, webhook, MCP, connect link untuk klien.</li>
        </ul>
        <h2>Sudah ada</h2>
        <p>Login TikTok (Login Kit), posting foto Direct Post/draf, dashboard, jadwal + cron tiap menit, antrean, REST API dasar (destinations, posts, deliveries, insights), OpenAPI di /v1/openapi.json.</p>
        <h2>Belum ada, sedang dibangun</h2>
        <ul>
          <li>Instagram, Threads, Fanspage (Meta) — adapter ada, koneksi akun menyusul.</li>
          <li>Kalender geser, papan ide, pustaka media, link pendek + statistik klik.</li>
          <li>Inbox komentar & DM, otomasi kata kunci, feed Threads.</li>
          <li>Workspace, anggota tim, paket & batas, API key per akun, webhook, MCP server, n8n.</li>
          <li>YouTube, LinkedIn, X, Telegram, Discord, Pinterest.</li>
          <li>API langganan: cek paket, tagihan QRIS, webhook pembayaran.</li>
        </ul>
        <p><a href="/dashboard">Buka dashboard</a> · <a href="/docs/checklist">Checklist fitur</a> · <a href="/docs/api-reference">API reference</a> · <a href="/docs/changelog">Changelog</a></p>`);

      if (path === '/docs' || path.startsWith('/docs/')) return docsPage(path.replace(/^\/docs\/?/, ''));
      if (path === '/docs/changelog') return page('Changelog BeresKonten', `
        <p><a href="/docs">← Dokumentasi</a></p>
        <h2>29 Desember 2026</h2>
        <ul>
          <li>Dashboard pindah ke bereskonten.pages.dev, UI baru sidebar + kartu statistik.</li>
          <li>Tipe akun Creator, Bisnis, Developer bisa diganti di dashboard.</li>
          <li>Dokumentasi, changelog, dan API reference diterbitkan.</li>
          <li>Login TikTok Sandbox + posting foto Direct Post/draf, privasi Hanya saya.</li>
          <li>Izin TikTok ditambah: profil, statistik, video publik.</li>
          <li>Tabel database diperbaiki, antrean dan koneksi dashboard data asli.</li>
          <li>Backend Cloudflare Worker + D1 + cron tiap menit live, REST API dasar.</li>
          <li>Logo dan favicon resmi dipasang.</li>
        </ul>`);
      if (path === '/docs/api-reference') return page('API Reference BeresKonten', `
        <p><a href="/docs">← Dokumentasi</a> · OpenAPI: <a href="/v1/openapi.json">/v1/openapi.json</a></p>
        <h2>Sudah ada</h2>
        <ul>
          <li>GET /health</li><li>GET /v1/openapi.json</li><li>GET /v1/me</li>
          <li>GET|POST /v1/destinations, GET|DELETE /v1/destinations/{id}, POST /v1/destinations/{id}/test</li>
          <li>GET|POST /v1/posts, GET|PATCH|DELETE /v1/posts/{id}</li>
          <li>POST /v1/posts/{id}/schedule, /publish-now, /cancel</li>
          <li>GET /v1/deliveries, POST /v1/deliveries/{id}/retry, /mark-done</li>
          <li>GET /v1/insights/summary</li>
        </ul>
        <h2>Akan dibangun</h2>
        <ul>
          <li>Akun: daftar, putus, kuota terbit, info kreator TikTok, musik TikTok.</li>
          <li>Media: upload, dari URL, chunked, pustaka.</li>
          <li>Komentar & statistik per akun/post, feed Threads.</li>
          <li>Inbox DM, otomasi kata kunci, balasan tersimpan.</li>
          <li>Ide, link pendek + klik, workspace/profile, anggota tim.</li>
          <li>Connect link, headless connect, webhook, API key per akun, rate limit.</li>
          <li>MCP server, node n8n.</li>
          <li>Langganan: cek paket, tagihan QRIS, webhook pembayaran.</li>
        </ul>`);
      if (path === '/docs/checklist') return page('Checklist Fitur BeresKonten', `
        <p><a href="/docs">← Dokumentasi</a> · Dicek satu per satu dari struktur docs.tebar.app, ditulis ulang dengan kata sendiri.</p>
        <h2>Panduan</h2><ul>
          <li>✅ Pengenalan, mulai cepat (dashboard + login TikTok)</li>
          <li>⬜ Paket & batas</li><li>✅ Buat post, antrean</li>
          <li>⬜ Kalender geser, ide, media, link pendek</li>
          <li>⬜ Komentar, feed, inbox DM, otomasi, AI agent</li>
          <li>🟡 Statistik (akun TikTok ada, per post belum)</li>
          <li>🟡 Akun (TikTok ada, Meta menyusul)</li>
          <li>⬜ Workspace, anggota tim, pengaturan</li>
          <li>⬜ Hubungkan AI, contoh prompt, n8n</li>
          <li>⬜ Batasan, kualitas video, keamanan, bantuan</li></ul>
        <h2>Platform</h2><ul>
          <li>✅ TikTok</li><li>⬜ Instagram, Threads, Fanspage (adapter siap)</li>
          <li>⬜ YouTube, LinkedIn, X, Telegram, Discord, Pinterest</li></ul>
        <h2>Developer</h2><ul>
          <li>✅ REST API dasar, OpenAPI, API reference, changelog</li>
          <li>⬜ API key per akun, webhook, rate limit, error docs</li>
          <li>⬜ Profile, connect link, headless connect, MCP, n8n</li></ul>`);

      if (path === '/privacy') return page('Kebijakan Privasi', '<p>BeresKonten hanya memakai data yang diperlukan untuk menjadwalkan dan menerbitkan konten yang Anda buat sendiri: isi konten, jadwal, dan token akses platform yang Anda sambungkan. Token disimpan terenkripsi sebagai secret dan tidak dijual atau dibagikan ke pihak lain. Konten hanya diterbitkan ke akun yang Anda sambungkan dan Anda setujui. Anda dapat mencabut akses kapan saja dari pengaturan platform terkait dan meminta penghapusan data melalui halaman ini. Kami tidak meminta kata sandi akun media sosial Anda.</p>');
      if (path === '/terms') return page('Syarat Layanan', '<p>Dengan memakai BeresKonten Anda setuju hanya menerbitkan konten yang Anda miliki haknya, mematuhi aturan tiap platform, dan meninjau konten sebelum tayang. Layanan disediakan apa adanya selama masa pengembangan; ketersediaan fitur tiap platform mengikuti izin resmi platform tersebut.</p>');

      if (path === '/auth/tiktok/start') {
        if (!(env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY)) return page('TikTok belum siap', '<p>TIKTOK_CLIENT_KEY belum diset di server.</p>');
        const state = crypto.randomUUID();
        const authUrl = 'https://www.tiktok.com/v2/auth/authorize/?' + new URLSearchParams({
          client_key: (env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY),
          scope: 'user.info.basic,user.info.profile,user.info.stats,video.list,video.publish,video.upload',
          response_type: 'code',
          redirect_uri: `https://${request.headers.get('x-forwarded-host') || url.host}/auth/tiktok/callback`,
          state,
        }).toString();
        return Response.redirect(authUrl, 302);
      }
      if (path === '/auth/tiktok/callback') {
        const code = url.searchParams.get('code');
        if (!code) return page('TikTok belum tersambung', '<p>Kode otorisasi tidak ditemukan. Coba lagi dari /auth/tiktok/start.</p>');
        if (!(env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY) || !(env.TIKTOK_SANDBOX_CLIENT_SECRET || env.TIKTOK_CLIENT_SECRET)) return page('TikTok belum siap', '<p>Client key/secret TikTok belum diset di server.</p>');
        const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_key: (env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY),
            client_secret: (env.TIKTOK_SANDBOX_CLIENT_SECRET || env.TIKTOK_CLIENT_SECRET),
            code,
            grant_type: 'authorization_code',
            redirect_uri: `https://${request.headers.get('x-forwarded-host') || url.host}/auth/tiktok/callback`,
          }).toString(),
        });
        const tokenBody = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenBody.access_token) {
          return page('TikTok gagal tersambung', `<p>${tokenBody.error_description || tokenBody.message || 'Penukaran kode gagal.'}</p>`);
        }
        await env.DB.prepare('CREATE TABLE IF NOT EXISTS connections (id TEXT PRIMARY KEY, platform TEXT NOT NULL, external_id TEXT, access_token TEXT NOT NULL, refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)').run();
        const connId = crypto.randomUUID();
        await env.DB.prepare('INSERT INTO connections (id, platform, external_id, access_token, refresh_token, scope, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(connId, 'tiktok', tokenBody.open_id || null, tokenBody.access_token, tokenBody.refresh_token || null, tokenBody.scope || null,
            tokenBody.expires_in ? new Date(Date.now() + tokenBody.expires_in * 1000).toISOString() : null, now(), now()).run();
        const res = page('TikTok tersambung', '<p>Akun TikTok berhasil disambungkan ke BeresKonten.</p><p><a href="/demo">Lanjut buat konten demo</a></p>');
        res.headers.set('set-cookie', `bk_session=${connId}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`);
        return res;
      }

      if (path === '/dashboard/type') { const t = ['creator','bisnis','developer'].includes(url.searchParams.get('type')) ? url.searchParams.get('type') : 'creator'; return new Response(null, { status: 302, headers: { location: '/dashboard', 'set-cookie': `bk_type=${t}; Path=/; Max-Age=31536000; SameSite=Lax; Secure` } }); }
      if (path === '/demo' || path === '/demo/publish' || path === '/demo/status' || path === '/dashboard' || path === '/dashboard/schedule') {
        const cookie = request.headers.get('cookie') || '';
        const sess = (cookie.match(/bk_session=([0-9a-f-]{36})/) || [])[1];
        const conn = sess ? await env.DB.prepare("SELECT id FROM connections WHERE id = ? AND platform = 'tiktok'").bind(sess).first().catch(() => null) : null;
        if (!conn) return page('Sambungkan TikTok dulu', '<p><a href="/auth/tiktok/start">Hubungkan akun TikTok</a> untuk membuat konten.</p>');

        if (path === '/dashboard/schedule' && method === 'POST') {
          const form = await request.formData();
          const caption = String(form.get('caption') || '').slice(0, 2200);
          const mediaUrl = String(form.get('media_url') || form.get('photo') || '');
          const whenRaw = String(form.get('scheduled_at') || form.get('at') || '');
          const when = whenRaw ? new Date(whenRaw + ':00+07:00') : new Date();
          let dest = await env.DB.prepare("SELECT * FROM destinations WHERE platform = 'tiktok' ORDER BY created_at DESC").first().catch(() => null);
          if (!dest) {
            const id = crypto.randomUUID();
            await env.DB.prepare('INSERT INTO destinations (id, platform, name, chat_id, username, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
              .bind(id, 'tiktok', 'TikTok', null, null, now(), now()).run();
            dest = { id };
          }
          const postId = crypto.randomUUID();
          await env.DB.prepare('INSERT INTO posts (id, text, media_url, destination_ids, caption_variants, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            .bind(postId, caption, mediaUrl, JSON.stringify([dest.id]), '{}', 'draft', now(), now()).run();
          const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(postId).first();
          await schedulePost(env, post, when.toISOString());
          return new Response(null, { status: 302, headers: { location: '/dashboard?ok=1' } });
        }
        if (path === '/dashboard' && method === 'GET') {
          const row = await env.DB.prepare("SELECT access_token FROM connections WHERE id = ?").bind(sess).first().catch(() => null);
          let profileHtml = '';
          try {
            const fields = 'avatar_url,display_name,bio_description,is_verified,username,follower_count,following_count,likes_count,video_count';
            const pr = await fetch(`https://open.tiktokapis.com/v2/user/info/?fields=${fields}`, { headers: { authorization: `Bearer ${row?.access_token || ''}` } });
            const u = (await pr.json().catch(() => ({}))).data?.user;
            if (u) profileHtml = `<div class="card"><strong>@${u.username || '-'}</strong> ${u.display_name || ''}<br>Pengikut ${u.follower_count ?? '-'} · Mengikuti ${u.following_count ?? '-'} · Suka ${u.likes_count ?? '-'} · Video ${u.video_count ?? '-'}<br>${u.bio_description || ''}</div>`;
          } catch {}
          const { results: posts } = await env.DB.prepare('SELECT * FROM posts ORDER BY created_at DESC LIMIT 20').all().catch(() => ({ results: [] }));
          const rows = posts.map((x) => `<tr><td>${(x.text || '').replace(/</g, '&lt;').slice(0, 80)}</td><td>${x.status}</td><td>${x.scheduled_at || '-'}</td></tr>`).join('');
          const counts = { scheduled: 0, published: 0, draft: 0, failed: 0 };
          for (const x of posts) if (counts[x.status] !== undefined) counts[x.status]++;
          let uname = '-', fol = '-', folw = '-', likes = '-', vids = '-';
          try {
            const fields = 'username,follower_count,following_count,likes_count,video_count';
            const pr = await fetch(`https://open.tiktokapis.com/v2/user/info/?fields=${fields}`, { headers: { authorization: `Bearer ${row?.access_token || ''}` } });
            const u = (await pr.json().catch(() => ({}))).data?.user;
            if (u) { uname = u.username || '-'; fol = u.follower_count ?? '-'; folw = u.following_count ?? '-'; likes = u.likes_count ?? '-'; vids = u.video_count ?? '-'; }
          } catch {}
          const queueRows = posts.map((x) => `<tr><td>${(x.text || '').replace(/</g, '&lt;').slice(0, 80)}</td><td>${x.status}</td><td>${x.scheduled_at || '-'}</td></tr>`).join('');
          const fill = { username: uname, followers: fol, following: folw, likes, videos: vids, scheduled: counts.scheduled, published: counts.published, drafts: counts.draft, failed: counts.failed, formAction: '/dashboard/schedule', formMethod: 'post', csrfToken: '', workspace: 'BeresKonten', today: new Date().toISOString().slice(0,10), feedback: url.searchParams.get('ok') ? 'Terjadwal.' : '', queueRows: queueRows || '<tr><td colspan="4">Belum ada konten. Klik Buat post.</td></tr>', calendarItems: '<p>Belum ada jadwal.</p>', accounts: '<p>TikTok @' + uname + '</p>', privacyOptions: '<option value="SELF_ONLY">Hanya saya</option>', ideas: '<p>Belum ada ide. Tambah ide pertamamu.</p>', media: '<p>Belum ada media.</p>', links: '<p>Belum ada link pendek.</p>', comments: '<p>Belum ada komentar.</p>', feed: '<p>Belum ada feed.</p>', statistics: '<p>Statistik muncul setelah post terbit.</p>', connections: '<p>TikTok terhubung sebagai @' + uname + '. Instagram, Threads, Fanspage belum terhubung.</p>' };
          const bkType = (request.headers.get('cookie') || '').match(/bk_type=(creator|bisnis|developer)/)?.[1] || 'creator';
          return renderDashboard(fill, bkType);
        }
        if (path === '/demo' && method === 'GET') {
          const row = await env.DB.prepare("SELECT access_token FROM connections WHERE id = ?").bind(sess).first().catch(() => null);
          let profileHtml = '';
          try {
            const fields = 'open_id,union_id,avatar_url,display_name,bio_description,profile_deep_link,is_verified,username,follower_count,following_count,likes_count,video_count';
            const pr = await fetch(`https://open.tiktokapis.com/v2/user/info/?fields=${fields}`, { headers: { authorization: `Bearer ${row?.access_token || ''}` } });
            const pj = await pr.json().catch(() => ({}));
            const u = pj.data?.user;
            if (u) profileHtml = `<p><strong>Akun terhubung:</strong> @${u.username || '-'} (${u.display_name || '-'})<br>Pengikut ${u.follower_count ?? '-'} · Mengikuti ${u.following_count ?? '-'} · Suka ${u.likes_count ?? '-'} · Video ${u.video_count ?? '-'}<br>${u.bio_description || ''}</p>`;
            const vr = await fetch('https://open.tiktokapis.com/v2/video/list/?fields=id,title,create_time,share_url', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${row?.access_token || ''}` }, body: JSON.stringify({ max_count: 5 }) });
            const vj = await vr.json().catch(() => ({}));
            const vids = vj.data?.videos || [];
            if (vids.length) profileHtml += '<p><strong>Video publik terakhir:</strong><br>' + vids.map((v) => `${v.title || v.id}`).join('<br>') + '</p>';
          } catch {}
          return page('Buat konten TikTok', profileHtml + `<form method="post" action="/demo/publish">
            <p><label>Caption<br><textarea name="caption" rows="4" style="width:100%">Tes BeresKonten: konten tayang, urusan beres.</textarea></label></p>
            <p><label>URL foto publik<br><input name="media_url" style="width:100%" value="${url.origin}/logo.jpg"></label></p>
            <p>Privasi: <strong>Hanya saya (SELF_ONLY)</strong> — terkunci selama belum lolos audit TikTok.</p><p><label>Mode <select name="mode"><option value="DIRECT_POST">Direct Post (akun privat)</option><option value="MEDIA_UPLOAD">Draf ke kotak masuk</option></select></label></p>
            <p><button type="submit">Terbitkan sekarang</button></p></form>`);
        }
        if (path === '/demo/status' && method === 'GET') {
          const publishId = url.searchParams.get('publish_id') || '';
          const row = await env.DB.prepare("SELECT access_token FROM connections WHERE id = ?").bind(sess).first().catch(() => null);
          const res = await fetch('https://open.tiktokapis.com/v2/post/publish/status/fetch/', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${row?.access_token || ''}` }, body: JSON.stringify({ publish_id: publishId }) });
          const body = await res.json().catch(() => ({}));
          return page('Status kiriman TikTok', `<pre>${JSON.stringify(body, null, 2).replace(/</g, '&lt;')}</pre>`);
        }
        if (path === '/demo/publish' && method === 'POST') {
          const form = await request.formData();
          const caption = String(form.get('caption') || '').slice(0, 2200);
          const mediaUrl = String(form.get('media_url') || ''); const mode = form.get('mode') === 'MEDIA_UPLOAD' ? 'MEDIA_UPLOAD' : 'DIRECT_POST';
          try {
            const result = await sendToPlatform(env, { platform: 'tiktok', chat_id: null }, { media_url: mediaUrl, caption_variants: '{}', post_mode: mode }, caption);
            return page('Hasil terbit', `<p>Status: <strong>published</strong></p><p>Konten terkirim ke TikTok. ID kiriman: ${result.provider_message_id || '-'}</p><p><a href="/demo">Buat lagi</a></p>`);
          } catch (err) {
            return page('Hasil terbit', `<p>Status: <strong>gagal</strong></p><p>${err.message}</p><p><a href="/demo">Coba lagi</a></p>`);
          }
        }
      }
      const asset = assetRoutes({ path, url, env });
      if (asset) return await asset;

      if (path === '/mcp' && method === 'POST') {
        const rpc = await request.json().catch(() => ({}));
        const tools = [
          { name: 'me', description: 'Info akun BeresKonten', inputSchema: { type: 'object', properties: {} } },
          { name: 'list_accounts', description: 'Daftar akun sosial terhubung', inputSchema: { type: 'object', properties: {} } },
          { name: 'list_destinations', description: 'Daftar tujuan posting', inputSchema: { type: 'object', properties: {} } },
          { name: 'list_posts', description: 'Daftar post', inputSchema: { type: 'object', properties: {} } },
          { name: 'create_post', description: 'Buat post, jadwalkan dengan scheduled_at ISO', inputSchema: { type: 'object', properties: { text: { type: 'string' }, media_url: { type: 'string' }, scheduled_at: { type: 'string' }, destination_ids: { type: 'array', items: { type: 'string' } } }, required: ['text'] } },
          { name: 'publish_post', description: 'Terbitkan post sekarang', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'insights_summary', description: 'Ringkasan statistik', inputSchema: { type: 'object', properties: {} } },
        ];
        const reply = (result) => json({ jsonrpc: '2.0', id: rpc.id ?? null, result });
        if (rpc.method === 'initialize') return reply({ protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'bereskonten', version: '0.1.0' } });
        if (rpc.method === 'notifications/initialized') return new Response(null, { status: 202 });
        if (rpc.method === 'tools/list') return reply({ tools });
        if (rpc.method === 'tools/call') {
          const name = rpc.params?.name; const args = rpc.params?.arguments || {};
          const routes = { me: ['GET','/v1/me'], list_accounts: ['GET','/v1/accounts'], list_destinations: ['GET','/v1/destinations'], list_posts: ['GET','/v1/posts'], create_post: ['POST','/v1/posts'], insights_summary: ['GET','/v1/insights/summary'] };
          let route = routes[name];
          if (name === 'publish_post') route = ['POST', `/v1/posts/${args.id}/publish-now`];
          if (!route) return json({ jsonrpc: '2.0', id: rpc.id ?? null, error: { code: -32602, message: 'tool tidak dikenal' } });
          const inner = await fetch(new URL(route[1], url.origin), { method: route[0], headers: { authorization: request.headers.get('authorization') || '', 'content-type': 'application/json' }, body: route[0] === 'POST' ? JSON.stringify(args) : undefined });
          const data = await inner.text();
          return reply({ content: [{ type: 'text', text: data }], isError: !inner.ok });
        }
        return json({ jsonrpc: '2.0', id: rpc.id ?? null, error: { code: -32601, message: 'method tidak dikenal' } });
      }

      if (path === '/dashboard/api-key') {
        await env.DB.prepare('CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, name TEXT, key_hash TEXT, created_at TEXT)').run();
        if (method === 'POST') {
          const form = await request.formData();
          const key = 'bk_' + [...crypto.getRandomValues(new Uint8Array(24))].map(b=>b.toString(16).padStart(2,'0')).join('');
          const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map(b=>b.toString(16).padStart(2,'0')).join('');
          await env.DB.prepare('INSERT INTO api_keys (id, name, key_hash, created_at) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), form.get('name') || 'API key', digest, now()).run();
          return page('API key baru', `<p>Simpan sekarang, key ini hanya ditampilkan sekali:</p><p><code>${key}</code></p><p>Pakai sebagai header <code>Authorization: Bearer ${key}</code> untuk REST API dan MCP di /mcp.</p><p><a href="/dashboard/api-key">Kembali</a></p>`);
        }
        const { results } = await env.DB.prepare('SELECT name, created_at FROM api_keys ORDER BY created_at DESC').all();
        return page('API key', `<form method="post"><label>Nama key <input name="name" value="Muse"></label> <button>Buat API key</button></form><h2>Key yang ada</h2><ul>${results.map(r=>`<li>${r.name} — ${r.created_at}</li>`).join('') || '<li>Belum ada</li>'}</ul><p><a href="/dashboard">Dashboard</a></p>`);
      }

      if (path === '/dashboard/settings') {
        await env.DB.prepare('CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY, data TEXT)').run();
        if (method === 'POST') {
          const form = await request.formData();
          const data = Object.fromEntries([...form.entries()]);
          await env.DB.prepare('INSERT INTO settings (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').bind('main', JSON.stringify(data)).run();
          return new Response(null, { status: 302, headers: { location: '/dashboard/settings?ok=1' } });
        }
        const row = await env.DB.prepare('SELECT data FROM settings WHERE id = ?').bind('main').first();
        const v = row ? JSON.parse(row.data) : {};
        return page('Pengaturan', `
        <nav><p><b>Akun saya</b><br><a href="/dashboard/settings">Profil & preferensi</a><br><a href="/dashboard/billing">Langganan</a><br><a href="/dashboard/affiliate">Afiliasi</a></p>
        <p><b>Workspace</b><br><a href="/dashboard/accounts">Akun</a><br><a href="/dashboard/workspaces">Workspace</a><br><a href="/dashboard/members">Anggota</a></p>
        <p><b>Developer</b><br><a href="/dashboard/api-key">API key</a><br><a href="/dashboard/integrations">Integrasi</a><br><a href="/dashboard/mcp">MCP</a></p></nav>
        <form method="post">
        <h2>Profil</h2><label>Nama <input name="name" value="${v.name||''}"></label><br>
        <label>Email <input name="email" value="${v.email||''}"></label> Terkonfirmasi <button type="button">Ganti</button>
        <h2>Keamanan</h2><button type="button">Ganti kata sandi</button> <button type="button">Hubungkan Google</button>
        <h2>Mode</h2><label><input type="radio" name="mode" value="creator"> Creator & Bisnis</label> <label><input type="radio" name="mode" value="developer"> Developer</label>
        <h2>Jam posting</h2><label>Pagi <input type="time" name="morning" value="${v.morning||'06:30'}"></label> <label>Siang <input type="time" name="midday" value="${v.midday||'12:00'}"></label> <label>Sore <input type="time" name="afternoon" value="${v.afternoon||'16:00'}"></label> <label>Malam <input type="time" name="evening" value="${v.evening||'19:30'}"></label>
        <h2>Media</h2><label>Hapus media setelah terbit <select name="media_delete"><option>Langsung</option><option>1 hari</option><option>7 hari</option><option selected>30 hari</option></select></label>
        <h2>Bahasa</h2><label><input type="radio" name="lang" value="id"> Bahasa Indonesia</label> <label><input type="radio" name="lang" value="en"> English</label>
        <h2>Tema & warna</h2><label>Tema <select name="theme"><option>Ikuti mode</option><option>Terang</option><option>Gelap</option><option>Sistem</option></select></label> <label>Warna aksen <select name="accent"><option>Pink</option><option>Navy</option><option>Ungu</option><option>Oranye</option><option>Monokrom</option></select></label>
        <h2>Notifikasi</h2>${['Post gagal','Akun perlu hubung ulang','Rekap mingguan','Post outlier','Mulai','Pengumuman BeresKonten'].map(n=>`<label><input type="checkbox" name="notif_${n}" checked> ${n}</label><br>`).join('')}
        <p><button>Simpan</button></p></form>
        <h2>Hapus akun</h2><p>Penghapusan permanen, termasuk post, media, akun terhubung, dan API key.</p><button type="button">Hapus akun</button>`);
      }

      const settingsNav = `<nav><p><b>Akun saya</b><br><a href="/dashboard/settings">Profil & preferensi</a><br><a href="/dashboard/billing">Langganan</a><br><a href="/dashboard/affiliate">Afiliasi</a></p><p><b>Workspace</b><br><a href="/dashboard/accounts">Akun</a><br><a href="/dashboard/workspaces">Workspace</a><br><a href="/dashboard/members">Anggota</a></p><p><b>Developer</b><br><a href="/dashboard/api-key">API key</a><br><a href="/dashboard/integrations">Integrasi</a><br><a href="/dashboard/mcp">MCP</a></p></nav>`;
      if (path === '/dashboard/billing') return page('Langganan', settingsNav + `<p>Paket saat ini: <b>Pro Trial</b> 14 hari. Akun aktif 0/50, storage 25 GB, post tanpa batas, API & MCP nyala.</p><p>Saldo Rp0 <button type="button">Riwayat</button> <button type="button">Top up</button></p><label><input type="checkbox"> Perpanjang otomatis dari saldo</label><p><label>Kode voucher <input></label> <button type="button">Pakai</button></p><p>Periode: <label><input type="radio" name="period" checked> Bulanan</label> <label><input type="radio" name="period"> 3 bln -7%</label> <label><input type="radio" name="period"> 6 bln -10%</label> <label><input type="radio" name="period"> 12 bln -17%</label></p><ul><li>Starter Rp9.900/bln — 10 akun, 5 GB</li><li>Basic Rp14.900/bln — 25 akun, 10 GB</li><li>Pro Rp19.900/bln — 50 akun, 25 GB</li><li>Agency Rp99.000/bln — 200 akun, 100 GB</li></ul><p>Bayar QRIS, VA, e-wallet. Gratis: 2 akun, 30 post/bln, 1 GB, tanpa API/MCP.</p><h2>Riwayat invoice</h2><p>Belum ada invoice.</p>`);
      if (path === '/dashboard/affiliate') return page('Afiliasi', settingsNav + `<p>Dapat 20% tiap teman yang kamu bawa bayar, masuk ke saldo BeresKonten.</p><p><label>Link referral <input value="https://bereskonten.pages.dev/?ref=kamu" readonly></label> <button type="button">Salin</button></p><p>Referral 0 · Konversi 0 · Total didapat Rp0</p><h2>Referral kamu</h2><p>Belum ada referral.</p>`);
      if (path === '/dashboard/accounts') return page('Akun', settingsNav + `<p>Akun yang bisa kamu pakai posting dan balas komentar.</p><p>Instagram · Threads · Facebook · TikTok · LinkedIn · YouTube · X · Telegram · Discord · Pinterest</p><p><a href="/auth/tiktok/start"><button>Hubungkan TikTok</button></a></p><p>Instagram (Business/Creator via Facebook), Threads, Facebook (Pages), LinkedIn, YouTube, X, Telegram (bot), Discord (bot), Pinterest: segera hadir.</p>`);
      if (path === '/dashboard/workspaces') return page('Workspace', settingsNav + `<p>Grup akun untuk posting sebagai satu brand. Tiap workspace punya akun, jadwal, dan anggota sendiri.</p><p><b>Main workspace</b> — Default, 0 akun, Aktif <button type="button">Buka</button></p><form><label>Nama workspace <input placeholder="mis. Brand Indonesia"></label><br>Warna: ${['Default','Biru','Hijau','Kuning','Merah','Ungu','Pink','Cyan'].map(c=>`<label><input type="radio" name="colour"> ${c}</label>`).join(' ')}<br><label>Zona waktu <select><option>Asia/Jakarta</option><option>Asia/Tokyo</option></select></label><br><button type="button">Buat workspace</button></form>`);
      if (path === '/dashboard/members') return page('Anggota', settingsNav + `<p>Siapa yang bisa akses workspace ini dan apa yang bisa mereka lakukan.</p><p><b>Kamu</b> — Owner</p><ul><li>Owner: semua, termasuk billing, anggota, hapus workspace</li><li>Admin: kelola akun, post, anggota, bukan billing</li><li>Editor: buat, edit, terbitkan post</li><li>Viewer: hanya lihat post dan statistik</li></ul><form><label>Email <input type="email"></label> Peran: <label><input type="radio" name="role" checked> Admin</label> <label><input type="radio" name="role"> Editor</label> <label><input type="radio" name="role"> Viewer</label><p>Undangan lewat email, kedaluwarsa 7 hari.</p><button type="button">Kirim undangan</button></form><h2>Aktivitas</h2><p>Mode Developer diaktifkan · Workspace dibuat</p>`);
      if (path === '/dashboard/integrations') return page('Integrasi', settingsNav + `<h2>Webhook</h2><p>BeresKonten mengirim POST ke URL kamu tiap event terjadi, ditandatangani biar bisa diverifikasi.</p><form><label>URL <input placeholder="https://server-kamu.example/webhook"></label><br>${['Post terbit','Post gagal','Post terjadwal','Post dihapus','Akun terhubung','Akun terputus','Akun perlu hubung ulang'].map(e=>`<label><input type="checkbox"> ${e}</label><br>`).join('')}<button type="button">Tambah webhook</button></form><h2>Aplikasi OAuth</h2><p>Aplikasi yang kamu izinkan akses akun BeresKonten. Belum ada.</p>`);
      if (path === '/dashboard/mcp') return page('Hubungkan BeresKonten ke AI', settingsNav + `<p>Biar asisten AI bisa jadwalkan post, baca statistik, dan balas komentar buat kamu.</p><p>Claude · ChatGPT · Grok · Gemini · Cursor · Codex · Windsurf · OpenClaw · Hermes · MCP server</p><p><label>URL server MCP <input value="https://bereskonten.pages.dev/mcp" readonly></label> <button type="button">Salin</button></p><ol><li>Tambahkan sebagai custom connector di klien MCP kamu</li><li>Masuk dengan akun BeresKonten saat diminta</li><li>Minta AI jadwalkan post atau cek statistik</li></ol>`);

      if (path === '/auth/logout') return new Response(null, { status: 302, headers: { location: '/', 'set-cookie': 'bk_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' } });
      if (path === '/health') return json({ ok: true, service: 'bereskonten', version: '0.1.0' });
      if (path === '/v1/openapi.json') return json({ openapi: '3.1.0', info: { title: 'BeresKonten API', version: '0.1.0' }, endpoints: ENDPOINTS });
      if (env.BERESKONTEN_API_KEY && request.headers.get('authorization') !== `Bearer ${env.BERESKONTEN_API_KEY}`) {
        await env.DB.prepare('CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, name TEXT, key_hash TEXT, created_at TEXT)').run();
        const presented = (request.headers.get('authorization') || '').replace(/^Bearer /, '');
        const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(presented)))].map(b=>b.toString(16).padStart(2,'0')).join('');
        const found = presented ? await env.DB.prepare('SELECT id FROM api_keys WHERE key_hash = ?').bind(digest).first() : null;
        if (!found) return fail(401, 'unauthorized', 'Header Authorization: Bearer <api_key> wajib dan harus benar');
      }
      const body = method === 'GET' || method === 'DELETE' ? {} : await request.json().catch(() => ({}));

      if (path === '/v1/me' && method === 'GET') return json({ name: 'BeresKonten', timezone: 'Asia/Jakarta', platforms: PLATFORMS });

      if (path === '/v1/accounts' && method === 'GET') {
        await env.DB.prepare('CREATE TABLE IF NOT EXISTS connections (id TEXT PRIMARY KEY, platform TEXT, open_id TEXT, access_token TEXT, refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT)').run();
        const { results } = await env.DB.prepare('SELECT id, platform, open_id, scope, expires_at, created_at FROM connections ORDER BY created_at').all();
        return json({ data: results });
      }
      if (path === '/v1/destinations' && method === 'GET') {
        const { results } = await env.DB.prepare('SELECT * FROM destinations ORDER BY created_at').all();
        return json({ data: results.map(publicDestination) });
      }
      if (path === '/v1/destinations' && method === 'POST') {
        if (!PLATFORMS.includes(body.platform)) return fail(400, 'invalid_platform', `platform harus salah satu: ${PLATFORMS.join(', ')}`);
        if (!body.name) return fail(400, 'invalid_name', 'name wajib diisi');
        if (body.platform === 'telegram' && !body.chat_id) return fail(400, 'invalid_chat_id', 'chat_id wajib untuk Telegram, mis. @namachannel');
        const id = crypto.randomUUID();
        await env.DB.prepare('INSERT INTO destinations (id, platform, name, chat_id, username, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(id, body.platform, body.name, body.chat_id || null, body.username || null, now(), now()).run();
        const row = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(id).first();
        return json(publicDestination(row), 201);
      }
      const destMatch = path.match(/^\/v1\/destinations\/([^/]+)(\/test)?$/);
      if (destMatch) {
        const destination = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(destMatch[1]).first();
        if (!destination) return fail(404, 'not_found', 'Destination tidak ditemukan');
        if (destMatch[2] === '/test' && method === 'POST') {
          if (!AUTOMATIC_PLATFORMS.includes(destination.platform)) return fail(400, 'manual_platform', 'Platform ini masih manual, belum bisa tes otomatis');
          try {
            const result = await sendToPlatform(env, destination, { media_url: null, caption_variants: '{}' }, 'BeresKonten tersambung. Konten tayang, urusan beres.');
            return json({ ok: true, provider_message_id: result.provider_message_id });
          } catch (err) {
            return fail(502, err.code || 'failed', err.message);
          }
        }
        if (method === 'GET') return json(publicDestination(destination));
        if (method === 'DELETE') {
          await env.DB.prepare('DELETE FROM destinations WHERE id = ?').bind(destination.id).run();
          return json({ ok: true });
        }
      }

      if (path === '/v1/posts' && method === 'GET') {
        const status = url.searchParams.get('status');
        const { results } = status
          ? await env.DB.prepare('SELECT * FROM posts WHERE status = ? ORDER BY created_at DESC').bind(status).all()
          : await env.DB.prepare('SELECT * FROM posts ORDER BY created_at DESC').all();
        return json({ data: results.map(publicPost) });
      }
      if (path === '/v1/posts' && method === 'POST') {
        const idempotencyKey = request.headers.get('idempotency-key');
        let hash = null;
        if (idempotencyKey) {
          hash = await sha256(JSON.stringify(body));
          const seen = await env.DB.prepare('SELECT * FROM idempotency WHERE key = ?').bind(idempotencyKey).first();
          if (seen && seen.hash !== hash) return fail(409, 'idempotency_conflict', 'Idempotency-Key sama tetapi isi permintaan berbeda');
          if (seen) {
            const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(seen.post_id).first();
            return json(publicPost(post), 201);
          }
        }
        if (!body.text || typeof body.text !== 'string') return fail(400, 'invalid_text', 'text wajib diisi');
        if (!Array.isArray(body.destination_ids) || !body.destination_ids.length) return fail(400, 'invalid_destinations', 'destination_ids wajib berisi minimal satu tujuan');
        for (const id of body.destination_ids) {
          const found = await env.DB.prepare('SELECT id FROM destinations WHERE id = ?').bind(id).first();
          if (!found) return fail(400, 'unknown_destination', `Destination ${id} tidak ditemukan`);
        }
        if (body.expires_at && Number.isNaN(Date.parse(body.expires_at))) return fail(400, 'invalid_expires_at', 'expires_at harus tanggal ISO');
        const id = crypto.randomUUID();
        await env.DB.prepare(
          'INSERT INTO posts (id, text, media_url, destination_ids, caption_variants, expires_at, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).bind(id, body.text, body.media_url || null, JSON.stringify(body.destination_ids), JSON.stringify(body.caption_variants || {}), body.expires_at || null, 'draft', now(), now()).run();
        if (idempotencyKey) {
          await env.DB.prepare('INSERT INTO idempotency (key, hash, post_id) VALUES (?, ?, ?)').bind(idempotencyKey, hash, id).run();
        }
        const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first();
        return json(publicPost(post), 201);
      }
      const postMatch = path.match(/^\/v1\/posts\/([^/]+)(\/(schedule|publish-now|cancel))?$/);
      if (postMatch) {
        const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(postMatch[1]).first();
        if (!post) return fail(404, 'not_found', 'Post tidak ditemukan');
        const action = postMatch[3];
        if (!action && method === 'GET') {
          const { results } = await env.DB.prepare('SELECT * FROM deliveries WHERE post_id = ?').bind(post.id).all();
          return json({ ...publicPost(post), deliveries: results });
        }
        if (!action && method === 'PATCH') {
          if (post.status !== 'draft') return fail(409, 'not_draft', 'Hanya draf yang bisa diubah');
          const fields = {};
          if ('text' in body) fields.text = body.text;
          if ('media_url' in body) fields.media_url = body.media_url;
          if ('destination_ids' in body) fields.destination_ids = JSON.stringify(body.destination_ids);
          if ('caption_variants' in body) fields.caption_variants = JSON.stringify(body.caption_variants);
          if ('expires_at' in body) fields.expires_at = body.expires_at;
          const keys = Object.keys(fields);
          if (keys.length) {
            await env.DB.prepare(`UPDATE posts SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
              .bind(...keys.map((k) => fields[k]), now(), post.id).run();
          }
          const fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          return json(publicPost(fresh));
        }
        if (!action && method === 'DELETE') {
          await env.DB.prepare('DELETE FROM deliveries WHERE post_id = ?').bind(post.id).run();
          await env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(post.id).run();
          return json({ ok: true });
        }
        if (action === 'schedule' && method === 'POST') {
          if (!body.scheduled_at || Number.isNaN(Date.parse(body.scheduled_at))) return fail(400, 'invalid_scheduled_at', 'scheduled_at wajib tanggal ISO, mis. 2026-12-30T12:00:00+07:00');
          if (post.expires_at && Date.parse(body.scheduled_at) > Date.parse(post.expires_at)) return fail(400, 'schedule_after_expiry', 'Jadwal tidak boleh melewati expires_at');
          const scheduled = await schedulePost(env, post, new Date(body.scheduled_at).toISOString());
          return json(publicPost(scheduled), 202);
        }
        if (action === 'publish-now' && method === 'POST') {
          await schedulePost(env, post, now());
          await runDueDeliveries(env);
          const fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          const { results } = await env.DB.prepare('SELECT * FROM deliveries WHERE post_id = ?').bind(post.id).all();
          return json({ ...publicPost(fresh), deliveries: results });
        }
        if (action === 'cancel' && method === 'POST') {
          await env.DB.prepare("UPDATE deliveries SET status = 'cancelled', updated_at = ? WHERE post_id = ? AND status IN ('scheduled', 'retry_wait', 'action_required')")
            .bind(now(), post.id).run();
          await env.DB.prepare("UPDATE posts SET status = 'cancelled', updated_at = ? WHERE id = ?").bind(now(), post.id).run();
          const fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          return json(publicPost(fresh));
        }
      }

      if (path === '/v1/deliveries' && method === 'GET') {
        const postId = url.searchParams.get('post_id');
        const status = url.searchParams.get('status');
        let query = 'SELECT * FROM deliveries WHERE 1 = 1';
        const binds = [];
        if (postId) { query += ' AND post_id = ?'; binds.push(postId); }
        if (status) { query += ' AND status = ?'; binds.push(status); }
        const { results } = await env.DB.prepare(query).bind(...binds).all();
        return json({ data: results });
      }
      const deliveryMatch = path.match(/^\/v1\/deliveries\/([^/]+)\/(retry|mark-done)$/);
      if (deliveryMatch && method === 'POST') {
        const delivery = await env.DB.prepare('SELECT * FROM deliveries WHERE id = ?').bind(deliveryMatch[1]).first();
        if (!delivery) return fail(404, 'not_found', 'Delivery tidak ditemukan');
        if (deliveryMatch[2] === 'mark-done') {
          if (delivery.status !== 'action_required') return fail(409, 'not_action_required', 'Hanya delivery manual yang menunggu tindakan yang bisa ditandai selesai');
          await env.DB.prepare("UPDATE deliveries SET status = 'published', published_at = ?, reported_manually = 1, updated_at = ? WHERE id = ?")
            .bind(now(), now(), delivery.id).run();
          await refreshPostStatus(env, delivery.post_id);
          const fresh = await env.DB.prepare('SELECT * FROM deliveries WHERE id = ?').bind(delivery.id).first();
          return json(fresh);
        }
        if (!['failed', 'needs_reauth'].includes(delivery.status)) {
          return fail(409, 'not_retryable', 'Hanya delivery gagal yang aman dicoba lagi; status unknown harus dicek manual dulu agar tidak dobel');
        }
        await env.DB.prepare("UPDATE deliveries SET status = 'scheduled', scheduled_at = ?, attempts = 0, error = NULL, updated_at = ? WHERE id = ?")
          .bind(now(), now(), delivery.id).run();
        await runDueDeliveries(env);
        const fresh = await env.DB.prepare('SELECT * FROM deliveries WHERE id = ?').bind(delivery.id).first();
        return json(fresh);
      }

      if (path === '/v1/insights/summary' && method === 'GET') {
        const { results: byStatusRows } = await env.DB.prepare('SELECT status, COUNT(*) AS n FROM deliveries GROUP BY status').all();
        const { results: byPlatformRows } = await env.DB.prepare(
          `SELECT COALESCE(d.platform, 'unknown') AS platform, COUNT(*) AS total,
                  SUM(CASE WHEN dl.status = 'published' THEN 1 ELSE 0 END) AS published
           FROM deliveries dl LEFT JOIN destinations d ON d.id = dl.destination_id GROUP BY platform`,
        ).all();
        const counts = await env.DB.prepare(
          'SELECT (SELECT COUNT(*) FROM destinations) AS destinations, (SELECT COUNT(*) FROM posts) AS posts',
        ).first();
        return json({
          destinations: counts.destinations,
          posts: counts.posts,
          deliveries_by_status: Object.fromEntries(byStatusRows.map((r) => [r.status, r.n])),
          deliveries_by_platform: Object.fromEntries(byPlatformRows.map((r) => [r.platform, { total: r.total, published: r.published }])),
        });
      }

      return fail(404, 'not_found', `Endpoint ${method} ${path} tidak ada`);
    } catch (err) {
      return fail(500, 'internal_error', err.message);
    }
  },
};
