# Kapasitas operasi BeresKonten

**Model dari kode, belum diukur.** Tidak ada angka penggunaan akun, saldo, tarif Cloudflare, ukuran indeks, waktu respons, uptime atau biaya produksi yang dikonfirmasi. Batas berikut berasal dari repositori. Cocokkan paket aktual dan penggunaan di konsol berizin sebelum menetapkan anggaran. Tidak ada perubahan hak paket pelanggan.

## Model beban

| Sumber | Batas atau estimasi turunan | Risiko dan keputusan operator |
|---|---|---|
| Heartbeat | Pemicu per menit. Lima tugas setiap menit, dua setiap lima menit dan satu tiap jam. Bila semua berjalan sesuai jadwal, 5 × 1.440 + 2 × 288 + 24 = 7.800 putaran tugas per hari | Dua batch per putaran normal, empat mutasi logis pada pulse dan running. Sekitar 31.200 mutasi logis per hari sebelum indeks, pekerjaan utama, DDL, pengulangan dan pembersihan. Ini bukan jumlah baris tertagih |
| Publikasi | Maksimum 50 kandidat per pemanggilan, berurutan. Maksimum tiga upaya otomatis per siklus. Penanganan retry lama tanpa bukti penolakan dibatasi 50 per pemanggilan | Pada cron saja terdapat hingga 72.000 slot pemilihan per hari. Klaim kalah, waktu tunggu platform dan akun ditahan menurunkan hasil. Publish-now juga dapat memanggil proses. Bandingkan jatuh tempo dan pekerjaan lewat 30 menit |
| Webhook | 18 kandidat per putaran dalam kelompok enam, hingga 25.920 slot harian pada 1.440 putaran. Lease 60 detik, timeout pengiriman 5 detik. Hanya 429 diulang setelah 1 dan 5 menit | Trigger membatasi antrean queued per pemilik pada 1.000. Peristiwa baru bisa tidak masuk saat batas tercapai. Hitungan pemilik di batas tidak mengukur event yang hilang. Jangan menjanjikan backfill atau replay |
| Otomasi | Polling setiap lima menit serta jalur webhook masuk. Reservasi processing lewat 30 menit perlu diperiksa | Satu putaran dapat memproses banyak komentar. Pertahankan reservasi untuk mencegah DM ganda. Jangan memakai jumlah aturan sebagai jumlah DM |
| Evaluasi internal | 288 kesempatan evaluasi per hari. Enam kelompok sinyal mencakup error, cron, publikasi, webhook, DM dan rekonsiliasi | Jeda bawaan 60 menit per sinyal aktif, pengingat selama aktif terus-menerus sekitar 24 per hari per sinyal dengan konfigurasi bawaan. Transisi aktif dan pulih dapat menambah volume. Sumber hilang tidak memastikan pulih |
| Runner eksternal | Bila aktif setiap menit, dua probe per putaran atau sekitar 2.880 probe per hari, belum termasuk hingga dua POST notifikasi per putaran saat insiden. Probe cron yang terotorisasi membaca D1. SQLite lokal menyimpan dua baris sinyal | Dua sinyal terpisah dari kanal internal. Pengingat normal setiap jam, notifikasi belum terkonfirmasi memakai jeda eksponensial hingga satu jam. Operator perlu mengelompokkan per sumber dan event tanpa menghilangkan status pulih |
| Panel Operasi | Satu pembacaan sukses menambah satu catatan audit. Agregat melibatkan riwayat, pengelompokan pemilik, join bukti dan anti-join keputusan | Gunakan muat ulang seperlunya. Lima kontrol per modul tidak membatasi jumlah baris yang dipindai. Periksa perubahan biaya setelah indeks atau perubahan volume |

## Retensi dan kendali kehilangan data

| Data | Perilaku yang dapat ditelusuri | Pengaman |
|---|---|---|
| `cron_running` dan `cron_pulse` | Penanda aktif selesai dihapus, sisa lewat 24 jam dibersihkan saat tugas idempotensi per jam. Pulse menyimpan ringkasan terakhir per tugas | Rekam insiden sebelum jendela terlewati. Hilangnya penanda bukan bukti sukses |
| `hook_jobs` dan `hook_attempts` | Retensi 30 hari berdasarkan waktu peristiwa dan akhir upaya masing-masing. Pembersihan hingga 200 per tabel per putaran dispatcher | Panel menandai hasil belum pasti dalam 24 jam terakhir masa retensi. Rekam bukti privat minimum sebelum kedaluwarsa. Penghapusan tujuan atau post juga dapat menghilangkan konteks lebih awal |
| `error_logs` | Default 90 hari, konfigurasi dibatasi 7–3.650 hari. Maksimal 500 baris tertua lewat retensi per putaran menit | Jika backlog pembersihan tumbuh, waktu efektif penyimpanan bisa lebih panjang. Eskalasi ke pemilik data dan ukur backlog sebelum mengubah ukuran batch |
| `idempotency_keys` | Pembersihan berkala berdasarkan expires_at | Jangan hapus reservasi yang belum habis saat rollback atau saat hasil pengiriman belum pasti |
| `admin_audit_logs` dan `operations_reviews` | Tidak ada TTL otomatis di jalur ini. Satu rekonsiliasi berhasil menambah satu baris di tiap tabel. Karantina hanya menambah satu baris audit, tanpa baris review. Catatan review menyimpan pengenal internal dan referensi audit | Jangan hapus penanda review selama pekerjaan terkait dapat muncul lagi. Tetapkan pemilik, masa simpan, pengecualian insiden, aturan pemusnahan dan pemulihan dahulu. Perubahan destruktif memerlukan keputusan tersendiri |
| `automation_runs` | Riwayat terkait aturan dan dapat terhapus saat aturan dihapus | Jangan menghapus aturan sebagai cara mengatasi backlog. Konfirmasi hasil di tujuan dahulu |

## Lembar pengukuran privat

Ambil dua snapshot bertanggal dengan zona waktu, SHA, interval, sumber metrik, pemilik dan tingkat kelengkapan. Gunakan agregat saja. Data tidak tersedia tetap kosong. Bandingkan rentang yang setara, termasuk jam sibuk dan siklus retensi.

- **Pertumbuhan** — selisih baris akhir dan awal dibagi hari. Jika laju positif, estimasi hari menuju batas = ruang tersisa dibagi pertumbuhan byte harian termasuk indeks. Tanpa ukuran dan kuota terukur, biarkan estimasi kosong.
- **Beban D1** — catat baris baca/tulis, ukuran penyimpanan, durasi dan kesalahan kueri dari sumber berizin. Pisahkan biaya pemicu, panel, watcher, antrean dan indeks. Jangan mengalikan tarif dengan jumlah panggilan sebagai pengganti jumlah baris.
- **Antrean** — catat pekerjaan masuk, penuntasan aktual, usia tertua, jumlah tertahan dan penolakan terkonfirmasi. Waktu pengosongan hanya dapat diestimasi jika laju selesai melebihi laju masuk. Bedakan pekerjaan baru, upaya ulang dan pekerjaan yang keluar karena retensi.
- **Audit** — simpan jumlah audit 24 jam serta total keputusan pada dua waktu. Jangan menjumlahkan kedua angka sebagai aktivitas unik. Pembacaan saat ini diaudit setelah snapshot. Catat waktu dan penanggung jawab eskalasi.
- **Keputusan** — tahan ekspansi jika pemilik mencapai batas, umur antrean meningkat tanpa penjelasan, bukti berisiko terhapus, kuota tidak diketahui saat proyeksi dibutuhkan, atau penerima notifikasi gagal. Jangan menaikkan konkurensi tanpa bukti beban.

Rujukan kode — [jadwal](../apps/api/src/heartbeat.js), [dispatcher](../apps/api/src/hook-dispatch.js), [kebijakan](../apps/api/src/hook-policy.js), [trigger](../apps/api/src/hook-subscriptions.js), [operasi](../apps/api/src/operations.js), [retensi error](../apps/api/src/observability.js) dan [pengawas](independent-watch.md).
