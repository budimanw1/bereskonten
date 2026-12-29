import { now } from '../utils/time.js';
import { json } from '../utils/response.js';
import { page } from '../views/layouts/page.js';
import { docsPage } from '../views/pages/docs.js';

export function siteRoutes({ path }) {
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
}
