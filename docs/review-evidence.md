# Paket bukti integrasi BeresKonten

**Belum ada bukti resmi dalam paket ini.** Ini inventaris perilaku kode, tanpa pernyataan persetujuan platform. Setiap bagian membutuhkan akun resmi yang diizinkan, izin efektif, rekaman dan hasil asli. Periksa syarat dan formulir terbaru di portal resmi secara terpisah. Tidak semua integrasi memiliki proses review yang sama.

## Batas yang dicatat repositori

README 2 Januari 2027 mencatat peninjauan publik Meta, TikTok dan Google belum selesai, TikTok sandbox, Pinterest Trial dan akses Shopee Affiliate Open API pemilik belum dibuka. Catatan koneksi terbatas Facebook Page, Threads, LinkedIn profil dan YouTube tidak menggantikan bukti review. Periksa kembali status dari pemilik dan portal sebelum menyiapkan akses. Jangan gunakan akun produksi untuk mengatasi batas sandbox.

## Urutan pengambilan bukti

1. Ikuti [gerbang demo](platform-review.md). Gunakan [lembar privat](evidence-template.md) terpisah per platform, per lingkungan dan per versi. Siapkan bukti akses tanpa menampilkan kredensial.
2. Rekam titik masuk pengguna, jenis akun dan tujuan akses. Untuk OAuth, rekam pilihan izin tanpa bilah alamat. Tunjukkan pembatalan, lalu alur persetujuan dan hasil di Akun sosial. Tandai setiap izin yang tidak diberikan atau belum punya kasus pakai.
3. Tunjukkan aksi terbatas yang sesuai dengan izin. Bedakan draf, antrean, permintaan diterima dan hasil yang terlihat di tujuan. Catat hasil kosong atau ditolak apa adanya. Gunakan langkah tulis hanya dengan persetujuan pemilik.
4. Rekam pencabutan dan pemulihan. Periksa pemisahan workspace dan akses sesudah pemutusan. Perlihatkan jalur privasi, bantuan dan penghapusan akun tanpa menghapus akun nyata untuk demo.
5. Pisahkan [skenario webhook keluar](platform-review.md#webhook-keluar-dan-pemulihan) dari webhook masuk Meta dan callback OAuth. Rekam pengiriman sukses dan penolakan yang dapat dipulihkan hanya pada penerima terkontrol. Jangan memperlihatkan panel super admin kepada reviewer.

## Identitas Google

- [ ] Akun Google yang diizinkan. Pisahkan `/auth/google/start` untuk masuk dan `/auth/google/connect` untuk menautkan akun yang sedang aktif. Callback `/auth/google/callback`.
- [ ] Petakan `openid` ke identitas, `email` ke email akun dan `profile` ke profil. Rekam pembatalan dan hasil penautan di Pengaturan. Pastikan sesi utama tidak berpindah. Ini bukan persetujuan YouTube.

## Facebook Pages

- [ ] Pengelola Halaman yang berwenang. Mulai di `/auth/meta/start` dan cocokkan `/auth/meta/callback`. Handler mengirim `config_id`. Lampirkan daftar izin dari konfigurasi resmi dan persetujuan aktual, jangan menyimpulkannya dari variabel lokal.
- [ ] Rekam pemilihan Halaman, sinkronisasi tujuan, penjadwalan teks atau foto dan pemeriksaan hasil di Halaman. Pisahkan bukti membaca komentar dan membalas dari izin publikasi.
- [ ] Jika mendemonstrasikan otomasi, pakai akun pemberi komentar yang setuju. Tunjukkan aturan, komentar pemicu, hasil di Kotak masuk, DM di penerima dan penanganan duplikat. Konfirmasikan sumber webhook atau polling yang benar.

## Instagram

- [ ] Akun profesional dan aset Meta yang dapat dikelola. Gunakan alur Meta di atas. Ambil bukti izin Instagram secara terpisah dan cocokkan nama tujuan setelah sinkronisasi.
- [ ] Gunakan foto berizin. Rekam alur persiapan, publikasi dan hasil di akun yang tepat. Pisahkan profil, media, statistik, komentar, balasan dan DM menurut izin efektif. Jangan klaim dukungan format lain dari demo foto.
- [ ] Untuk `/webhooks/meta`, buktikan pendaftaran dan notifikasi masuk dari lingkungan resmi. Adanya token verifikasi atau run hasil polling saja belum membuktikan webhook aktif.

## Threads

- [ ] Akun Threads yang diizinkan, `/auth/threads/start` dan `/auth/threads/callback`.
- [ ] Rekam profil (`threads_basic`), post teks atau gambar (`threads_content_publish`) dan hasil pemrosesan. Tunjukkan membaca balasan (`threads_read_replies`) terpisah dari membalas (`threads_manage_replies`).
- [ ] Siapkan bukti statistik (`threads_manage_insights`) dan mention (`threads_manage_mentions`) dari akun sendiri. Jika data kosong, lampirkan keadaan kosong dan tandai demonstrasi data belum lengkap.

## TikTok

- [ ] Ikuti [alur TikTok](platform-review.md#alur-akun-dan-konten). Lampirkan bukti profil untuk `user.info.basic`, `user.info.profile` dan `user.info.stats` sesuai field yang terlihat. Untuk `video.list`, dokumentasikan daftar video aktual secara terpisah.
- [ ] Bedakan draf foto (`video.upload`) dari terbit langsung (`video.publish`). Catat privasi efektif dan konfirmasi pemilik sebelum mengirim. Jangan menganggap inisialisasi publish sebagai keberhasilan akhir. Jangan menyebut demo foto sebagai upload video.

## YouTube

- [ ] Akun Google dengan channel yang sah. Gunakan `/auth/youtube/start` dan `/auth/youtube/callback`. Cocokkan channel terpilih. Nama scope berikut memakai awalan `https://www.googleapis.com/auth/`.
- [ ] Perlihatkan daftar channel/video (`youtube.readonly`), unggah video berizin dengan pemeriksaan privasi (`youtube.upload`), status pemrosesan dan hasil akhir.
- [ ] Pisahkan bukti komentar/balasan (`youtube.force-ssl`) dan analitik (`yt-analytics.readonly`). Siapkan alasan kebutuhan setiap izin dan cek batas akses aktual.

## LinkedIn

- [ ] Pisahkan profil anggota dari organisasi yang dikelola. Cocokkan `/auth/linkedin/start` dan `/auth/linkedin/callback` dengan consent. Default anggota meminta `openid profile w_member_social`. Perlihatkan identitas dan publikasi anggota yang disetujui.
- [ ] Untuk organisasi cek dahulu akses pengelola dan pilihan tujuan. Petakan `r_organization_admin` untuk pemilihan organisasi, `r_organization_social` untuk pembacaan dan `w_organization_social` untuk publikasi hanya jika diminta. Konfigurasi scope dapat berbeda. Jangan menyimpulkan akses organisasi dari sukses profil pribadi.

## Pinterest

- [ ] Akun resmi dengan board yang bisa dipilih. Cocokkan `/auth/pinterest/start` dan `/auth/pinterest/callback`. Rekam profil (`user_accounts:read`), daftar board (`boards:read`), pembuatan Pin gambar (`pins:write`) dan bukti baca Pin (`pins:read`) bila tersedia.
- [ ] Rekam scope aktual. `boards:write` telah dihapus dari permintaan baru termasuk override. Pemilihan board hanya memerlukan jalur baca dalam aplikasi. Periksa izin terdahulu secara terpisah.

## Jalur lain

- [ ] **Telegram** — bot tim dan channel/grup yang mengizinkan pengiriman. Tunjukkan pemilihan tujuan, pesan teks atau foto dan hasil di channel. Rahasiakan token, chat ID dan data anggota. Jangan mempresentasikan login OAuth.
- [ ] **X** — jika tersedia sebagai tujuan, tunjukkan keadaan perlu tindakan dan tindak lanjut manual. Belum ada dasar di dispatcher untuk demo penerbitan otomatis.
- [ ] **Discord** — periksa ketersediaan tujuan. Seperti X, tidak termasuk daftar pengiriman otomatis. Jangan meminta URL webhook atau menjanjikan publikasi otomatis. Tandai tidak tersedia bila jalur UI tidak ada.
- [ ] **Shopee Affiliate** — hanya dengan akun mitra yang berizin. Pisahkan status kredensial, pembacaan penawaran, tautan dan draf konten. Jangan tampilkan secret, identitas pembeli, nominal atau klaim penghasilan. Bukti ini tidak membuktikan komisi referral BeresKonten.
- [ ] **REST dan MCP** — jika diminta, gunakan akses baca terbatas pada akun demo. Tunjukkan satu operasi baca yang sah dan hasil setelah akses dicabut. Rahasiakan kunci, header dan isi percakapan. Pisahkan bukti dari otorisasi platform.

## Keputusan audit izin

- LinkedIn tidak lagi meminta email untuk mengisi username. Izin organisasi dibatasi pada alur organisasi yang diaktifkan operator atau scope organisasi yang disebut eksplisit di konfigurasi. Jangan janjikan akses baca post anggota berdasarkan izin tulis. Periksa persetujuan produk dan akses baca anggota secara terpisah.
- Google tetap memakai email untuk akun BeresKonten. YouTube, Threads dan TikTok meminta rangkaian fitur yang dirinci di atas saat penyambungan. Rekam bukti tiap fitur. Jika tujuan review hanya penerbitan, tinjau pemisahan persetujuan statistik, komentar dan demo pada rilis berikutnya.
- Facebook dan Instagram menggunakan konfigurasi Meta eksternal. Akses Halaman, akun profesional, penerbitan, insight dan pesan perlu bukti terpisah dari portal serta hasil API. Jangan menyimpulkan izin dari keberhasilan login. Untuk Telegram cek izin bot di tujuan. X dan Discord tetap manual. Shopee memerlukan akses mitra. REST dan MCP memakai hak kunci aplikasi.
- Saat provider tidak mengirim grant, catatan baru tidak menyalin daftar permintaan ke kolom grant. Data historis bisa berisi daftar permintaan. Daftar itu tidak menjamin token masih sah. Refresh credential dan callback baru tidak mencabut izin lama secara otomatis.
- Rekam penolakan, token kedaluwarsa dan penyambungan ulang akun yang sama. Jangan memperluas izin hanya agar demo berhasil. Periksa kembali setelah grant berkurang, pencabutan dan pergantian workspace. Pisahkan draf TikTok dari izin terbit.

## Rujukan untuk pemeriksa internal

Cocokkan kembali dengan `apps/api/src/index.js` (rute OAuth, `AUTOMATIC_PLATFORMS`, `sendToPlatform`, `pollAutomations`), `google-auth.js`, `linkedin.js`, `pinterest.js` dan `apps/web/src/legacy-views.js` pada SHA yang direkam. Kode menunjukkan apa yang diminta aplikasi. Portal dan hasil demonstrasi menentukan apa yang benar-benar tersedia.


## Register pengumpulan per integrasi

**Semua bukti dalam tabel ini masih belum dikumpulkan.** Gunakan satu [lembar bukti](evidence-template.md) per baris dan pecah lagi per izin atau aksi di bagian rinci di atas. Gerbang berikut menjelaskan apa yang harus dikonfirmasi pemilik melalui akun dan portal resmi. Ketersediaan kode tidak menentukan kelayakan review.

| Integrasi | Jalur kode | Akses resmi yang perlu dibuktikan | Urutan demo | Batas dan bukti yang masih kurang |
|---|---|---|---|---|
| Google | Login dan penautan | Klien OAuth, identitas, email, profil | Masuk, tautkan dari sesi aktif, batalkan | Rekaman isolasi sesi dan pencabutan, tanpa menyimpulkan akses YouTube |
| Facebook | Fanspage, publikasi, komentar | Konfigurasi Meta, hak kelola Halaman, izin per tindakan | Pilih Halaman, kirim foto, cocokkan tujuan | Tangkapan consent tersamarkan dan hasil Halaman, pisahkan akses DM |
| Instagram | Foto profesional, otomasi komentar | Aset profesional, izin terbit, komentar dan pesan | Pilih akun, terbitkan foto, picu komentar berizin | Bukti DM tunggal dan asal polling atau webhook, tanpa klaim video |
| Threads | Teks, gambar, balasan, mention, insight | Grant Threads per fitur | Terbitkan, buka balasan, tampilkan statistik | Bukti hak baca dan tulis terpisah termasuk akses ditolak |
| TikTok | Draf foto dan permintaan Direct Post | Akun yang diizinkan dan grant sesuai mode | Pilih mode, tunjukkan privasi, periksa hasil di TikTok | Bukti pemrosesan akhir, sandbox dan privasi efektif |
| YouTube | Channel, unggah, komentar, analitik | Channel dan persetujuan API terpisah per fitur | Pilih channel, unggah, cek pemrosesan dan visibilitas | Bukti hasil akhir serta akses analitik dan komentar |
| LinkedIn | Anggota dan organisasi opsional | Produk anggota, peran dan grant organisasi bila diaktifkan | Tunjukkan identitas tujuan lalu hasil publikasi | Bukti profil tidak mencakup Page atau akses baca |
| Pinterest | Profil, board dan Pin | Produk, akun dan board yang tersedia | Pilih board, buat Pin, cocokkan hasil | Bukti izin efektif dan batas Trial, tanpa membuat board |
| Telegram | Bot pengirim | Izin bot untuk tujuan terkontrol | Kirim pesan dan cocokkan di tujuan | Rekaman penerima tanpa token atau identitas anggota |
| X | Tujuan manual bila tersedia | Akses akun tujuan dari pemilik | Lihat tindakan manual | Bukti keberadaan jalur UI, jangan klaim otomatis |
| Discord | Tujuan manual bila tersedia | Akses tujuan dari pemilik | Tampilkan kebutuhan tindakan | Bukti UI atau catatan terblokir, tanpa URL webhook |
| Shopee | Penawaran, tautan, draf | Akses mitra pemilik | Baca penawaran, susun tautan dan draf | Bukti akses mitra dan hasil aktual, tanpa klaim komisi |
| REST dan MCP | Operasi terotorisasi | Kunci demo dengan izin minimum | Baca data uji, cabut, ulangi permintaan baca | Bukti penolakan tanpa header atau data pelanggan |

Simpan indeks privat per SHA. Setiap aksi wajib memiliki pemilik, bukti positif dan negatif serta pemeriksa kedua. Bila akses tidak tersedia, tandai terblokir beserta alasan. Pisahkan bukti internal pemulihan dari paket eksternal. Perubahan grant, konfigurasi, UI atau SHA memerlukan penilaian ulang bukti terdampak.
