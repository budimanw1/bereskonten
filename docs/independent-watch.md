# Pengawas eksternal BeresKonten

**Belum diaktifkan.** Jalankan `scripts/independent-watch.mjs` dari penjadwal dan penyimpanan di luar Worker, Pages serta D1 aplikasi. Kode ini tidak mendaftarkan jadwal, mengubah konfigurasi atau menyediakan tujuan notifikasi.

## Persiapan oleh operator berwenang

1. Sediakan satu host terpisah per lingkungan, Node dengan `node:sqlite` (baseline 22.19.0), waktu UTC tersinkron, volume persisten privat dan akun OS khusus. Batasi jaringan keluar pada dua tujuan resmi tim. Pantau kegagalan atau hilangnya eksekusi host ini secara terpisah.
2. Setelah persetujuan perubahan, sediakan `CRON_PROBE_SECRET` acak khusus lingkungan dengan sedikitnya 32 karakter di penyimpanan rahasia Worker dan runner. Jangan memakai kredensial admin, kunci API, rahasia webhook pelanggan atau argumen perintah. Rotasi terkoordinasi. Tanpa rahasia yang cocok, pembacaan kronologi tidak tersedia.
3. Di runner saja tetapkan `WATCH_ORIGIN` ke origin HTTPS Worker API tanpa path atau query, `WATCH_WEBHOOK_URL` ke penerima HTTPS privat yang berbeda dan `WATCH_DB` ke jalur absolut SQLite lokal dalam direktori privat. Jangan berbagi berkas antarlingkungan. Jangan merekam konfigurasi, header, URL atau respons mentah. Penerima harus menerima JSON melalui POST dan menolak pengulangan Idempotency-Key.
4. Setelah persetujuan terpisah, jadwalkan `node scripts/independent-watch.mjs` tiap menit dari root checkout SHA yang ditinjau. Gunakan satu eksekusi aktif per berkas, batas waktu runner sekurangnya 45 detik dan tanpa pengulangan paksa. Jangan memasukkannya ke bundel atau pemicu cron aplikasi.

## Kontrak dan triase

- `service` membaca `GET /health` dengan batas delapan detik dan mengharapkan respons JSON BeresKonten. Ini menunjukkan jalur HTTP dapat dijangkau, tanpa jaminan kesiapan D1 atau platform.
- `cron` membaca `GET /health/cron` dengan Authorization bertanda tangan HMAC SHA-256 atas `GET /health/cron ` diikuti epoch milidetik. Bukti baca berlaku dalam selisih 60 detik. Hanya status agregat dan penanda waktu permintaan yang dikembalikan. Tidak ada ID pengguna atau rincian tugas. Jalur ini tetap dapat dibaca ketika pemicu cron berhenti selama API dan D1 terjangkau.
- `late` berarti jadwal terlewat atau proses terlalu lama menurut kebijakan heartbeat. `degraded` berarti ada kegagalan teramati. `unavailable` mencakup jaringan, konfigurasi, format, akses ditolak, atau riwayat belum lengkap termasuk putaran pertama per jam. Periksa jam, versi, D1, izin dan panel Operasi. Jangan menganggap layanan pasti mati atau data nol. Jika kedua jalur tidak terbaca, pulihkan jalur HTTP terlebih dahulu.
- Dua sinyal mempunyai slot SQLite terpisah. Observasi bermasalah pertama membuka peringatan. Selama aktif, pengingat dibatasi sekali per jam. Perubahan jenis kegagalan tidak menutup insiden. Hanya sampel positif baru yang memicu pemulihan. Awal sehat tidak mengirim pemulihan. Penanda `watch_service` atau `watch_cron` diikuti `_alert` atau `_resolved`, dengan `service`, `state` dan `observed_at`. Tidak ada metrik uptime.
- Slot diambil sebelum POST (batas lima detik, tanpa redirect). Notifikasi yang belum terkonfirmasi dicoba lagi setelah 1, 2, 4, 8, 16, 32 lalu 60 menit per upaya berikutnya dengan `Idempotency-Key` dan waktu observasi yang sama, dan harus selesai sebelum transisi berikutnya dikirim, jadi pemulihan tidak menggantikan peringatan yang belum diterima. Pengingat kondisi yang sudah terkonfirmasi dibatasi sekali per jam. Bila konfirmasi tetap gagal, periksa penerima sebelum intervensi. Urutan antar-sinyal dan penerimaan tidak dijamin. Gunakan waktu observasi untuk menolak sampel usang.
- Kode keluar 0 untuk pengamatan normal, 1 untuk kondisi aktif atau notifikasi tertunda, 2 untuk kegagalan konfigurasi, penyimpanan, waktu sampel atau notifikasi. Arahkan kode 2 ke operator runner. Jika berkas hilang, hentikan duplikasi runner dan pulihkan state dari salinan tepercaya. Kehilangan state dapat mengulang peringatan atau menghilangkan transisi pulih.
- Rollback runner terpisah dari Worker. Pertahankan berkas SQLite, jangan turunkan pembatas akses. Sebelum menonaktifkan probe siapkan pengawasan pengganti dan catat periode tanpa telemetri.

## Paket aktivasi terpisah

Status awal **terblokir hingga prasyarat dikonfirmasi**. Templat [service](../ops/watch/bereskonten-watch.service) dan [timer](../ops/watch/bereskonten-watch.timer) tidak dipasang atau diaktifkan oleh repositori. Tidak ada langkah deploy pada Workers Builds. Pilih satu penjadwal per lingkungan.

| Penanggung jawab | Yang harus tersedia | Catatan bukti privat |
|---|---|---|
| Infrastruktur | Host resmi di luar jalur kegagalan Worker, jam UTC sinkron, Node dengan SQLite, systemd yang cocok atau penjadwal ekuivalen | Identitas lingkungan, pemilik, SHA runner dan jalur Node yang disetujui |
| Penyimpanan | Direktori privat persisten, satu penulis, izin berkas 0600, ruang dan cadangan SQLite | Pemulihan setelah restart, usia cadangan dan bukti slot tetap ada |
| Pemilik Worker | Origin API HTTPS resmi dan rahasia probe khusus lingkungan yang sudah sama di Worker dan runner | Referensi versi rahasia dan waktu rotasi, tanpa nilai. Bila belum ada, perubahan produksi membutuhkan otorisasi terpisah |
| Operasi | Penerima HTTPS resmi di host berbeda yang menerima POST JSON dan menduplikasi secara aman berdasarkan Idempotency-Key | Persetujuan penerima, bukti penerimaan, jalur eskalasi dan pengawas absensi runner |
| Pemeriksa rilis | Izin verifikasi terisolasi, versi kompatibel, penanggung jawab rollback | Bukti normal, terlambat, tidak terbaca, kegagalan penerima dan pemulihan |

### Pemasangan yang direncanakan oleh operator

1. Tinjau unit dan sesuaikan direktori dengan host resmi. Siapkan hanya `scripts/independent-watch.mjs` dan `scripts/watch-policy.mjs` dari SHA yang disetujui di bawah `/opt/bereskonten-watch/` milik root, mode direktori `0755` dan berkas `0644`, tidak dapat ditulis user dinamis. Templat mengharapkan `/usr/bin/node`.
2. Di direktori khusus root `/etc/bereskonten-watch/` (milik `root:root`, mode `0700`), siapkan `origin.conf` (milik `root:root`, mode `0600`) berisi hanya variabel `WATCH_ORIGIN`. Sediakan berkas satu baris `notification` serta `probe` melalui pengelola rahasia, masing-masing milik `root:root` mode `0600`; systemd membacanya sebagai root sebelum turun ke user dinamis, jadi jangan beri akses baca user lokal lain. Jangan masukkan nilainya ke Git, terminal bersama atau argumen proses. Unit memuat kedua berkas melalui LoadCredential. Jika direktori kredensial tersedia, runner tidak beralih ke environment saat berkas hilang.
3. Pastikan `StateDirectory` menunjuk penyimpanan lokal persisten. Templat memakai `/var/lib/bereskonten-watch/signals.sqlite`. Jangan memakai snapshot lama untuk host atau origin lain. Saat migrasi, hentikan runner lama dahulu, simpan salinan konsisten dan pertahankan kunci event tertunda.
4. Pasang unit dengan timer tetap mati sampai seluruh gerbang disetujui. Verifikasi kemudian di lingkungan terisolasi. Hanya setelah otorisasi aktivasi, operator memuat ulang definisi dan mengaktifkan satu timer. Batas proses 50 detik, tanpa mengejar jadwal terlewat. Arahkan status keluar 1 dan 2 serta hilangnya siklus ke pengawasan host yang disepakati. Jangan memulai ulang berulang kali pada kode 1.
5. Tahan aktivasi bila waktu sampel mundur, status SQLite tidak valid, respons melebihi 64 KiB atau kanal belum dapat dikonfirmasi. Periksa jam dan pemilik penerima. Respons sukses HTTP saja belum membuktikan notifikasi dibaca. Pengulangan tetap memakai identitas dan waktu event lama. Selama notifikasi belum diakui, perubahan singkat dapat terlewat. Simpan log lokal tersamarkan dan lihat [rencana kapasitas](operational-capacity.md).
6. Untuk rollback, hentikan timer dan tunggu unit selesai. Simpan SQLite dan catat event yang belum diakui. Pulihkan pasangan script yang kompatibel, jangan jalankan dua versi bersama. Jangan menghapus state atau menganggap ketiadaan sampel sebagai pemulihan.
