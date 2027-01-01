# Pengawas eksternal BeresKonten

**Belum diaktifkan.** Jalankan `scripts/independent-watch.mjs` dari penjadwal dan penyimpanan di luar Worker, Pages serta D1 aplikasi. Kode ini tidak mendaftarkan jadwal, mengubah konfigurasi atau menyediakan tujuan notifikasi.

## Persiapan oleh operator berwenang

1. Sediakan satu host terpisah per lingkungan, Node dengan `node:sqlite` (baseline 22.19.0), waktu UTC tersinkron, volume persisten privat dan akun OS khusus. Batasi jaringan keluar pada dua tujuan resmi tim. Pantau kegagalan atau hilangnya eksekusi host ini secara terpisah.
2. Setelah persetujuan perubahan, sediakan `CRON_PROBE_SECRET` acak khusus lingkungan dengan sedikitnya 32 karakter di penyimpanan rahasia Worker dan runner. Jangan memakai kredensial admin, kunci API, rahasia webhook pelanggan atau argumen perintah. Rotasi terkoordinasi. Tanpa rahasia yang cocok, pembacaan kronologi tidak tersedia.
3. Di runner saja tetapkan `WATCH_ORIGIN` ke origin HTTPS Worker API tanpa path atau query, `WATCH_WEBHOOK_URL` ke penerima HTTPS privat yang berbeda dan `WATCH_DB` ke jalur absolut SQLite lokal dalam direktori privat. Jangan berbagi berkas antarlingkungan. Jangan merekam konfigurasi, header, URL atau respons mentah. Penerima harus menerima JSON melalui POST dan menolak pengulangan Idempotency-Key.
4. Setelah persetujuan terpisah, jadwalkan `node scripts/independent-watch.mjs` tiap menit dari root checkout SHA yang ditinjau. Gunakan satu eksekusi aktif per berkas, batas waktu runner di atas 30 detik dan tanpa pengulangan paksa. Jangan memasukkannya ke bundel atau pemicu cron aplikasi.

## Kontrak dan triase

- `service` membaca `GET /health` dengan batas delapan detik dan mengharapkan respons JSON BeresKonten. Ini menunjukkan jalur HTTP dapat dijangkau, tanpa jaminan kesiapan D1 atau platform.
- `cron` membaca `GET /health/cron` dengan Authorization bertanda tangan HMAC SHA-256 atas `GET /health/cron ` diikuti epoch milidetik. Bukti baca berlaku dalam selisih 60 detik. Hanya status agregat dan penanda waktu permintaan yang dikembalikan. Tidak ada ID pengguna atau rincian tugas. Jalur ini tetap dapat dibaca ketika pemicu cron berhenti selama API dan D1 terjangkau.
- `late` berarti jadwal terlewat atau proses terlalu lama menurut kebijakan heartbeat. `degraded` berarti ada kegagalan teramati. `unavailable` mencakup jaringan, konfigurasi, format, akses ditolak, atau riwayat belum lengkap termasuk putaran pertama per jam. Periksa jam, versi, D1, izin dan panel Operasi. Jangan menganggap layanan pasti mati atau data nol. Jika kedua jalur tidak terbaca, pulihkan jalur HTTP terlebih dahulu.
- Dua sinyal mempunyai slot SQLite terpisah. Observasi bermasalah pertama membuka peringatan. Selama aktif, pengingat dibatasi sekali per jam. Perubahan jenis kegagalan tidak menutup insiden. Hanya sampel positif baru yang memicu pemulihan. Awal sehat tidak mengirim pemulihan. Penanda `watch_service` atau `watch_cron` diikuti `_alert` atau `_resolved`, dengan `service`, `state` dan `observed_at`. Tidak ada metrik uptime.
- Slot diambil sebelum POST (batas lima detik, tanpa redirect). Bila konfirmasi gagal, periksa penerima sebelum intervensi. Slot berikutnya dapat mengirim pengingat baru setelah satu jam jika kondisi bertahan, termasuk pemulihan tertunda. Urutan dan penerimaan tidak dijamin. Gunakan waktu observasi untuk menolak sampel usang.
- Kode keluar 0 untuk pengamatan normal, 1 untuk kondisi aktif atau notifikasi tertunda, 2 untuk kegagalan konfigurasi, penyimpanan atau notifikasi. Arahkan kode 2 ke operator runner. Jika berkas hilang, hentikan duplikasi runner dan pulihkan state dari salinan tepercaya. Kehilangan state dapat mengulang peringatan atau menghilangkan transisi pulih.
- Rollback runner terpisah dari Worker. Pertahankan berkas SQLite, jangan turunkan pembatas akses. Sebelum menonaktifkan probe siapkan pengawasan pengganti dan catat periode tanpa telemetri.
