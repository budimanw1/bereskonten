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
- [ ] Korelasikan pemicu dengan Workers Logs dan catatan tugas 24 jam. Satu catatan parsial mewakili satu putaran bermasalah, bukan jumlah komentar atau endpoint. Periksa pemrosesan publikasi, webhook, polling, kedaluwarsa invoice, pemeliharaan token, idempotensi, retensi log dan notifikasi. Jangan mengambil isi rahasia. Kegagalan yang ditangani internal dapat tidak terlihat.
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
