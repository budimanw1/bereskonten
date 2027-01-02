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

## Privasi Meta

Konfigurasi yang perlu diverifikasi pemilik sebelum review. Gunakan origin
`https://bereskonten.pages.dev`. Semua bukti di bagian ini masih perlu dikumpulkan.

| Aplikasi | Mulai → kembali | Deauthorize (POST) | Data deletion (POST) |
|---|---|---|---|
| Facebook Login untuk Halaman dan Instagram profesional | /auth/meta/start → /auth/meta/callback | /auth/meta/deauthorize | /auth/meta/data-deletion |
| Threads | /auth/threads/start → /auth/threads/callback | /auth/threads/deauthorize | /auth/threads/data-deletion |

- [ ] Cocokkan App ID dan secret Worker masing-masing (`META_APP_SECRET`,
  `THREADS_APP_SECRET`). Periksa dukungan callback dan format signed_request
  di portal tiap produk. Jangan gunakan secret aplikasi lain. Instagram
  menggunakan koneksi Facebook di sini, tanpa alur login Instagram terpisah.
- [ ] Buka /terms, /privacy#meta dan kontak publik tanpa sesi. Periksa
  pemberitahuan QRIS belum aktif. Tunjukkan Putuskan di /dashboard/accounts
  dan pencabutan terpisah di pengaturan aplikasi platform.
- [ ] Gunakan akun uji resmi terisolasi, dua pemilik dan satu aset bersama.
  Pastikan ID pengguna aplikasi dicatat oleh OAuth. Untuk koneksi lama yang
  kosong, pemilik dapat melakukan sinkronisasi akun saat token masih berlaku.
  Jika tidak dapat diverifikasi, lakukan pemeriksaan manual melalui kontak
  privasi. Jangan samakan ID pengguna dengan ID Halaman atau nama akun.
- [ ] Di lingkungan uji, amati callback asli, bukti HTTP sukses dan halaman
  status anonim. Redaksi semua pengenal. Ulangi permintaan yang sama,
  pastikan kode tetap, grant baru dan data pemilik kedua tetap ada.
  Periksa rollback bila D1 gagal. Jangan menyalin signed_request dari produksi.
- [ ] Callback hanya menjangkau koneksi yang dapat diidentifikasi dan data
  tertaut. Tinjau terpisah aset bersama, data setelah disconnect lama,
  sinkronisasi yang sedang berjalan, catatan lintas tujuan dan log teknis.
  Periksa retensi dan tindak lanjut pemilik sebelum menandai bukti lengkap.
- [ ] /webhooks/meta menerima verifikasi challenge dan notifikasi bertanda
  tangan. Itu jalur berbeda dari OAuth dan signed_request. Event tanpa tujuan
  aktif tidak menjalankan otomasi. Tujuan ambigu menghasilkan HTTP 409.
  Rekam penolakan koneksi kedua dan pastikan tidak ada pesan yang diteruskan
  ke workspace lain. Tujuan manual lama perlu disinkronkan lewat OAuth. Periksa
  pendaftaran webhook secara terpisah dari polling dan dari webhook keluar.

## Facebook Pages

- [ ] Pengelola Halaman yang berwenang. Mulai di `/auth/meta/start` dan cocokkan `/auth/meta/callback`. Handler mengirim `config_id`. Lampirkan daftar izin dari konfigurasi resmi dan persetujuan aktual, jangan menyimpulkannya dari variabel lokal.
- [ ] Rekam pemilihan Halaman, sinkronisasi tujuan, penjadwalan teks atau foto dan pemeriksaan hasil di Halaman. Pisahkan bukti membaca komentar dan membalas dari izin publikasi.
- [ ] Jika mendemonstrasikan otomasi, pakai akun pemberi komentar yang setuju. Tunjukkan aturan, komentar pemicu, hasil di Kotak masuk, DM di penerima dan penanganan duplikat. Konfirmasikan sumber webhook atau polling yang benar.

- [ ] Pisahkan demo teks/tautan, foto tunggal, beberapa foto, video dan Reels.
  Periksa hak Halaman, akses Messenger dan moderasi komentar satu per satu.
  Story Facebook tidak ditawarkan.

## Instagram

- [ ] Akun profesional dan aset Meta yang dapat dikelola. Gunakan alur Meta di atas. Ambil bukti izin Instagram secara terpisah dan cocokkan nama tujuan setelah sinkronisasi.
- [ ] Gunakan foto berizin. Rekam alur persiapan, publikasi dan hasil di akun yang tepat. Pisahkan profil, media, statistik, komentar, balasan dan DM menurut izin efektif. Jangan klaim dukungan format lain dari demo foto.
- [ ] Untuk `/webhooks/meta`, buktikan pendaftaran dan notifikasi masuk dari lingkungan resmi. Adanya token verifikasi atau run hasil polling saja belum membuktikan webhook aktif.

- [ ] Bedakan foto, carousel, Reels dan Story satu media. Rekam hasil akhir
  masing-masing bila diizinkan, bukan hanya keberhasilan membuat container.

## Threads

- [ ] Akun Threads yang diizinkan, `/auth/threads/start` dan `/auth/threads/callback`.
- [ ] Rekam profil (`threads_basic`), post teks atau gambar (`threads_content_publish`) dan hasil pemrosesan. Tunjukkan membaca balasan (`threads_read_replies`) terpisah dari membalas (`threads_manage_replies`).
- [ ] Siapkan bukti statistik (`threads_manage_insights`) dan mention (`threads_manage_mentions`) dari akun sendiri. Jika data kosong, lampirkan keadaan kosong dan tandai demonstrasi data belum lengkap.

- [ ] Buktikan pencarian kata kunci secara terpisah dengan `threads_keyword_search`.
  Verifikasi pula video, carousel, kutipan dan jajak pendapat bila diminta.
  Balasan publik Threads tidak menunjukkan kemampuan mengirim DM.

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

- [ ] **Telegram** — bot milik pengguna dari BotFather, divalidasi getMe/getChat/getChatMember, token terenkripsi. Tunjukkan pemilihan channel/group, pesan teks/foto/video/dokumen/album dan hasil di tujuan. Rahasiakan token, chat ID dan data anggota. Jangan mempresentasikan login OAuth; Bot API tidak menyediakan history/view channel umum.
- [ ] **X** — OAuth2 PKCE terpisah, token terenkripsi, dispatcher otomatis teks/media/reply/thread. Demo hanya dengan app dan kredit pay-per-use pemilik; tanpa X_CLIENT_ID statusnya belum dikonfigurasi. Tunjukkan estimasi biaya per post dan jangan klaim saldo kredit dari BeresKonten.
- [ ] **Discord** — OAuth bot invite least-privilege, channel tersinkron hanya yang dapat diposting bot, dispatcher otomatis teks/media/embed/thread tanpa mention bawaan. Tanpa aplikasi/bot statusnya belum dikonfigurasi. Jangan meminta URL webhook; isi pesan orang lain dapat kosong tanpa Message Content intent.
- [ ] **Shopee Affiliate** — hanya dengan akun mitra yang berizin. Pisahkan status kredensial, pembacaan penawaran, tautan dan draf konten. Jangan tampilkan secret, identitas pembeli, nominal atau klaim penghasilan. Bukti ini tidak membuktikan komisi referral BeresKonten.
- [ ] **REST dan MCP** — jika diminta, gunakan akses baca terbatas pada akun demo. Tunjukkan satu operasi baca yang sah dan hasil setelah akses dicabut. Rahasiakan kunci, header dan isi percakapan. Pisahkan bukti dari otorisasi platform.

## Keputusan audit izin

- LinkedIn tidak lagi meminta email untuk mengisi username. Izin organisasi dibatasi pada alur organisasi yang diaktifkan operator atau scope organisasi yang disebut eksplisit di konfigurasi. Jangan janjikan akses baca post anggota berdasarkan izin tulis. Periksa persetujuan produk dan akses baca anggota secara terpisah.
- Google tetap memakai email untuk akun BeresKonten. YouTube, Threads dan TikTok meminta rangkaian fitur yang dirinci di atas saat penyambungan. Rekam bukti tiap fitur. Jika tujuan review hanya penerbitan, tinjau pemisahan persetujuan statistik, komentar dan demo pada rilis berikutnya.
- Facebook dan Instagram menggunakan konfigurasi Meta eksternal. Akses Halaman, akun profesional, penerbitan, insight dan pesan perlu bukti terpisah dari portal serta hasil API. Jangan menyimpulkan izin dari keberhasilan login. Untuk Telegram cek izin bot di tujuan. X dan Discord otomatis hanya setelah app/kredit atau aplikasi/bot pemilik dipasang; belum ada bukti review/izin eksternal yang diajukan untuk keduanya. Shopee memerlukan akses mitra. REST dan MCP memakai hak kunci aplikasi.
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
| X | OAuth2 PKCE, post teks/media/reply/thread | App X, redirect terdaftar, kredit pay-per-use pemilik | Hubungkan akun demo, estimasi biaya, post terkontrol | Bukti kredit/app dari console pemilik; jangan klaim saldo |
| Discord | OAuth bot invite, post channel/embed/thread | Aplikasi/bot Discord, Manage Server, izin channel | Undang bot ke guild demo, sinkron channel, post terkontrol | Bukti izin guild/channel, tanpa URL webhook |
| Shopee | Penawaran, tautan, draf | Akses mitra pemilik | Baca penawaran, susun tautan dan draf | Bukti akses mitra dan hasil aktual, tanpa klaim komisi |
| REST dan MCP | Operasi terotorisasi | Kunci demo dengan izin minimum | Baca data uji, cabut, ulangi permintaan baca | Bukti penolakan tanpa header atau data pelanggan |

Simpan indeks privat per SHA. Setiap aksi wajib memiliki pemilik, bukti positif dan negatif serta pemeriksa kedua. Bila akses tidak tersedia, tandai terblokir beserta alasan. Pisahkan bukti internal pemulihan dari paket eksternal. Perubahan grant, konfigurasi, UI atau SHA memerlukan penilaian ulang bukti terdampak.

## Matriks izin dan pengambilan bukti

Semua baris **belum dibuktikan**. Kode skenario berikut adalah label pengumpulan internal. Satu baris dapat memerlukan beberapa lembar bukti. Pisahkan tiap grant, aksi, jenis akun dan lingkungan. Nama izin diambil dari permintaan atau petunjuk kode, bukan hasil verifikasi portal. Jika peran, produk, versi API atau consent aktual berbeda, hentikan demonstrasi fitur terkait dan catat selisihnya.

| Kode | Kemampuan yang diimplementasikan | Akses yang perlu dicocokkan dengan portal dan akun resmi | Bukti positif yang harus diambil | Pembanding negatif dan batas |
|---|---|---|---|---|
| GO-1 | Login dan tautkan Google | `openid email profile` pada klien yang sesuai | Masuk, tampilkan sesi yang benar, tautkan dari Profil | Batalkan tautan saat consent, sesi utama tidak berganti. Jangan gabungkan dengan YouTube |
| FB-1 | Sinkronisasi dan publikasi Fanspage | Peran Halaman dan daftar izin aktual dari `config_id` Meta | Pilih aset, jadwalkan, cocokkan satu hasil di Halaman | Aset tak dipilih tidak boleh dapat dipakai. Scope efektif tidak dapat disimpulkan dari repositori |
| FB-2 | Komentar dan DM | Periksa `pages_manage_engagement` serta `pages_messaging` yang disebut handler dan syarat akses baca terpisah | Rekam balasan, aturan komentar, DM diterima sekali | Cabut akses pesan, jangan ulangi kiriman ambigu. Pisahkan webhook masuk dan polling |
| IG-1 | Sinkronisasi tujuan profesional dan foto | Konfigurasi Meta, akses aset terhubung, izin publikasi dan baca media | Pilih tujuan, foto berizin, proses, hasil akhir | Akun tidak berwenang atau izin ditolak. Foto tidak membuktikan dukungan video |
| IG-2 | Komentar dan pesan Instagram | Cek `instagram_manage_comments` dan `instagram_manage_messages` serta grant baca yang berlaku | Komentar pemicu, satu DM dan jejak masuk sesuai sumber | Periksa penolakan setelah pencabutan dan batas percakapan. Jangan gunakan pesan pelanggan |
| TH-1 | Profil dan publikasi | `threads_basic`, `threads_content_publish` | Profil, teks atau gambar, hasil di Threads | Bedakan pembuatan container dari terbit. Cabut izin dan rekam status sambung ulang |
| TH-2 | Balasan, insight, mention | `threads_read_replies`, `threads_manage_replies`, `threads_manage_insights`, `threads_manage_mentions` | Satu klip terpisah per operasi baca atau tulis | Data kosong tetap kosong. Akses baca tidak membuktikan izin membalas |
| TT-1 | Profil, statistik dan daftar video | `user.info.basic`, `user.info.profile`, `user.info.stats`, `video.list` | Tunjukkan field atau daftar yang benar-benar tersedia per izin | Jika field tidak muncul, blokir bukti terkait. Catat sandbox dan batas akun |
| TT-2 | Draf foto dan Direct Post | `video.upload` dan `video.publish` secara terpisah | Pilih mode, privasi, kirim sekali, periksa hasil dari akun tujuan | Tolak salah satu grant. ID inisialisasi tidak membuktikan terbit |
| YT-1 | Channel, daftar dan unggah | `youtube.readonly`, `youtube.upload` | Pilih channel, tunjukkan privasi, pemrosesan dan hasil | Bukti unggah terpisah dari visibilitas publik |
| YT-2 | Komentar dan analitik | `youtube.force-ssl` dan `yt-analytics.readonly` | Rekam masing-masing operasi pada channel berizin | Grant login Google tidak menggantikan keduanya. Rekam penolakan terpisah |
| LI-1 | Profil dan post anggota | `openid profile w_member_social` | Konfirmasi profil dan kiriman anggota | Jangan klaim email atau baca post dari izin tulis |
| LI-2 | Organisasi opsional | Bila diaktifkan, cek `r_organization_admin`, `r_organization_social`, `w_organization_social` dan peran | Pemilihan organisasi, baca dan publikasi masing-masing | Gunakan pembanding tanpa peran. Blokir bila produk atau override belum dikonfirmasi |
| PI-1 | Profil, board, Pin | `user_accounts:read`, `boards:read`, `pins:write`, serta `pins:read` bila diminta | Pilih board, buat Pin, buktikan pembacaan terpisah | Cek pembatasan Trial dan override. Jangan membuat board |
| TG-1 | Pengiriman bot ke tujuan | Operator bot dan izin channel/grup | Rekam pemilihan tujuan, teks atau foto dan bukti penerima | Perlihatkan izin dicabut. Pengelolaan izin manual, pengiriman lewat bot tanpa consent OAuth |
| X-1 | OAuth2 PKCE dan posting pay-per-use | X_CLIENT_ID, scope tweet.write, kredit app | Status belum dikonfigurasi tanpa key; estimasi biaya; post demo terkontrol bila kredit ada | Tanpa kredit, catat penolakan X apa adanya; jangan top-up dari BeresKonten |
| DC-1 | OAuth bot invite least-privilege | Aplikasi/bot Discord, Manage Server | Status belum dikonfigurasi tanpa app; undang bot, sinkron channel yang dapat diposting | Dokumentasikan izin channel dan batas Message Content intent; jangan gunakan webhook pelanggan |
| SH-1 | Penawaran, tautan dan draf afiliasi | Akses mitra Shopee dan hak per operasi | Perlihatkan satu alur baca hingga draf dengan data berizin | Akses belum diberikan memblokir demo. Jangan menyimpulkan komisi |
| API-1 | REST dan MCP | Kunci uji terbatas per operasi dan pemilik | Rekam baca sah di masing-masing antarmuka | Cabut akses dan cek penolakan lintas workspace. Bukti internal terpisah |
| WH-1 | Webhook keluar | Sesi pemilik, endpoint resmi terkontrol, origin yang diizinkan | Pilih event, bukti verifikasi tanda tangan dan satu penerimaan | Tujuan ditolak, upaya terputus, deduplikasi dan rekonsiliasi. Jangan rekam rahasia atau panel admin |

**Sumber inventaris** — `apps/api/src/index.js`, `google-auth.js`, `platform-permissions.js`, `linkedin.js`, `pinterest.js`, `automations.js` dan `hook-dispatch.js` di direktori yang sama. Cek kembali grant yang dikembalikan setelah refresh. Semua rekaman, status persetujuan dan keputusan reviewer harus berasal dari pemilik resmi.
