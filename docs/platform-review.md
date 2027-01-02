# Persiapan demo peninjauan platform

Panduan internal. Semua kotak sengaja kosong. Tidak ada persetujuan atau bukti yang diasumsikan. Buat salinan privat per platform. Jangan mengirim formulir atau memasukkan kredensial ke Git.

Gunakan [paket bukti per platform](review-evidence.md) untuk menentukan akun, izin dan urutan demonstrasi, lalu salin [lembar bukti](evidence-template.md) ke lokasi privat. Status awal seluruh bukti adalah **belum tersedia**.

## Meta dan Threads

Ikuti [pemetaan callback dan uji penghapusan](review-evidence.md#privasi-meta).
Tunjukkan /privacy dan /terms tanpa sesi. Pisahkan bukti pelepasan token lokal,
pencabutan di platform dan callback penghapusan. Jangan merekam payload bertanda
tangan, kode status, ID pengguna, DM asli, token, cookie atau URL bertanda tangan.

## Gerbang sebelum demo

- [ ] Catat platform, versi aplikasi atau commit, lingkungan terisolasi, tanggal, zona waktu dan penanggung jawab.
- [ ] Siapkan akun BeresKonten terverifikasi dengan akses ke workspace demo dan akun platform milik tim yang diizinkan untuk lingkungan itu. Batasi hak sesuai alur. Jangan meminjam akun pelanggan.
- [ ] Cocokkan origin dan callback yang benar dengan aplikasi platform. Gunakan persetujuan OAuth asli. Jika izin ditolak, tampilkan pemulihan dan hentikan langkah yang bergantung padanya.
- [ ] Petakan setiap izin yang diminta ke langkah, tampilan persetujuan aktual dan bukti. Catat terpisah izin yang benar-benar diberikan. Periksa kebijakan platform terkini sebelum pengajuan terpisah.
- [ ] Siapkan media HTTPS publik berizin, caption tanpa data pribadi dan jadwal yang aman. Pastikan konteks draf, privasi dan risiko publikasi diketahui. Tentukan cara membersihkan data demo.
- [ ] Periksa tautan kebijakan privasi, ketentuan layanan, dukungan, pencabutan akses dan penghapusan akun yang benar-benar tersedia. Jangan menjanjikan alur yang tidak dapat diperlihatkan.

## Alur akun dan konten

1. Masuk, buka `/dashboard/accounts`, pilih platform. Rekam tujuan akses dan pilihan pengguna tanpa merekam URL callback. Kembali dan periksa akun yang tersambung. Jangan lanjut jika identitas meragukan.
2. Untuk TikTok, kode `/auth/tiktok/start` meminta `user.info.basic`, `user.info.profile` dan `user.info.stats` untuk profil, `video.list` untuk daftar video, `video.upload` untuk draf dan `video.publish` untuk publikasi. Callback `/auth/tiktok/callback`. Ini daftar permintaan kode, bukan bukti izin aktif. Untuk platform lain, lampirkan daftar dari handler dan layar persetujuan masing-masing.
3. `/demo` khusus koneksi TikTok. Tunjukkan profil jika tersedia. Tunjukkan carousel foto dan, bila scope video.publish/video.upload aktif, satu video sandbox; jangan klaim publik sebelum audit. Pilih draf dan perlihatkan konfirmasi sebelum mengirim. Terbit langsung adalah tindakan nyata. Periksa nilai efektif `TIKTOK_PRIVACY_LEVEL` dengan pengelola. Default kode `SELF_ONLY` dapat ditimpa konfigurasi. Jangan mengeksekusi tanpa izin eksplisit. Cocokkan status dengan aplikasi platform. Hasil belum pasti tidak boleh langsung diulang.
4. Untuk alur scheduler, gunakan `/dashboard/compose` dan `/dashboard/queue`. Periksa akun, zona waktu dan jadwal. Hindari terbit publik tanpa izin. Demo TikTok langsung tidak membuktikan adanya transisi status post scheduler.
5. Tunjukkan pembatalan OAuth atau penolakan izin, jalur mencoba lagi dan cara memutus akun demo. Bedakan putus koneksi lokal dari pencabutan akses di platform.

## Webhook keluar dan pemulihan

- [ ] Gunakan penerima pengujian khusus yang telah disetujui operator, kunci terenkripsi dan deduplikasi atomik, di lingkungan terisolasi. Ikuti [kontrak dan batas pemulihan](events-referrals-merchant-qr.md). Webhook keluar BeresKonten terpisah dari callback dan webhook masuk penyedia. Satu origin pada `WEBHOOK_ALLOWED_ORIGINS` mengizinkan seluruh path di origin itu: bila terpaksa memakai produksi, catat pemilik dan masa berlaku allowlist, lalu setelah demo cabut allowlist dan tujuan demo serta verifikasi pencabutannya.
- [ ] Di Integrasi, pilih hanya `post.scheduled` untuk tujuan demo. Tunjukkan host tersamar. Hentikan bila konfigurasi belum siap. Jangan merekam URL, query, kunci atau tanda tangan.
- [ ] Jadwalkan post demo sah jauh sebelum waktu tayang, muat ulang antrean dan cocokkan ID, waktu, verifikasi HMAC dan respons 2xx di penerima. Batalkan jadwal sebelum tayang bila tidak ada izin terbit.
- [ ] Untuk skenario gagal, gunakan penerima terkontrol yang menolak satu pengiriman baru dengan 403 sebelum efek samping. Jangan mengubah akses produksi. Perlihatkan penolakan asli dan cocokkan ID.
- [ ] Pulihkan penerima tanpa mengganti konfigurasi tujuan, dalam waktu kurang dari 24 jam sejak peristiwa. Pastikan ID belum diproses. Konfirmasi satu pemulihan dan tunggu cron. Tunjukkan ID sama, nomor upaya bertambah, hasil sebenarnya dan satu efek samping. Bila tidak tersedia, catat kendala. Jangan merekayasa riwayat.
- [ ] Perlihatkan bahwa hasil sukses tidak dapat dipulihkan. Jika hasil ambigu atau kuota klaim habis, gunakan rekonsiliasi penerima. Bersihkan jadwal, tujuan dan akses khusus demo.

## Bukti privat per langkah

- [ ] Simpan tujuan, izin, tindakan, hasil aktual, waktu dan referensi bukti yang sudah disamarkan. Tandai belum diperlihatkan jika ada hambatan.
- [ ] Siapkan rekaman berteks, narasi keyboard, kontras dua tema, tampilan sempit dan pembesaran teks bila diminta. Periksa urutan fokus dan pengumuman status sebelum menyatakan hasil.
- [ ] Potong alamat lengkap, identitas pribadi, token, header, payload dan notifikasi lain. Bagikan akses peninjau hanya lewat kanal aman yang disetujui. Jangan unggah bukti sensitif ke repositori.

## Pemeriksaan tambahan sebelum rekaman

- [ ] Bandingkan layar persetujuan baru dengan [pemetaan izin](review-evidence.md). Hentikan bila muncul izin di luar cakupan. Periksa koneksi baru secara terpisah dari grant lama.
- [ ] Rekam keadaan izin kurang, akses dicabut atau kedaluwarsa dengan akun uji resmi. Tunjukkan jalur Akun sosial untuk menyambung ulang lalu bukti akses efektif. Jangan menyimpulkan keberhasilan dari label koneksi.
- [ ] Jika webhook atau publikasi melewati batas proses, hentikan demo dan cocokkan hasil eksternal. Karantina super admin merupakan tindakan internal. Jangan merekam data operasional atau mengulang hasil yang belum pasti.

## Serah terima internal

- [ ] Gunakan [register integrasi](review-evidence.md#register-pengumpulan-per-integrasi) untuk menentukan skenario dan [indeks privat](evidence-template.md#indeks-privat-per-skenario) untuk menautkan bukti per izin.
- [ ] Gunakan urutan masuk, persetujuan minimum, pemilihan tujuan, aksi, hasil tujuan, pencabutan, penolakan dan pemulihan. Jika suatu langkah tidak berlaku, dokumentasikan alasannya.
- [ ] Untuk webhook bedakan respons 2xx dari hasil bisnis penerima. Gunakan bukti di penerima yang dikendalikan tim. Jika status belum pasti, hentikan demonstrasi tanpa mengirim ulang.
- [ ] Pemeriksa kedua mencocokkan narasi dan waktu bukti dengan SHA dan grant. Pisahkan materi operasional privat, pastikan teks rekaman dapat dibaca dan simpan daftar kekurangan. Jangan mengirim formulir dari alur ini.

## Rangkaian demonstrasi per kode

Gunakan [matriks skenario](review-evidence.md#matriks-izin-dan-pengambilan-bukti). Jalankan hanya setelah izin terpisah. Satu paket privat untuk satu platform, satu SHA dan satu lingkungan. Tentukan lebih dahulu jalur yang diajukan. Skenario di luar cakupan diberi alasan dan pemeriksa, jangan dinyatakan lulus.

1. **Persiapan** — pastikan ada akun resmi yang boleh digunakan, peran pemberi izin, media berhak pakai, tujuan terkontrol, metode pencabutan dan persetujuan pihak penerima. Rekam nama fitur tanpa pengenal pribadi.
2. **Pilihan izin** — mulai dari keadaan bersih atau dokumentasikan grant sebelumnya. Rekam pilihan minimum, pembatalan dan grant aktual. Untuk jalur manual rekam izin pihak pengelola. Jangan memaksakan skenario OAuth pada bot atau kunci API.
3. **Aksi utama** — ikuti urutan pada register. Satu tindakan untuk satu hasil. Rekam waktu aplikasi dan tujuan, termasuk perbedaan status awal dan akhir. Hentikan pada hasil ambigu. Jangan paksa aksi ulang untuk memperoleh klip.
4. **Pembatasan** — ulangi hanya operasi aman setelah pencabutan atau pada ruang kerja pembanding yang diizinkan. Rekam penolakan tanpa akses pihak lain, petunjuk pemulihan dan penyambungan ulang. Hindari bukti yang mengekspos baris alamat atau alat pengembang.
5. **Penutupan** — periksa transkrip, subtitle, tampilan sempit, fokus keyboard dan redaksi. Cabut akses sementara. Simpan hanya materi yang disetujui di lokasi privat. Minta pemeriksa kedua membuka salinan tersamarkan dan menelusuri setiap izin hingga hasil.
6. **Tahan paket** bila satu kebutuhan wajib belum punya izin, hasil tujuan, rekaman atau validasi pemeriksa. Peninjauan internal tetap terpisah dari keputusan pengajuan resmi.
