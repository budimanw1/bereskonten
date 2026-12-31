# Checklist konfigurasi Google untuk YouTube BeresKonten

Backend sudah siap di kode (OAuth terpisah dari login utama, upload resumable
terjadwal, komentar, insights, kuota). Yang tersisa murni konfigurasi di
Google Cloud Console proyek **BeresKonten** — butuh akses Google budiman.

## 1. Redirect URI (wajib, 1 menit)
Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client
"BeresKonten" (Web) → Authorized redirect URIs, tambahkan persis:

- `https://bereskonten.pages.dev/auth/youtube/callback`
- `https://bereskonten-api.devnoca.workers.dev/auth/youtube/callback` (cadangan)

Redirect URI login utama yang sudah ada jangan dihapus.

## 2. Aktifkan API (wajib)
APIs & Services → Library, aktifkan di proyek yang sama:

- **YouTube Data API v3** (upload, channel, video, komentar)
- **YouTube Analytics API** (insights channel)

## 3. Scope di OAuth consent screen
Kode meminta 4 scope ini (`YT_SCOPES` di `apps/api/src/index.js`):

- `https://www.googleapis.com/auth/youtube.upload` (sensitif)
- `https://www.googleapis.com/auth/youtube.readonly` (sensitif)
- `https://www.googleapis.com/auth/youtube.force-ssl` (terbatas/restricted — balas komentar)
- `https://www.googleapis.com/auth/yt-analytics.readonly` (sensitif)

Tambahkan keempatnya di consent screen → Data access. Scope login utama
(openid/email/profile) tetap, tidak berubah.

## 4. Test user (untuk uji sebelum verifikasi)
Consent screen saat ini "In production" untuk scope dasar. Begitu scope
sensitif/terbatas ditambahkan, pengguna umum akan kena layar peringatan
"app belum terverifikasi" sampai Google memverifikasi. Selama masa uji:

- Tambahkan email pemilik channel uji (mis. akun channel @jihanlearning)
  sebagai test user bila status consent screen dikembalikan ke Testing, atau
- Lanjutkan lewat layar peringatan (Advanced → Go to BeresKonten) untuk
  akun sendiri; itu normal sebelum verifikasi.

Catatan penting: upload dari app YouTube API yang belum diaudit Google
bisa **terkunci private** dan tidak bisa diubah jadi public dari YouTube
Studio sampai audit lolos. Uji pertama pakai video yang memang boleh
private/unlisted.

## 5. Verifikasi Google (untuk pengguna umum)
- Scope sensitif: verifikasi OAuth biasa (justifikasi per scope, video demo
  alur OAuth, domain terverifikasi di Search Console).
- `youtube.force-ssl` termasuk restricted: butuh penilaian keamanan
  (security assessment) tahunan oleh penilai pihak ketiga — ini yang paling
  berat/biaya. Alternatif: lepas scope force-ssl dan fitur balas komentar
  YouTube dimatikan; upload+readonly+analytics cukup verifikasi sensitif.
  Keputusan budiman sebelum pengajuan.
- Audit YouTube API Services (terpisah dari verifikasi OAuth): formulir
  audit + kepatuhan kebijakan developer YouTube; tanpa audit, upload
  terkunci private seperti di atas.

## 6. Setelah konfigurasi selesai — urutan uji
1. Login BeresKonten → Hubungkan YouTube → pilih akun channel → setujui.
2. Pastikan channel muncul di Akun sosial (2→3 dari 50).
3. MCP `youtube_channel`, `list_youtube_videos`, `youtube_quota` terbaca.
4. Upload uji 1 video pendek private/unlisted lewat jadwal; cek status
   dengan `youtube_video_status`.
5. Komentar + balas komentar (butuh force-ssl), insights 28 hari.

## Kuota
Bawaan proyek 10.000 unit/hari: upload 1.600 unit (≈6 upload/hari),
baca daftar 1 unit, komentar 1–50 unit. Naik kuota lewat formulir
permintaan kuota YouTube API setelah audit. Tidak ada API sisa kuota;
pantau di Console → YouTube Data API v3 → Quotas.

## Yang TIDAK perlu diubah
- Secret Worker `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` sudah terpasang
  (dipakai bersama login utama dan YouTube).
- Tidak ada secret baru yang dibutuhkan backend.
