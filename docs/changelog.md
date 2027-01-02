# Changelog BeresKonten

## 3 Januari 2027

- Shopee Seller memeriksa peran di workspace toko untuk UUID dan shop_id.
  State OAuth sekali pakai terikat ke pengguna dan workspace selama 10 menit.
- Komentar dan balasan Meta memerlukan izin inbox pada tujuan sebenarnya.
  TikTok Business hanya dapat disambungkan pemilik atau admin tujuan.
- Koneksi kedua lintas tenant untuk Page Facebook, Instagram, TikTok Business
  dan toko Shopee ditolak. Webhook ambigu mengembalikan 409 tanpa memilih
  penerima. Gunakan sinkronisasi OAuth untuk tujuan Meta, bukan input ID manual.
- Skrip penyiapan OpenSSH lokal dikeluarkan dari repositori.

- Callback deauthorize dan penghapusan data Meta serta Threads memeriksa
  signed_request, membatasi penghapusan menurut koneksi, dan menangani
  pengiriman ulang secara transaksional. Status privat berlaku 30 hari.
- Koneksi Facebook baru menyimpan ID pengguna aplikasi. Sinkronisasi ulang
  dapat melengkapi ID lama dengan identitas yang diperoleh dari platform.
- Putuskan menjelaskan batas penghapusan token lokal. Privacy, Terms dan
  panduan Meta memuat penanganan komentar, pesan, retensi, kontak pengelola,
  serta status QRIS yang belum aktif. Harga katalog tidak berubah.

## 2 Januari 2027

- Dashboard → Peralatan → **Shopee Seller** (`/dashboard/shopee-seller`).
  Pemilik workspace dapat memeriksa konfigurasi Partner App dan menyambungkan
  toko melalui Shopee. Produk aktif, pesanan tujuh hari terakhir, dan percakapan
  memakai data registry sesuai izin. Halaman menjelaskan prasyarat akses
  selama profil partner masih ditinjau dan aplikasi belum dikonfigurasi.
- Chat seller menyimpan draf teks. Tinjau isi dan penerima, lalu tolak atau
  setujui secara manual. Jika hasil pengiriman belum pasti, periksa Shopee
  sebelum membalas kembali.

- Footer publik kini menyebut BeresKonten dikelola oleh NAIKIN IMPERA
  DIGITAL, menyambungkan nama produk dengan nama usaha pada NIB untuk
  review partner platform.

- Kontrak Shopee Seller Chat API disiapkan sebelum izin Chat tersedia.
  Daftar percakapan, baca pesan, kirim teks/gambar/kartu produk/kartu
  order, inbox lokal, dan Webchat Push code 10 terverifikasi tanda tangan
  tersedia di kode. Otomasi hanya membuat draf dan pengiriman wajib
  persetujuan manusia. Tanpa Partner App atau
  `SHOPEE_SELLER_CHAT_ENABLED=1` setelah persetujuan Shopee, status
  menjawab belum dikonfigurasi/izin belum aktif dan operasi eksternal
  menjawab 503. OpenAPI gabungan 301 operasi, MCP 226 tools.

- Shopee Seller Open Platform API v2 disiapkan sebelum Partner ID dan Key
  tersedia. Partner App multi toko memakai otorisasi shop resmi, tanda
  tangan HMAC SHA256, access token 4 jam, refresh token terenkripsi,
  serta operasi shop, produk, stok/harga, order, logistik, pembayaran/
  payout, diskon, dan retur dari registry kategori resmi. Tanpa
  `SHOPEE_SELLER_PARTNER_ID` dan `SHOPEE_SELLER_PARTNER_KEY`, status
  menjawab belum dikonfigurasi dan tidak ada data toko karangan.
  OpenAPI gabungan 293 operasi, MCP 222 tools. Kategori Partner App dan
  review Shopee menentukan izin yang benar-benar aktif.
- Gelombang Instagram/Facebook/Threads/YouTube: Reels/Story/carousel
  campuran Instagram, video/Reels/link/foto Fanspage, video/carousel
  campuran/poll/link_attachment/reply_control/topic/quote Threads, dan
  deskripsi YouTube lewat opsi per target resmi. Exact-path
  publishing-limit, best-times, history, posts, satu post, media, dan
  platform-posts digeneralisasi ke empat platform itu; story dan insight
  story Instagram, audience negara/kota Fanspage dan negara YouTube,
  metrik Fanspage terkini, pencarian Threads berfilter dan bercursor,
  DM attachment/reaksi Meta, kontak Facebook, moderasi komentar
  Threads/YouTube, serta otomasi balasan publik Threads/YouTube tersedia.
  Sisa kuota yang tidak dibuka platform dilaporkan jujur. OpenAPI gabungan 242 operasi, MCP 213 tools. Izin/review platform tetap residual eksternal.
- Gelombang LinkedIn/Pinterest: bug `pinterestPins` ReferenceError diperbaiki.
  Exact `boards` GET/POST (POST hanya bila `PINTEREST_ENABLE_BOARDS_WRITE=1`
  dan grant `boards:write`), `publishing-limit`, `history/posts/post/media`,
  `platform-posts`, `best-times`, dan `audience` kini hidup untuk
  LinkedIn/Pinterest dari API resmi dengan status jujur (kuota null,
  demografi tidak dikarang). LinkedIn mendukung video, article/link,
  visibility, penolakan teks >3.000, dan komentar organisasi resmi.
  Pinterest mendukung video Pin, alt_text, link non-Shopee, dan validasi
  board tersinkron. OpenAPI gabungan 242 operasi, MCP 213 tools. Residual: app
  LinkedIn/Community Management, Pinterest Trial→Standard, grant boards:write.
- Gelombang X/Telegram/Discord: X OAuth2 PKCE terpisah dengan token
  terenkripsi, post teks/media/reply/thread, history/mention/insight
  metrik publik, kuota dan estimasi biaya pay-per-use jujur tanpa
  pembayaran (estimasi USD 0,015/post tanpa URL, USD 0,20/post berisi URL;
  belum dikonfigurasi bila X_CLIENT_ID kosong). Telegram memakai bot token
  milik pengguna dari BotFather yang divalidasi getMe/getChat/getChatMember
  dan disimpan terenkripsi, kirim teks/foto/video/dokumen/album; history/
  insight hanya metadata chat, jumlah member, dan delivery lokal karena
  Bot API tidak menyediakan history/view channel umum. Discord OAuth bot
  invite least-privilege, sinkron channel yang dapat diposting bot, post
  teks/media/embed/thread tanpa mention bawaan; belum dikonfigurasi bila
  app/bot kosong. Connect-link (Telegram lewat form bot, bukan headless),
  compose/account UI, post-content options, engagement X/Discord,
  otomasi balasan publik X/Discord, OpenAPI gabungan 242 operasi, MCP 213 tools.
  Residual: kredit dan app X, aplikasi/bot Discord, izin Manage Server,
  Message Content intent untuk isi pesan Discord, dan bot admin Telegram
  tetap tanggung jawab pemilik; belum terverifikasi live ke akun nyata.

- Gelombang penyelesaian TikTok: carousel backend dan API kini benar-benar
  menerima 35 foto untuk TikTok (platform lain tetap maksimal 10),
  upload video langsung `FILE_UPLOAD` tersedia tanpa R2 untuk terbit
  sekarang/draf sampai 64 MB lewat Worker, dan foto tanpa R2 masuk
  staging D1 sementara berbatas 50 MB per pengguna/200 MB global dengan
  URL berekstensi, masa berlaku, dan pembersihan berkala; staging bukan
  library permanen dan video terjadwal tetap membutuhkan storage/URL
  publik. Musik otomatis hanya untuk foto Direct Post. Kuota akun TikTok
  memakai creator-info resmi plus hitungan delivery lokal berlabel jelas.
  Best-times dedupe, menormalisasi views/engagement per hari umur video,
  membaca sampai 25 halaman, dan melaporkan truncation. Platform-posts
  memfilter workspace sebelum batas akun, memvalidasi tanggal, dan
  memaginasi per akun. Snapshot insight TikTok dicatat harian maksimal
  satu per akun, disimpan 400 hari, dan dapat dibaca dengan rentang
  tanggal serta delta. Komentar generik dan otomasi TikTok kini benar-benar
  memakai Business API, wajib akun serta balasan publik, tidak memakai
  teks DM/link sebagai balasan publik, melewati komentar sendiri, dan
  webhook Business mempunyai status/attempt/retry untuk event gagal.
  OpenAPI 191 operasi, MCP 178 tools. Audit Content Posting, Accounts API,
  dan TikTok One belum diajukan; akses eksternal tetap menunggu bukti dan
  persetujuan resmi.

- Gelombang TikTok berikutnya: retry/schedule membersihkan receipt
  provider lama, receipt TikTok telat masuk rekonsiliasi tanpa kirim
  ulang, daftar delivery punya pagination dan filter platform, serta
  compose dashboard bisa membuat carousel sampai 35 foto berurutan
  dengan batas indeks cover mengikuti jumlah foto.

- TikTok dibuat lebih unggul dari parity dasar: `platform-posts`,
  `history`, `posts`, satu post, dan media per post menandai asal
  eksternal atau BeresKonten, dedupe, engagement rate, serta filter
  tanggal/akun. `best-times` dihitung dari riwayat video resmi dengan
  skor log, jumlah sampel, dan confidence; audience share tidak
  dikarang. Sinkronisasi insight menyimpan riwayat snapshot 400 hari
  dan delta. Aturan otomasi TikTok memakai balasan publik Business API
  dengan klaim anti-duplikat. Lookup kreator menjawab 503 jujur sampai
  akses TikTok One disetujui Partner Manager. OpenAPI 189 operasi,
  MCP 177 tools.

- Integrasi TikTok Business Accounts API v1.3 disiapkan terpisah dari
  Content Posting: OAuth Business per akun TikTok, token terenkripsi,
  komentar list/reply/like/hide/delete, webhook comment.update bertanda
  tangan dan idempoten, insight akun/video, serta demografi follower.
  Tanpa TIKTOK_BUSINESS_APP_ID dan TIKTOK_BUSINESS_APP_SECRET, status
  menjawab belum dikonfigurasi dan tidak ada data karangan. OpenAPI 182
  operasi, MCP 173 tools. Akses Accounts API tetap menunggu persetujuan
  TikTok dan key dipasang belakangan.

- Compose TikTok sesuai audit resmi: creator-info tampil per akun,
  privasi dipilih tanpa bawaan, toggle komentar/Duet/Stitch, disclosure
  komersial, Music Usage Confirmation, label AI, batas caption, cover,
  serta draf/direct. Rekonsiliasi publish status berkala mengubah
  publishing menjadi published/failed dari status resmi tanpa retry
  status proses. Move-preview, move akun antar-profile, dan activate
  akun tersuspensi batas paket tersedia. OpenAPI 171 operasi, MCP 164
  tools. Sandbox tetap dibatasi TikTok sampai audit lolos.

- Perbaikan audit TikTok: refresh token berotasi, caption foto memakai
  title maksimal 90 dan description maksimal 4000, draf video memakai
  endpoint inbox resmi, creator-info menjadi gerbang Direct Post,
  privasi per post divalidasi terhadap opsi akun, disclosure komersial
  tidak boleh SELF_ONLY, dan label is_aigc tersedia.

- TikTok diprioritaskan: video PULL_FROM_URL dan carousel foto, opsi
  draf/direct, disclosure komersial, creator-info, publishing limit,
  kemampuan musik, riwayat/media video, publish status/retry aman, dan
  statistik akun resmi. Komentar/demografi/kuota yang tidak dibuka scope
  kreator dilaporkan tidak tersedia, bukan dikarang. OpenAPI 168 operasi,
  MCP 161 tools. Sandbox tetap SELF_ONLY sampai audit lolos.

- Post mendukung multi-media/carousel berurutan, media berbeda per target,
  thread parts Threads, dan opsi platform aman per target. Kombinasi yang
  belum didukung adapter ditolak sebelum jadwal. Exact-path ide, link,
  otomasi, queued reply dari state lokal, dan kontak Instagram dari DM
  tersinkronisasi tersedia. OpenAPI 160 operasi, MCP 154 tools.

- Webhook publik mencakup konfigurasi, filter profil, riwayat, test event
  terdeduplikasi, resend terbatas dan account.connected. Tanda tangan,
  pemeriksaan tujuan operator dan antrean dipakai bersama dasbor.
- Headless connect untuk Agency dengan origin terdaftar, state klien,
  nama brand, kuota dan ketersediaan per platform. Alur persetujuan
  OAuth tetap berlaku. Kontrak OpenAPI dan discovery MCP diperbarui.

- Perbaikan callback TikTok: kegagalan menukar otorisasi, penyimpanan
  aman token yang belum siap, tautan sambung yang sudah tidak tersedia,
  dan kegagalan menyimpan koneksi kini menampilkan penyebab spesifik,
  bukan kesalahan server generik. Penyambungan ulang akun TikTok yang
  sama memperbarui koneksi lama milik pemilik/workspace yang sama,
  bukan membuat duplikat. Kesiapan enkripsi token diperiksa sebelum
  otorisasi dimulai dan format kuncinya divalidasi di health check, termasuk kunci hex 64 karakter.
  Harga tidak berubah, review tidak diajukan, dan tidak ada pembayaran.
- Insight akun, post, audiens serta sinkronisasi manual per akun dan status.
  Feed Threads mendukung cursor, pencarian sesuai izin dan penandaan mention
  lokal. REST, OpenAPI dan MCP memakai registry yang sama. Metrik yang tidak
  tersedia dilaporkan per sumber. OAuth Threads kini meminta threads_keyword_search (akun lama perlu hubungkan ulang untuk pencarian), dan insight post TikTok memetakan publish_id ke ID video aktual lewat status resmi sebelum membaca metrik. OpenAPI kini 148 operasi dan MCP 147 tools. Lihat docs/api.md untuk batas dan izin.

- Dasbor Integrasi mendukung nama brand halaman sambung, origin HTTPS
  terdaftar dan tautan satu profil serta satu platform, sekali pakai selama
  30 menit. URL tujuan dan state bersifat opsional.
- Media menampilkan penggunaan akun dan pustaka workspace. Pemilik aset
  dapat mengedit nama, dimensi dan teks alternatif serta menghapus pilihan
  dengan konfirmasi dan laporan per aset. Unggah file bergantung pada R2.
  Unggah bertahap belum tersedia. Kedua panel memakai sesi dasbor.

- Penyetaraan API tahap komentar & inbox terpadu (PR #57): state
  engagement lokal dari sinkronisasi platform resmi — komentar Facebook,
  Instagram, YouTube, dan balasan Threads; percakapan dan pesan DM Meta;
  saved replies. Operasi baru mengikuti bentuk Tebar: counts, ambil/ubah
  status, balas, sembunyikan (Facebook/Instagram), sukai (Facebook),
  resolve terpilih/semua, sync dan status sync komentar; daftar/ambil/
  ubah/resolve percakapan, daftar/kirim pesan dengan Idempotency-Key
  (hasil tidak jelas ditandai unknown dan tidak di-retry), indikator
  mengetik, retry DM failed, unduh lampiran lewat CDN platform, dan CRUD
  saved replies. Reaksi DM menjawab 422 jujur. OpenAPI kini 139 operasi
  dan MCP 140 tools. Pesan kegagalan callback OAuth (termasuk TikTok)
  kini spesifik per penyebab: callback dibuka langsung, sesi tidak ada
  di browser ini/kedaluwarsa, sesi tidak cocok, otorisasi ditolak
  platform, atau akun gagal disimpan — tanpa menampilkan state/code.
  Harga tidak berubah, review tidak diajukan, dan tidak ada pembayaran.
- Referensi API publik interaktif (PR #55): halaman `/docs/api-reference`
  membaca `GET /v1/openapi.json` saat dibuka, dengan pencarian, filter
  kelompok dan metode, detail parameter/skema/respons, dan contoh cURL
  berpenanda tanpa input atau penyimpanan API key. Jumlah operasi
  mengikuti spesifikasi live.
- Penyetaraan API tahap post (PR #56): sembilan operasi post setara
  bentuk Tebar — buat post menerima `content`, `targets[]` dengan konten
  per akun, dan `media_ids`/`media_urls` (satu media; lebih dari satu
  ditolak jujur), daftar post mendukung filter status/akun/rentang,
  sort, limit dan cursor, `GET /v1/posts/counts` membalas total dan
  per akun terjadwal, `POST /v1/posts/cancel-scheduled` mengeluarkan
  satu akun dari post terjadwalnya, `PATCH` menerima
  draf/terjadwal/gagal dan mengedit gagal mengirim ulang target gagal,
  `DELETE` membatalkan draf/terjadwal termasuk per `account_ids`,
  `POST /v1/posts/{id}/retry` mencoba lagi target gagal yang aman, dan
  `POST /v1/posts/{id}/remove` menghapus post selesai dari riwayat.
  Delivery `sending`/`unknown` tidak pernah di-retry atau dihapus, dan
  `claim_token` tidak lagi tampil di respons. Tiga tool MCP baru
  membuat total 130 tools. Harga tidak berubah, review tidak diajukan,
  dan tidak ada pembayaran.
- Penyetaraan API tahap media (PR #54): dua belas operasi media kini ada
  di REST/OpenAPI — `GET /v1/media`, `POST /v1/media` (multipart atau JSON
  `{url}`), `POST /v1/media/upload`, `POST /v1/media/from-url`,
  `GET /v1/media/usage`, `GET/PATCH/DELETE /v1/media/{id}`,
  `POST /v1/media/bulk-delete`, serta kontrak
  `POST /v1/media/uploads`, `PUT /v1/media/{id}/parts/{part}`, dan
  `POST /v1/media/{id}/complete`. Usage melaporkan pemakaian upload,
  jumlah aset external, kuota paket, sisa, dan persen per pemilik API key
  (opsional dipersempit per workspace) tanpa butuh R2. PATCH hanya
  mengubah `alt_text`, `filename`, `width`, dan `height`; field lain
  ditolak, bukan diabaikan. Hapus satuan dan bulk-delete (maksimal 100 id,
  hasil per id) menolak aset yang masih dipakai post aktif dengan
  `409 media_in_use`, dan aset orang lain tidak dibocorkan keberadaannya.
  Tiga tool MCP baru (`media_usage`, `update_media`, `bulk_delete_media`)
  membuat total 127 tools. Batas jujur: upload file tetap butuh binding R2
  `MEDIA` dan menjawab 503 tanpa binding, sedangkan presigned/chunked
  belum aktif dan menjawab 503 tanpa sesi/URL karangan karena kredensial
  S3 R2 dan sesi multipart belum dikonfigurasi. Harga tidak berubah,
  review tidak diajukan, dan tidak ada pembayaran.

- Penyetaraan API tahap kontrak bersama dan akun/workspace/connect-link
  (PR #53): `GET /v1/openapi.json` kini OpenAPI 3.1 valid yang dihasilkan
  dari registry operasi yang benar-benar hidup, lengkap dengan bearer auth,
  skema error bersama `{error:{code,message}}`, dan skema profile/connect.
  Profile API (`GET/POST /v1/profiles`, `GET/PATCH/DELETE
  /v1/profiles/{id}`) memetakan workspace pemilik API key dengan
  `external_id` unik per pemilik yang idempoten saat dibuat ulang,
  pagination cursor, dan hapus aman hanya untuk profile kosong
  non-default sehingga akun/post/media klien tidak musnah diam-diam.
  `POST /v1/profiles/{id}/connect-links` membuat tautan sambung 30 menit
  per platform untuk profile itu dengan `redirect_url` dan `state`;
  redirect hanya ke origin yang didaftarkan lewat
  `GET/POST/DELETE /v1/connect/redirect-origins` dan diperiksa ulang saat
  selesai, `GET/PATCH /v1/connect/settings` mengatur `brand_name` halaman
  sambung, dan `GET /v1/accounts/{id}` membaca satu akun terhubung milik
  pemanggil. Batas jujur: headless connect belum tersedia dan ditolak
  `422 headless_not_available`, X/Discord ditolak
  `422 platform_not_supported`, hapus profile berisi data ditolak
  `409 profile_not_empty`, dan review platform tidak diajukan. Harga
  tidak berubah dan tidak ada pembayaran.
- Audit backend tahap berikutnya (PR #52): trial Pro tidak lagi
  diklaim saat pendaftaran email belum terverifikasi sehingga orang lain
  tidak bisa membakar trial pemilik mailbox, trial diberikan penuh saat
  verifikasi email atau login Google terverifikasi, dan login selalu
  menjalankan verifikasi kata sandi dummy untuk akun yang tidak ada;
  ID platform Meta/Threads di-encode sebagai satu segmen URL Graph;
  impor CSV mendukung Idempotency-Key dan menolak jadwal masa lalu;
  kalender membatasi rentang 62 hari, menolak tanggal tidak nyata, dan
  mengambil delivery per potongan aman; connect-link reusable tidak
  dibatalkan attempt lain dan revoke saat menyelesaikan tetap berlaku
  sesudahnya; invoice voucher menghormati karantina nominal QRIS 24 jam
  dan tidak lahir tanpa reservasi; media belum ready tidak disajikan;
  data Shopee diperbarui saat URL/harga diganti; admin tidak bisa
  mencabut undangan admin owner dan undangan admin yang dikeluarkan
  ikut dicabut. Harga tidak berubah, review tidak diajukan, tidak ada
  pembayaran.
- Audit backend tahap berikutnya (PR #51): akses resource workspace kini
  wajib lewat keanggotaan workspace itu, user_id kreator bukan lagi bukti
  akses sehingga ex-member tidak bisa publish/media/list lewat resource
  lama; klaim delivery dan otomasi DM yang kedaluwarsa otomatis masuk
  karantina unknown tanpa replay; attempts tidak direset schedule/retry
  dan retry_wait 429 tidak dihidupkan sebelum jatuh tempo; short link
  menolak URL lokal/privat/berkredensial termasuk redirect lama dan
  pencatatan klik dibatasi per menit; gambar LinkedIn dibaca streaming
  dengan cap 20 MB dan wajib content-type gambar; connect-link yang
  macet di completing pulih setelah lease attempt lewat; nominal QRIS
  bekas dikarantina 24 jam agar pembayaran telat tidak mengaktifkan
  invoice baru; reset kata sandi membatalkan token verifikasi lama.
  Harga tidak berubah, review tidak diajukan, tidak ada pembayaran.
- Audit backend lanjutan (PR #50): verifikasi email kini menetapkan kata
  sandi baru oleh pemilik mailbox sehingga kata sandi pendaftar pertama
  tidak pernah aktif, kirim ulang verifikasi tidak merotasi token yang
  masih baru, ganti kata sandi mencabut kunci API, respons platform
  408/5xx yang ambigu tidak lagi diulang otomatis agar publish tidak
  dobel, edit/batal/hapus post memakai penjaga atomik terhadap
  pengiriman berjalan, paket lebih rendah tidak dijual saat paket lebih
  tinggi aktif dan invoice lama dikonversi proporsional, aktivasi QRIS
  yang terputus bisa dipulihkan, merchant QRIS wajib cocok bila
  dikonfigurasi, connection_id tidak lagi diekspos, demo TikTok wajib
  sesi pemilik, member workspace tidak bisa membaca/mengirim inbox,
  API/MCP paket Gratis ditolak sesuai batas paket, destination dibatasi
  dan didedupe, tes destination memakai kuota post, otomasi generic
  wajib workspace yang sama, hapus otomasi mempertahankan claim
  anti-duplikat, dan CSV didedupe destination-nya. Harga tidak berubah,
  review tidak diajukan, tidak ada pembayaran.
- Audit backend berikutnya: login Google tidak lagi mempertahankan kata
  sandi akun email belum terverifikasi (pre-hijacking), ganti email
  membatalkan token reset lama dan mengklaim trial email baru, reset kata
  sandi mencabut kunci API, gerbang role workspace memakai workspace
  resource dari database sehingga `workspace_id=main` tidak bisa
  melewatinya dan disconnect akun dashboard terpetakan izinnya, post
  cancelled/tayang/kedaluwarsa tidak bisa dijadwalkan lagi, cancel/hapus
  saat pengiriman berjalan ditolak, throttling Meta berbentuk rate limit
  masuk antrean ulang, satu delivery gagal tidak menghentikan batch,
  webhook QRIS menolak tipe bukan pembayaran, event test-mode, status
  invoice bukan paid, dan nominal aktual yang berbeda dari tagihan,
  event menggantung bisa diproses ulang setelah basi, pembelian paket
  lebih rendah tidak menurunkan paket aktif dan aktivasi bersamaan
  memakai CAS, serta gerbang QR merchant berlaku juga di jalur sesi.
  Harga tidak berubah, review tidak diajukan, tidak ada pembayaran.
- Paket pemilik permanen: akun pemilik/super admin aktif (`users.is_admin`)
  kini selalu Agency permanen tanpa trial, tanpa tanggal berakhir, dan
  tanpa pembayaran. Baris lama ternormalisasi idempoten hanya untuk
  super admin, kuota akun/post memakai batas Agency, halaman Langganan
  menampilkan "Agency · Pemilik permanen" dan menyembunyikan formulir
  invoice, pembuatan invoice pemilik ditolak jujur, dan aksi admin tidak
  bisa memberi trial atau menurunkan paket pemilik. Ringkasan admin
  menghitung pemilik terpisah dari trial dan paket berbayar. User lain
  tidak berubah: trial dan harga paket tetap sama, review platform
  tidak diajukan, dan tidak ada pembayaran.

- Pengamanan rilis dan pemulihan D1, kesiapan pengawas independen,
  bukti platform, dan kapasitas (PR #47): peran dan status aktif
  super admin diperiksa ulang di dalam transaksi karantina dan
  rekonsiliasi, bootstrap super admin hanya mempromosikan akun
  pemilik Google yang emailnya terverifikasi dan migrasinya tidak
  terkonsumsi sebelum akun itu ada, klaim delivery mengikat post,
  tujuan, dan versi catatan, retry lama dan pembersihan error log
  dibatasi per putaran, dan evaluasi operasi yang sumbernya tidak
  terbaca tercatat parsial. Panel Operasi menghitung semua kasus
  rekonsiliasi, menampilkan tekanan antrean, umur bukti webhook,
  dan pertumbuhan audit, serta menahan tindakan lanjutan dari
  snapshot basi. Template systemd pengawas independen memakai
  kredensial berbasis berkas mode 0600, batas respons, dan backoff
  dengan identitas event tetap; tidak ada unit yang dipasang atau
  diaktifkan. Matriks bukti platform dan rencana kapasitas
  memisahkan estimasi dari pengukuran aktual. Harga, nominal,
  perhitungan, dan hak paket tidak berubah, dan review platform
  tidak diajukan. Batas jujur: verifikasi D1 terisolasi, host
  pengawas independen, bukti akun/izin resmi dan rekaman demo,
  email, R2, QRIS, Workers Builds terbukti sukses, dan WCAG
  browser nyata belum selesai.

- Pengawas independen, rekonsiliasi karantina, dan kesiapan bukti
  rilis (PR #46): runner satu putaran untuk penjadwal di luar aplikasi
  membaca kesehatan HTTP dan probe heartbeat cron bertanda tangan
  HMAC, menyimpan slot per sinyal di SQLite lokal, dan mengirim
  peringatan, pengingat, serta transisi pulih; notifikasi yang belum
  terkonfirmasi dicoba lagi dengan identitas yang sama sebelum
  transisi berikutnya, dan sumber tidak terbaca tidak dianggap sehat.
  Pengawas belum diaktifkan: masih perlu host terpisah, penyimpanan
  persisten, secret khusus, dan tujuan notifikasi resmi. Panel
  Operasi super admin kini merekonsiliasi hasil karantina maksimal
  lima kasus per modul: hanya bukti publikasi langsung yang sesuai
  atau respons 2xx pada upaya webhook yang sama yang diterapkan,
  DM terlambat memerlukan tanda terima, dan tanpa bukti konklusif
  status tetap `unknown` tanpa replay; keputusan dan audit tercatat
  dalam satu batch bersyarat dan status post induk diperbarui dari
  status target terbaru, termasuk `partially_published` yang kini
  tampil di riwayat antrean dengan label Indonesia. Register bukti
  per integrasi, indeks bukti privat, pemeriksaan redaksi, skenario
  keputusan rilis dan rollback, serta baseline Node 22.19.0 untuk
  Workers Builds diperkuat. Harga, nominal, perhitungan, dan hak
  paket tidak berubah, dan review platform tidak diajukan. Batas
  jujur: aktivasi pengawas, bukti akun/izin resmi dan rekaman demo,
  email, R2, QRIS, review platform, Workers Builds terbukti sukses,
  dan WCAG browser nyata belum selesai.

- Heartbeat cron, karantina antrean, penguatan izin platform, dan
  kesiapan rilis (PR #45): satu registri jadwal menggerakkan delapan
  tugas cron dan deteksi keterlambatan; panel Operasi menampilkan
  mulai, sukses/gagal terakhir, durasi, proses bersamaan, antrean
  tertahan, dan kandidat karantina publikasi/webhook/otomasi DM.
  Karantina hanya untuk sesi super admin dengan CSRF, origin sama,
  konfirmasi, batas per aktor, validasi ulang klaim, dan audit dalam
  transaksi D1; hasilnya `unknown`, tanpa replay, dan hasil ambigu
  wajib direkonsiliasi di tujuan. Percobaan otomatis pengiriman ulang
  dibatasi penolakan HTTP 429. Notifikasi insiden dideduplikasi per
  sinyal dengan jeda dan transisi pulih. Permintaan izin LinkedIn
  dan Pinterest dipersempit, grant dipisahkan dari permintaan, akses
  kedaluwarsa/ditolak diarahkan hubung ulang, dan matriks bukti serta
  panduan rilis diperbarui tanpa mengajukan review. Harga, nominal,
  perhitungan, dan hak paket tidak berubah. Batas jujur: pemantauan
  independen, bukti izin/akun resmi, rekaman demo, email, R2, QRIS,
  review platform, Workers Builds, dan WCAG browser nyata belum
  selesai.

- Pemantauan layanan dan antrean lintas modul, paket bukti platform,
  dan panduan verifikasi rilis (PR #44): panel super admin
  `/admin#operations` hanya untuk sesi super admin (kunci API ditolak)
  menampilkan agregat publikasi, webhook 30 hari, otomasi komentar,
  delapan tugas cron, ambang error server, dan indikator konfigurasi
  tanpa membuka email, ID akun, URL tujuan, token, atau isi pesan;
  modul yang belum dapat dibaca dibedakan dari nol dan aksesnya
  diaudit sebagai `admin.operations.view`. Delapan tugas cron kini
  terpantau: kegagalan dicatat dengan label tetap tanpa pesan mentah
  penyedia, hasil parsial (polling, webhook, notifikasi) dicatat
  terpisah tanpa status HTTP buatan, dan pencatatan D1 dibatasi satu
  baris per tugas per 5 menit agar kegagalan persisten tidak
  membanjiri `error_logs`. Klaim slot notifikasi error kini atomik
  untuk cron bersamaan, payload eksternal tidak lagi membawa kode
  atau route teratas (field dipertahankan sebagai null), pengiriman
  dibatasi timeout 5 detik tanpa mengikuti redirect. Ditambah paket
  bukti per platform, templat bukti privat, dan runbook verifikasi
  rilis/pemulihan insiden; semuanya berstatus awal belum dikumpulkan
  atau belum dijalankan dan tidak mengajukan review apa pun. Harga,
  nominal, perhitungan, dan hak paket tidak berubah. Batas jujur:
  bukti akun/izin/rekaman platform belum dikumpulkan, tujuan
  notifikasi eksternal dan `WEBHOOK_ALLOWED_ORIGINS` serta QR
  merchant produksi belum dipasang, review platform belum diajukan,
  dan verifikasi WCAG/responsif browser nyata belum selesai.

- Operasi webhook, kesiapan demo platform, dan panduan Workers
  Builds (PR #43): panel Integrasi menampilkan ringkasan antrean
  webhook 30 hari (menunggu, antre ulang, diproses, gagal,
  diblokir, belum pasti; berhasil dan dibatalkan tidak dihitung),
  jadwal terawal, kendala berpaginasi dengan ID peristiwa lengkap
  tanpa membuka URL, kunci, atau isi pesan, dan pemulihan manual
  satu kali hanya untuk penolakan HTTP 400/401/403/404/405/415/422
  pada klaim pertama berusia kurang dari 24 jam, dengan ID dan
  batas tiga klaim yang sama, tanpa pengiriman langsung dari
  dashboard, dan deduplikasi penerima tetap wajib. Perubahan
  konfigurasi membatalkan pemulihan manual yang belum terkirim.
  Batas kirim yang basi (konfigurasi berubah saat penandatanganan)
  mengembalikan klaim alih-alih membakarnya atau meninggalkan job
  menggantung. Demo TikTok kini bawaan draf ke kotak masuk dan
  memperingatkan terbit langsung dapat bersifat publik. Ditambah
  checklist demo peninjauan platform (tanpa mengajukan review) dan
  panduan Workers Builds yang jujur: langkah build berupa dry-run
  bundling Wrangler terpin, langkah deploy/preview terpisah dan
  belum diverifikasi dari dashboard. Harga, nominal, perhitungan,
  dan hak paket tidak berubah. Batas jujur:
  `WEBHOOK_ALLOWED_ORIGINS` dan QR merchant produksi belum
  dipasang, aturan komisi belum ada, review platform belum
  diajukan, dan verifikasi WCAG/responsif browser nyata belum
  selesai.

## 1 Januari 2027

- Webhook peristiwa, catatan undangan, dan QR merchant (PR #42):
  webhook keluar memilih enam peristiwa status post per tujuan
  (termasuk impor CSV terjadwal) dengan sesi + CSRF, origin HTTPS
  eksplisit dari operator, secret HMAC terenkripsi terikat pemilik
  dan tujuan, outbox D1 dengan lease dan ID stabil, timeout 5 detik,
  maksimal tiga upaya, dan riwayat 50 upaya nyata tanpa body, URL
  lengkap, atau tanda tangan. Tujuan lama tetap pasif. Rekonfigurasi
  memindahkan antrean yang masih dilanggani, kondisi sementara
  (akun nonaktif, origin/kunci belum siap) menunda job sampai 24 jam
  alih-alih memblokir permanen, dan events korup tidak memblokir
  update status post. Ledger atribusi append-only dari undangan
  workspace yang diterima, satu event per pasangan
  pengundang-penerima sejak 1 Januari 2027, status `unpriced`,
  hanya pengundang yang bisa membaca lewat Afiliasi dan
  `GET /v1/referrals/events`; bukan bukti penjualan atau komisi.
  Gambar QRIS statis merchant dari konfigurasi operator tampil hanya
  untuk pemilik invoice pending yang masih berlaku dengan nominal
  konsisten, format PNG divalidasi chunk dan CRC, dan invoice tidak
  dibuat bila QR resmi belum terpasang. Harga, nominal, perhitungan,
  dan hak paket tidak berubah. Batas jujur: `WEBHOOK_ALLOWED_ORIGINS`
  dan QR merchant produksi belum dipasang, aturan komisi dan sumber
  referral pemasaran belum ada, isi QR tetap wajib diverifikasi
  operator terhadap akun listener, dan verifikasi WCAG/responsif
  browser nyata belum selesai.

- Keamanan respons privat dan webhook (PR #41): respons sensitif,
  redirect, callback OAuth, dan error 5xx memakai `private, no-store`;
  aset publik hanya boleh di-cache bila handler menyatakan `public`
  eksplisit. State callback tujuh provider divalidasi sebelum tukar
  kode, query callback dibersihkan, dan error mentah tidak dipantulkan.
  Connect-link diklaim atomik `pending -> completing` sebelum token
  disimpan; revoke sebelum klaim menang, kegagalan sync membuang token
  callback dan mengembalikan tautan, dan state kedaluwarsa melepas
  attempt hanya untuk browser pemilik cookie connect. API key hanya
  tampil sekali, daftar menampilkan ID tersamar dan izin, dashboard
  bisa mencabut kunci, maksimal 20 kunci aktif, kedaluwarsa harus di
  masa depan, dan membuat/mencabut kunci lewat API key lain kini
  butuh scope admin. Webhook dashboard memakai sesi + CSRF, URL
  tersamar, riwayat perubahan konfigurasi, maksimal 20 per pengguna;
  REST/MCP juga hanya menampilkan host tersamar dan menolak fragmen
  atau API key di URL. Error 4xx mempertahankan code dan pesan
  pengguna teredaksi, token connect terenkode tidak masuk log, dan
  pesan settings tampil dalam Bahasa Indonesia, bukan kode mentah.
  Total 211 tes lulus. Batas jujur: pilihan event dan riwayat
  pengiriman webhook belum ada, URL webhook pihak ketiga masih
  tersimpan apa adanya di database, Workers Builds masih gagal dari
  konfigurasi Cloudflare lama, dan ini audit kode internal, bukan
  penetration test produksi oleh pihak luar.

- UX dan layanan pstack (PR #40): halaman undangan, demo TikTok,
  arsip docs lama, callback platform, dan dokumen auth memakai
  komponen bersama bertema. Undangan tidak lagi menyimpan token ke
  sessionStorage, membedakan kedaluwarsa/dicabut/sudah dipakai/akun
  berbeda, dan tidak membocorkan email tujuan; setelah masuk,
  pengguna membuka kembali tautan asli. Demo meminta konfirmasi,
  meng-escape data profil/video, dan tidak mengklaim terbit sebelum
  status TikTok terkonfirmasi. Welcome mengarahkan pilihan post,
  kalender, dan AI ke rute tetap masing-masing; tombol lewati selalu
  ke dasbor. Pemeriksaan sesi login/daftar memakai HEAD dasbor
  setelah gerbang sesi tanpa merender data akun, dan HTML
  login/daftar tidak di-cache. Buat Post menawarkan cadangan manual
  satu caption per pengguna/workspace/versi selama 30 menit di tab,
  dengan penyaring pola sensitif umum; teksnya tidak terenkripsi dan
  tidak untuk data rahasia. Katalog harga billing menjadi model
  bersama dari konstanta backend, snapshot harga landing dijaga
  `lint:ui`, dan panduan QRIS menekankan nominal akhir serta
  pencegahan bayar ulang tanpa mengubah harga/diskon/perhitungan.
  Banner hubung ulang hanya untuk Threads berstatus perlu otorisasi
  ulang, klaim komisi referral tanpa sumber dihapus, dan panel
  webhook mengelola URL dengan kunci API per tindakan; pencabutan
  melaporkan hasil database sebenarnya dan kegagalan tidak
  diklaim sukses. Ditambah 8 tes perilaku; total 204 tes lulus.
  Batas jujur: gambar QR merchant resmi, aturan/ledger referral,
  pilihan event dan riwayat pengiriman webhook, serta verifikasi
  visual/WCAG browser nyata belum tersedia; Workers Builds masih
  gagal dari konfigurasi lama sejak sebelum PR ini, sedangkan
  Cloudflare Pages sukses.

- UX pascalogin (PR #39): kalender, grid Statistik dan Langganan,
  aksen Navy, Jam tayang, sesi, dan 404 statis. Kalender mengisi
  baris Senin–Minggu penuh dengan tanggal luar bulan noninteraktif,
  menghilangkan blok pucat sel kosong dan tinggi minimum berlebih;
  sel kosong tetap membuka Buat post. Statistik dan Langganan tidak
  lagi memanjang satu kolom penuh: prioritas selektor `:is()` yang
  menimpa breakpoint diturunkan dengan `:where()`, lebar konten
  dibatasi, dan kartu ringkasan/paket/rincian biaya berkelompok
  sesuai ruang. Aksen tersimpan dari Profil kini terhubung ke token
  shell dengan Navy sebagai bawaan bila belum ada preferensi, pilihan
  eksplisit lain tetap tersedia, dan admin memakai Navy. Istilah
  "Posting times" menjadi "Jam tayang" di Pengaturan dan petunjuk
  editor. Halaman masuk/daftar memeriksa sesi dari browser dan
  mengarahkan pengguna yang sudah masuk ke dasbor, dengan pengaman
  pengalihan berulang dan pengecualian URL undangan/pemulihan.
  Ditambah `pages/404.html` bertema dengan tautan beranda, dasbor,
  dan panduan. Hanya frontend, tanpa dependensi baru atau perubahan
  backend/harga. Batas jujur: 404 statis belum mencakup URL yang
  diteruskan ke Worker API (tindak lanjut terpisah di pages-worker);
  pemeriksaan sesi bersifat UX di browser, jadi tanpa JavaScript
  formulir tetap tersedia; pada browser tanpa cache pilihan aksen
  selain Navy baru diketahui setelah membuka Pengaturan; verifikasi
  visual login dan WCAG menyeluruh masih diperlukan.

- UX lanjutan (PR #38): tema publik dan admin, pemulihan formulir,
  callback, dan harga landing. Beranda mengganti simulasi harga dengan
  paket Gratis, Starter, Basic, Pro, dan Agency serta total
  1/3/6/12 bulan mengikuti acuan billing dan batas akun backend;
  periode hanya perbandingan dan checkout tetap di Langganan. Panel
  sambung lewat tautan (`/connect`) dan hasil callback platform
  memakai komponen brand bersama, konteks workspace, dan status sesuai
  respons asli tanpa menyimpulkan akun terhubung hanya dari tautan
  terpakai. Admin, docs, syarat, privasi, masuk, daftar, landing, dan
  panel sambung mengikuti tema sistem atau pilihan tampilan terakhir;
  admin mempertahankan formulir di memori saat aksi gagal dengan
  konfirmasi sebelum membuang perubahan. Pengaturan, Langganan, dan
  Buat Post menawarkan pemulihan pilihan terstruktur di tab selama
  30 menit, terpisah per pengguna/formulir/workspace, tanpa menyimpan
  isian bebas, URL, email, voucher, kata sandi, API key, token, atau
  data pembayaran; editor ide, otomasi, dan tautan tetap terpasang
  saat POST gagal dan POST tidak diulang otomatis. Hanya frontend,
  tanpa dependensi baru atau perubahan backend. Batas jujur: halaman
  undangan, demo lama, docs lama, dan sebagian callback TikTok masih
  dirender inline oleh backend; halaman welcome/check-email/
  verify-email/forgot/reset baru berbagi CSS tanpa perilaku tema
  eksplisit setara login; pemulihan teks bebas setelah navigasi penuh
  belum tersedia; katalog harga landing statis harus diselaraskan lagi
  bila tarif berubah; kontras, zoom, keyboard, pembaca layar, dan
  perilaku penyimpanan masih perlu verifikasi browser nyata dan belum
  ada klaim kepatuhan WCAG penuh.

- Sisa audit backend internal diperbaiki. Delivery cron kini diklaim
  atomik dengan token + lease 30 menit dan semua transisi akhir
  bersyarat token klaim, jadi cron/publish-now/retry bersamaan tidak
  mengirim dobel dan delivery `sending` yang prosesnya mati dipulihkan
  setelah lease lewat; schedule/retry/mark-done/cancel bersyarat status
  dan tidak membuat delivery duplikat. Race connect-link (satu attempt
  aktif untuk tautan sekali pakai diklaim atomik, complete/fail/revoke
  bersyarat), invite (satu pending per workspace+email, accept diklaim
  atomik), trial (klaim identitas diverifikasi kepemilikannya, batas
  3 trial/IP/30 hari bersyarat dalam satu statement, pendaftaran
  Google/email bersamaan memakai akun pemenang), dan voucher/QRIS
  (satu redemption aktif per user+voucher, invoice+redemption satu
  batch bersyarat cap pending dan tanpa pending sama, rilis kuota
  voucher hanya untuk baris yang benar-benar ditransisikan panggilan
  itu) ditutup. SSRF: `media_url`/`link_url`/URL webhook wajib HTTPS
  publik tanpa kredensial dan bukan host lokal/privat/reserved
  (IPv4+IPv6 termasuk IPv4-mapped) di semua jalur masuk dan saat
  delivery; pengambilan media server-side (YouTube, LinkedIn) mengikuti
  redirect manual dengan validasi tiap hop dan batas ukuran. Batas body
  streaming global: JSON/form/MCP 1 MiB, CSV 5 MiB, webhook 256 KiB,
  multipart media sesuai batas file, ditolak `413 body_too_large`
  sebelum ditampung penuh. Hapus akun kini menghapus semua tabel
  terkait user (media + objek R2, produk afiliasi, kredensial Shopee,
  invoice, redemption, webhook, jam posting, idempotency, kuota, error
  log, inbox akunnya, event pembayaran) dan menolak jujur bila media
  upload ada tetapi binding R2 belum terpasang; klaim anti-penyalahgunaan
  trial dan audit admin dianonimkan (bukan dihapus) agar hapus akun
  tidak bisa dipakai mengulang trial dan integritas audit terjaga.
  Kuota post bulanan direservasi atomik di semua jalur pembuatan post
  (REST/MCP, CSV, ide, Shopee, Pinterest, dashboard), batas akun
  diserialisasi per user, kuota media direservasi baris `uploading`
  bersyarat sebelum put ke R2, dan cap invoice pending bersyarat di
  insert. Sesi login: cookie token acak 32 byte, database hanya
  menyimpan hash SHA-256-nya, sesi lama termigrasi ke hash saat dipakai.
  Enkripsi token fail closed: tanpa `TOKEN_ENCRYPTION_KEY` valid token
  baru ditolak disimpan (tidak ada plaintext baru), dan plaintext lama
  dienkripsi ulang oleh migrasi cron. Dilengkapi 11 tes regresi baru;
  total 196 tes lulus. Di repo qris-listener: batas body streaming,
  cap 5 endpoint webhook bersyarat insert, klaim idempotency API v2
  sebelum invoice dibuat, dan penyelesaian delivery webhook hanya oleh
  pemegang klaim saat ini; redirect webhook tetap manual (tidak
  diikuti). Total 12 tes qris-listener lulus. Batas jujur tetap: domain
  publik yang DNS-nya menunjuk IP privat tidak bisa diperiksa dari
  Workers, R2/email/secret QRIS listener belum terpasang, dan review
  platform eksternal belum diajukan.

## 31 Desember 2026

- UX lintas halaman (PR #34–#37): kontras dashboard dan pratinjau Buat
  Post diperbaiki, tema Pengaturan diterapkan ke shell dashboard, filter
  Statistik ditata untuk desktop/tablet/HP, beranda publik mendapat demo
  kalender interaktif (simulasi, diberi label jelas; harga di beranda
  masih simulasi statis, langganan adalah referensi aktual), halaman
  masuk/daftar/onboarding dirapikan dengan kontrol kata sandi, validasi,
  fokus error, dan pemberitahuan offline, kalender demo serta judul tab
  docs diperbaiki, lalu aksesibilitas, tema, formulir, dan pemulihan alur
  disatukan lintas dashboard, admin, docs, dan halaman publik (penguncian
  submit sementara, reset filter, dialog destruktif, status kosong vs
  data belum tersedia). Batas jujur: belum ada klaim kepatuhan WCAG
  penuh, admin dan halaman publik tetap tema terang, beberapa halaman
  inline lama (undangan, tautan sambung publik, demo lama) belum mendapat
  perlakuan khusus, dan isian formulir belum tentu pulih setelah redirect
  error.
- Perbaikan temuan kritis audit backend: callback Google wajib cookie
  state yang cocok dan email Google wajib terverifikasi sebelum
  dicocokkan ke akun lama; fallback token/destination global dihapus
  untuk user biasa (Meta/Threads/Instagram/Fanspage/TikTok hanya memakai
  koneksi milik pemanggil/destination/workspace yang sah, token env hanya
  untuk super admin), termasuk sync, route tanpa destination_id, dan
  destination manual yang kini memvalidasi membership workspace serta
  kepemilikan connection; `PATCH /v1/posts/{id}` memvalidasi kepemilikan
  destination_ids seperti create; user biasa tidak bisa membuat API key
  scope admin (API maupun dashboard) dan pengelolaan voucher serta daftar
  error hanya untuk super admin atau key admin milik super admin; demo
  publish terikat koneksi cookie demo; OAuth TikTok/Meta/Threads kini
  menyimpan state di cookie dan memverifikasinya di callback, dan
  callback tanpa sesi tidak lagi membuat koneksi tanpa pemilik (kecuali
  connect-link yang sah) sehingga menyambungkan akun platform wajib
  masuk dulu atau memakai connect-link; guard CSRF/rate-limit dipindah
  sebelum handler dashboard/auth sensitif dan `x-forwarded-host` hanya
  dipercaya bila dalam allowlist (bereskonten.pages.dev,
  bereskonten-api.devnoca.workers.dev, localhost) untuk link email/OAuth,
  CSRF, dan CORS; media upload/from-url memvalidasi membership
  workspace_id; klaim idempotency dilepas saat validasi create post
  gagal sehingga key yang sama bisa dipakai ulang setelah isi diperbaiki.
  Dilengkapi 13 tes regresi baru; total 185 tes lulus.
- QRIS Listener: BeresKonten menerima payload asli qris-listener
  `payment.paid` dengan nominal di `data.invoice.payable`. Di repo
  qris-listener (commit 12dd084) temuan audit diperbaiki: karantina
  payable 24 jam setelah invoice paid/cancelled dan matching wajib
  waktu posting tidak sebelum invoice dibuat, webhook `payment.paid`
  idempoten terhadap retry dan race duplikat, rate limit atomik satu
  statement untuk login/pairing/register/API, bootstrap merchant pertama
  wajib setup token bila secret itu dipasang, pengiriman webhook
  terjadwal tidak lagi terblokir satu delivery rusak dan dibatasi
  timeout 10 detik, validasi URL webhook menolak alamat IPv6
  lokal/privat, dan invoice tanpa akun QRIS ditolak jujur
  `409 qris_not_configured`, dilengkapi 11 tes regresi. Batas jujur:
  ini bukan payment gateway (dana masuk langsung ke merchant, refund
  manual), dan di sisi BeresKonten secret webhook qris-listener belum
  terpasang sehingga pembuatan invoice QRIS masih ditolak
  `503 qris_listener_not_configured` sampai pemilik memasangnya; email
  transaksional dan penyimpanan media R2 juga belum aktif.

- Sisa audit backend internal: DM automation ditahan bila pemilik aturan
  atau pemilik workspace nonaktif (run tidak diklaim, polling melewati
  aturan itu), tipe akun `creator-bisnis`/`freelancer`/`agency` dan mode
  `creator`/`developer` dikanonikkan serta divalidasi backend dan tidak
  memberi akses apa pun, privasi menyebut enkripsi token AES-256-GCM yang
  aktif beserta batas token lama, dan `PINTEREST_API_BASE` sandbox
  direkonsiliasi sebagai var di `worker/wrangler.toml` sementara client
  id/secret tetap secret Worker.

- Aksi super admin tahap 4: perpanjang trial, ubah paket, dan
  nonaktifkan/aktifkan akun dengan alasan wajib, larangan
  menonaktifkan diri sendiri, audit pelaku/target/sebelum/sesudah/
  alasan/waktu yang immutable lewat API plus daftar audit hanya-baca.
  Akun nonaktif sesinya dicabut, login dan API key ditolak, post
  terjadwal ditahan cron sampai diaktifkan lagi.

- Endpoint baca super admin tahap 3: ringkasan menambah
  `trial_ending_7d`, `GET /v1/admin/users` dengan pagination server,
  pencarian nama/email, filter paket efektif/status, dan sorting allowlist
  anti N+1, serta `GET /v1/admin/users/{id}` berisi workspace, akun sosial
  tanpa token, dan post terakhir beserta alasan gagal tersanitasi. Semua
  melewati middleware tahap 1, query parameterized, dan audit pembacaan.
- Database super admin tahap 2: `users.status`/`disabled_at`, audit log
  diperluas target, nilai sebelum/sesudah, dan alasan, index users
  email/nama/paket/status/tanggal daftar/trial, migrasi idempoten plus
  skrip rollback di `worker/migrations/`.
- Keamanan super admin tahap 1: middleware satu pintu semua `/v1/admin/*`
  (401 tanpa login, 403 bukan super admin, rate limit, CSRF aksi sesi),
  super admin hanya `users.is_admin` lewat migrasi/database, email
  hardcoded dan jalur env dihapus.

- Backend ringkasan super admin tahap pertama: `GET /v1/admin/summary`
  khusus super admin (sesi atau API key scope admin milik super admin),
  berisi user, workspace, akun, post, revenue invoice, voucher, dan error,
  dengan audit log setiap pembacaan. Menu super admin lain menyusul satu
  per satu.

- Backend billing voucher dan invoice QRIS: validasi voucher, invoice
  berdiskon nominal unik, daftar, detail, pembatalan, kedaluwarsa otomatis,
  kuota voucher atomik, dan lima tool MCP baru sehingga total 124 tools.
- Monitoring error: request ID, log terstruktur tersanitasi, ringkasan
  error admin, retensi, dan alert ambang opsional.
- Backup dan restore D1 diuji lokal dengan fixture, checksum, dan guard
  restore; produksi tidak disentuh saat pengujian.
- Kepemilikan token platform existing diperketat agar destination hanya
  memakai connection pemilik/workspace yang sah.
- Referral serta platform baru X, Telegram, dan Discord ditunda sesuai
  prioritas pemilik; tidak ada integrasi baru untuk ketiganya pada rilis ini.
