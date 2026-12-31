# Changelog BeresKonten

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
