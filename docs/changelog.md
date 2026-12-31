# Changelog BeresKonten

## 31 Desember 2026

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
