# Verifikasi rilis BeresKonten

**Status awal — belum dijalankan.** Ini panduan untuk jendela verifikasi yang diizinkan kemudian. Tidak memberi izin mengubah produksi, mengirim pesan, menerbitkan post atau mengajukan review.

Catat per langkah di ruang privat: SHA, lingkungan, waktu dan zona, pemeriksa, prasyarat, harapan, hasil aktual, bukti tersamarkan, risiko, keputusan dan pemilik tindak lanjut. Pilih status **belum dijalankan**, **terblokir**, **gagal** atau **lulus**. Hanya gunakan lulus jika ada hasil aktual.

## 1. Batas lingkungan

- [ ] Tentukan SHA kandidat dan rilis terakhir yang diketahui baik untuk Worker dan Pages. Inventaris perubahan schema, dependensi, cron, hak akses dan kontrak API. Jika ada drift tak terjelaskan, tahan rilis.
- [ ] Gunakan lingkungan terisolasi, D1 terpisah, pemilik demo, pengguna biasa, akun dinonaktifkan, super admin uji dan penerima webhook terkontrol. Pastikan tidak ada penerima produksi, konten pelanggan atau biaya nyata.
- [ ] Periksa [panduan build](workers-builds.md). Catat versi Node/npm/Wrangler dan direktori aktif. Gunakan Node dengan dukungan SQLite bawaan sesuai kebutuhan suite. Pisahkan build dari langkah deployment otomatis.

## 2. Pemeriksaan teknik setelah mendapat izin

- [ ] Dari root, catat hasil terpisah untuk `npm run check:monorepo`, `npm run lint:ui`, `npm test` dan `npm run build:worker`. Periksa keluaran tanpa menyimpan rahasia. Pemeriksaan sintaks tidak membuktikan keamanan tipe atau perilaku browser.
- [ ] Tinjau kasus `test/observability.test.js` dan `test/release-events.test.js`. Ulangi skenario konkurensi di D1 terisolasi karena SQLite lokal tidak membuktikan perilaku Worker.
- [ ] Bandingkan `/health` dengan `/health/ready`. Catat koneksi D1 dan konfigurasi yang relevan. Flag konfigurasi tidak membuktikan email terkirim, izin platform, penyimpanan berfungsi, atau pekerjaan cron berjalan.
- [ ] Periksa Pages dan Worker terpisah. Pages mengganti HTML admin yang sudah diotorisasi. Panel di `/admin#operations` memerlukan kedua bagian dari versi kompatibel. Jangan menyimpulkan panel tersedia hanya dari HTML Worker langsung.

## 3. Keamanan, indikator dan pemulihan

- [ ] Pastikan hanya sesi super admin dapat membaca `GET /v1/admin/summary?view=operations`. Coba akses tanpa sesi, pengguna biasa dan kunci API tanpa cookie di lingkungan uji. Harapkan penolakan tanpa agregat. Pastikan ringkasan biasa tetap kompatibel, akses diaudit dan tanggapan privat tidak disimpan cache.
- [ ] Bandingkan agregat dengan data uji bertanggal. Bedakan modul belum diinisialisasi, sumber gagal, nol baris dan data sebagian. Pastikan tidak ada email, ID akun, alamat tujuan, token, isi post/DM, pesan penyedia atau bind SQL di respons, log atau peringatan.
- [ ] Publikasi memakai status yang tersimpan, termasuk akun yang dapat ditahan. Webhook memakai waktu peristiwa 30 hari. Jatuh tempo adalah bagian dari antrean, batas proses terlewati adalah bagian dari pekerjaan sedang diproses. Jangan menjumlahkan kelompok yang tumpang tindih. Periksa batas tepat waktu, lease, penundaan dan status tidak pasti.
- [ ] Otomasi menampilkan run diproses yang masih tersimpan dan hasil berdasarkan waktu mulai 24 jam. Periksa izin serta riwayat Kotak masuk. Ketiadaan run tidak membuktikan polling berhasil.
- [ ] Korelasikan pemicu dengan Workers Logs dan catatan tugas 24 jam. Catatan gangguan cron dapat digabung per tugas dalam jendela lima menit. Jangan menghitung putaran, komentar atau endpoint dari jumlah catatan. Periksa pemrosesan publikasi, webhook, polling, kedaluwarsa invoice, pemeliharaan token, idempotensi, retensi log dan notifikasi. Jangan mengambil isi rahasia. Kegagalan yang ditangani internal dapat tidak terlihat.
- [ ] Ulangi evaluasi tepat di bawah dan pada ambang yang dikonfigurasi. Dua evaluasi bersamaan hanya boleh mengambil satu slot selama jeda. Periksa kondisi tanpa tujuan, penerima menolak, timeout, redirect dan pencatatan D1 nonaktif. Payload eksternal mempertahankan field `top_code` dan `top_route` sebagai null. Periksa kompatibilitas penerima. Waktu slot tidak membuktikan pengiriman.
- [ ] Gunakan [skenario pemulihan webhook](events-referrals-merchant-qr.md). Cocokkan ID dan efek di penerima, termasuk ketika hasil ambigu, tujuan dicabut dan dua operator mencoba bersamaan. Jangan reset klaim atau melakukan replay massal.
- [ ] Untuk publikasi tak pasti, periksa platform terlebih dahulu. Untuk masalah akses, arahkan pemilik ke Akun sosial. Bila D1 gagal, gunakan log independen dan hentikan tindakan tulis manual sampai sumber data tepercaya pulih.

## 4. Alur pengguna dan aksesibilitas

- [ ] Periksa masuk, keluar, sesi habis, callback ditolak, isolasi workspace, Buat post, Antrean, Kotak masuk, Integrasi dan admin. Bandingkan tampilan paket dan nominal dengan baseline tanpa transaksi. Catat skenario provider yang terblokir di [paket bukti](review-evidence.md).
- [ ] Keyboard saja: lewati navigasi, buka/tutup menu dengan Enter dan Esc, pindah panel, muat ulang dan ulangi pemuatan gagal. Fokus terlihat, urut, kembali ke kontrol yang relevan dan tidak tertutup header. Uji pergantian panel saat permintaan sebelumnya belum selesai.
- [ ] Dengan pembaca layar periksa judul, landmark, label, urutan metrik, pengumuman memuat, gagal, data sebagian dan pembaruan. Pastikan status tidak bergantung pada warna. Periksa bahasa Indonesia dan waktu WIB.
- [ ] Uji tema terang dan gelap, lebar 320, 390, 768, 1366 dan 1920 piksel, orientasi lanskap pendek, teks 200%, reflow 400%, teks panjang dan preferensi gerak terbatas. Periksa tidak ada aksi terpotong atau scroll halaman mendatar. Tabel lebar hanya boleh bergeser di wilayah berlabel yang bisa difokuskan.
- [ ] Ukur target sentuh minimal 44 × 44 piksel pada kontrol terkait, kontras teks biasa 4,5:1, teks besar 3:1 dan komponen/fokus 3:1 terhadap warna bersebelahan. Simpan temuan beserta perangkat dan teknologi bantu. Daftar ini tidak menyatakan kepatuhan WCAG.

## 5. Keputusan dan penanganan insiden

- [ ] Tahan rilis bila ada kebocoran, akses lintas pemilik, pengiriman ganda, perubahan nominal, kegagalan jalur kritis, hambatan keyboard atau bukti wajib belum lengkap. Catat pengecualian dan keputusan pemilik secara eksplisit.
- [ ] Jika terjadi insiden, catat waktu, modul, cakupan dan versi. Bedakan gangguan sumber data dari kegagalan proses. Eskalasi kepada pemilik layanan. Jangan kirim ulang secara spekulatif.
- [ ] Siapkan rencana pengembalian Pages dan Worker ke pasangan versi yang kompatibel melalui prosedur berizin. Jangan menghapus D1, mengatur ulang idempotensi atau menarik kesimpulan bahwa rollback membatalkan kiriman yang sudah keluar. Rekonsiliasi efek di penerima dan ulangi pemeriksaan kritis sebelum menutup insiden.


## 6. Gerbang tambahan setelah PR #44

Semua langkah di bawah masih **belum dijalankan**. Rekam keadaan sebelum dan sesudah setiap skenario. Jangan mengaktifkan lalu lintas nyata untuk verifikasi.

### Waktu dan kesehatan

- [ ] Cocokkan pemicu setiap menit di `worker/wrangler.toml` dengan `heartbeat.js` dan pemetaan fungsi di `index.js`. Pada menit UTC biasa harapkan publikasi, webhook, invoice, token dan log. Tambahkan polling dan notifikasi setiap kelipatan lima menit serta retensi idempotensi pada menit nol. Bedakan waktu pemicu dari waktu mulai Worker.
- [ ] Pada D1 terisolasi bedakan tabel tidak terbaca, tugas belum tercatat, durasi nol dan tugas selesai. Bandingkan awal, sukses, gagal/parsial, durasi dan proses terbuka tertua saat dua putaran selesai terbalik. Durasi mengacu pada putaran terbaru yang tercatat, keberhasilan hanya mencakup kesalahan yang dilaporkan fungsi.
- [ ] Periksa sesaat sebelum dan tepat pada awal slot mulai terakhir ditambah dua interval dan satu menit toleransi. Proses terbuka dianggap terlalu lama setelah dua interval dengan minimum konservatif 15 menit. Penanda terbuka lewat 24 jam dibersihkan saat retensi per jam. Periksa log independen sebelum menyimpulkan pulih. Cron yang berhenti total tidak dapat mengirim peringatan sendiri.
- [ ] Bedakan keterlambatan antrean (30 menit setelah jatuh tempo atau anggaran upaya habis, termasuk akun yang ditahan) dari klaim lewat waktu (publikasi 30 menit, webhook 60 detik). Otomasi tanpa lease memakai batas konservatif 30 menit sejak reservasi. Angka terlambat di panel perlu diagnosis, jangan otomatis membuka klaim. Bandingkan biaya baca/tulis D1 dan batas eksekusi dengan kapasitas lingkungan.
- [ ] Untuk setiap sinyal error, cron, klaim publikasi, webhook dan otomasi, simulasikan di lingkungan terisolasi kondisi tenang, aktif, evaluasi serentak, sampel lama, jeda, pengingat dan pulih. Periksa satu transisi `_resolved` hanya setelah aktif. Sumber tak terbaca tidak boleh menghasilkan pemulihan semu. Slot dicatat sebelum pengiriman. Penerima yang gagal bisa kehilangan transisi. Pulih berarti kondisi pemicu sudah hilang, bukan bukti kiriman berhasil.

### Akses dan konkurensi

- [ ] Periksa `POST /v1/admin/operations/quarantine` melalui Pages dan Worker. Tolak sesi hilang, kedaluwarsa, pengguna nonadmin, kunci API, origin kosong/asing, CSRF gagal, tipe selain JSON, header `X-BK-Action` hilang dan konfirmasi tidak cocok. Periksa pembatas lima permintaan per menit serta kegagalan penyimpanan pembatas. Jangan catat cookie atau nilai header pribadi.
- [ ] Bandingkan lima kandidat tertua per antrean dengan D1. Batalkan dialog menggunakan keyboard. Pastikan fokus kembali. Kirim konfirmasi dari dua sesi admin lalu periksa hanya satu perubahan dan satu audit. Ulangi dengan upaya berubah, lease diperpanjang, pekerjaan selesai dan audit gagal. Harapkan konflik atau penolakan tanpa transisi tambahan. Jika koneksi terputus, muat ulang dan periksa audit dahulu.
- [ ] Karantina menahan satu item sebagai `unknown`. Karantina tidak mengulang pengiriman asal. Transisi post yang nyata dapat memicu notifikasi webhook pelanggan. Pekerjaan yang sudah keluar dapat selesai terlambat. Periksa riwayat tujuan dengan pemilik berwenang sebelum tindakan lanjutan. Periksa status per kiriman dan post induk. Kasus lama perlu ditinjau agar ringkasan terselaraskan. Jangan membuka kembali reservasi DM atau memulihkan data dengan menghapus bukti.
- [ ] Periksa hasil ambigu setelah koneksi putus, 5xx, timeout, dan penerima sukses tetapi pencatatan gagal. Tidak boleh ada pengiriman ulang otomatis. Bedakan penolakan 429 yang dibatasi anggaran dengan penolakan definitif yang memenuhi syarat pemulihan manual webhook. Pastikan tanda tangan, ID idempotensi, revisi tujuan dan isolasi pemilik bertahan.
- [ ] Untuk setiap integrasi di [matriks bukti](review-evidence.md), bandingkan permintaan, grant yang benar-benar diberikan, grant tidak tersedia, token dicabut dan kedaluwarsa, refresh gagal serta penyambungan ulang. Pastikan pengguna workspace lain tidak melihat keadaan akun, token dan identitas tujuan. Periksa label status, fokus sesudah gagal/sukses, pengumuman pembaca layar dan target 44 × 44 pada panel serta Akun sosial.

### Keputusan dan rollback

- [ ] **Tahan** bila audit atau kontrol akses gagal, ada pengulangan efek, kredensial terekspos, kehilangan reservasi, status sehat semu, bukti wajib kosong atau tindakan utama sulit dijangkau. **Lanjut** hanya setelah pemeriksa mencatat bukti seluruh gerbang wajib untuk SHA yang sama dan pemilik menyetujui risiko tersisa.
- [ ] Sebelum rollback, minta operator berwenang menghentikan pemrosesan yang berisiko dan amankan salinan D1. Inventaris klaim kedaluwarsa dan antrean lama tanpa bukti penolakan. Jangan mengaktifkan versi lama yang mengambil kembali klaim atau mengulang DM gagal sebelum rekonsiliasi. Pilih perbaikan maju jika isolasi tidak mungkin.
- [ ] Pertahankan `cron_pulse`, `cron_running`, `operations_incidents`, audit, reservasi, histori webhook, kunci idempotensi dan material enkripsi. Periksa kompatibilitas token terenkripsi, grant dan status `unknown`. Aktifkan kembali hanya setelah pemeriksaan akses, hasil di penerima dan satu siklus lengkap setiap tugas oleh operator berwenang. Catat waktu dan pemilik penutupan.


## 7. Pengawas eksternal dan rekonsiliasi

**Belum dijalankan.** Gunakan lingkungan dan tujuan terisolasi setelah ada otorisasi. Cantumkan SHA Worker, Pages dan runner secara terpisah. Ikuti [kontrak build](workers-builds.md#kontrak-kandidat-rilis) dan [panduan pengawas](independent-watch.md).

### Pengamatan independen

- [ ] Bandingkan layanan terjangkau dengan cron berhenti, layanan tidak terjangkau, D1 gagal, waktu runner meleset, bukti baca salah, jadwal pertama belum lengkap dan pemulihan. Jangan menandai data hilang sebagai sehat. Pastikan respons probe tidak memuat daftar tugas, identitas atau URL dan tidak tersimpan cache.
- [ ] Ulangi observasi berurutan, bersamaan, sesudah restart dan setelah waktu jeda. Cocokkan slot per sinyal, sampel usang, notifikasi pulih, penerima gagal dan penyimpanan tidak tersedia. Pastikan operator mengetahui jika host pengawas berhenti. Jika pengawas belum disediakan, tandai cakupan pemantauan independen terblokir.

### Rekonsiliasi tanpa pengiriman

1. Ambil snapshot privat status induk, kiriman terkait, jumlah upaya dan bukti penerima. Di `/admin#operations` periksa maksimal lima kasus per sumber, dahulukan bukti yang tersedia. Cocokkan waktu dan sumber bersama operator berwenang. Jangan memasukkan data pribadi, tangkapan isi DM atau URL ke audit.
2. Karantina publikasi harus mengubah induk menjadi `action_required` selama masih ada kiriman tak pasti. Untuk kasus lama gunakan rekonsiliasi. Periksa post beberapa tujuan, induk dibatalkan, saudara telah tayang, proses terlambat dan kegagalan audit. Keputusan tidak boleh menjadwalkan ulang atau mengirim ulang isi asal. Periksa trigger `hook_post_transition` dengan penerima terisolasi. Hanya perubahan status nyata yang boleh menghasilkan event langganan baru. Pengulangan keputusan yang sama tidak boleh menghasilkan event kedua.
3. Terapkan bukti hanya jika data tersimpan mendukungnya. Webhook harus cocok pada pemilik, endpoint, event, pekerjaan, nomor upaya dan hasil 2xx. Publikasi langsung Facebook, Instagram, Threads atau Telegram memerlukan ID hasil dan waktu publikasi yang sesuai dengan pembaruan. ID permintaan asinkron saja tidak cukup. DM tanpa hasil akhir tetap ditahan. Konfirmasi `sent` terlambat berasal dari proses asli.
4. Jika tidak ada bukti, pilih **Tutup dan tetap tahan** hanya setelah pemeriksaan. Kasus dihapus dari daftar tinjauan aktif, status `unknown` dan hitungan ketidakpastian dipertahankan. Bukti baru yang memenuhi syarat dapat memunculkannya kembali. Jika pemeriksa masih ragu, biarkan kasus terbuka. Periksa retensi riwayat webhook sebelum bukti hilang.
5. Ulangi seluruh matriks akses karantina untuk `POST /v1/admin/operations/reconcile` dengan sesi super admin, origin, CSRF, header aksi `reconcile`, konfirmasi dan batas bersama lima aksi per menit per aktor. Pastikan perubahan bukti, keputusan palsu, duplikasi klik dan dua operator tidak menghasilkan dua audit. Gangguan penyimpanan harus membatalkan transaksi. Bandingkan status target dan catatan audit privat.
6. Uji keyboard pada tombol, pembatalan konfirmasi, hasil sukses dan gagal. Pastikan fokus terlihat dan kembali ke konteks yang relevan. Pembaca layar perlu mengumumkan progres dan hasil. Ulangi matriks ukuran dan kontras bagian 4, termasuk referensi panjang dan target minimal 44 × 44 piksel.

### Hentikan atau lanjutkan

- [ ] Hentikan bila bukti lintas pemilik diterima, ketidakpastian hilang tanpa bukti, alert pulih tanpa sampel positif, aksi mengirim ulang, kontrol tidak terjangkau, atau rollback tidak dapat menjaga reservasi. Catat keputusan pemilik sebelum melanjutkan.
- [ ] Saat insiden, hentikan tindakan manual yang terdampak, simpan audit, `operations_reviews`, sumber bukti dan SQLite runner secara privat. Rekonsiliasi catatan tujuan dengan pemilik. Jangan memulihkan snapshot antrean lama secara membabi buta. Kembalikan pasangan Worker/Pages kompatibel dan runner secara terpisah sesuai prosedur berizin, atau perbaiki maju bila ada risiko replay.
- [ ] Setelah pemulihan, konfirmasi akses, konsistensi induk dan anak, siklus penuh cron serta penerimaan notifikasi secara independen sebelum menutup insiden. Simpan bukti gerbang rilis di luar repositori.
