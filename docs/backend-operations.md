# Operasi Backend BeresKonten

Dokumen ini adalah runbook operasi untuk Worker `bereskonten-api`
(`worker/wrangler.toml`, binding D1 `DB` → database `bereskonten-db`):
secret, email transaksional, backup/restore D1, R2, dan monitoring.

Status saat dokumen ini ditulis (jangan dianggap sudah jalan sebelum
diverifikasi di akun Cloudflare):

- Adapter email ada di `apps/api/src/email-provider.js`, tetapi pemasangannya
  ke handler lama (`email-auth.js`, `account-security.js`,
  `workspace-members.js` yang masih memanggil Resend langsung) adalah
  pekerjaan integrator terpisah. Belum ada email nyata yang dikirim untuk
  menguji adapter ini; tesnya memakai mock (`test/email-provider.test.js`).
- Skrip `scripts/backup-d1.mjs` dan `scripts/restore-d1.mjs` belum pernah
  dijalankan terhadap database produksi. Restore tidak pernah dijalankan
  sebagai bagian dari penulisan dokumen ini.
- Belum ada binding R2 di `worker/wrangler.toml`. Bagian R2 di bawah adalah
  prosedur bila binding itu ditambahkan, bukan keadaan sekarang.
- Jadwal backup dan alert di bawah adalah rekomendasi target, bukan jadwal
  yang sudah terpasang. Tandai di sini bila sudah benar-benar terpasang.

Prinsip umum: nilai secret tidak pernah masuk repo, chat, log, screenshot,
atau respons API. Yang boleh ditampilkan hanya status boolean
("terkonfigurasi: ya/tidak") dan nama variabel yang kurang.

## 1. Secret dan konfigurasi Worker

Secret dipasang per Worker lewat Wrangler (dari folder `worker/` atau dengan
`--config=worker/wrangler.toml`):

```bash
npx wrangler secret put NAMA_SECRET --config=worker/wrangler.toml
npx wrangler secret list --config=worker/wrangler.toml   # hanya nama, bukan nilai
```

Untuk pengembangan lokal pakai `worker/.dev.vars` (tidak di-commit; pastikan
tetap di `.gitignore` sebelum membuat file-nya). Jangan menaruh nilai secret
di `wrangler.toml`, variabel `[vars]`, atau file `.env.example` selain nama
variabelnya.

### 1.1 `TOKEN_ENCRYPTION_KEY`

Kunci AES-GCM untuk mengenkripsi token OAuth yang disimpan di D1
(`packages/shared/src/security.js`). Formatnya base64 dari tepat 32 byte acak:

```bash
openssl rand -base64 32 | npx wrangler secret put TOKEN_ENCRYPTION_KEY --config=worker/wrangler.toml
```

Aturan mainnya:

- Tanpa kunci ini, sebagian jalur menolak menyimpan secret (mis. secret
  Shopee OpenAPI) dan token lama yang terenkripsi tidak bisa dibaca.
  Layanan tidak boleh diam-diam turun ke plaintext.
- Rotasi kunci BUKAN operasi rutin: mengganti kunci membuat semua token
  terenkripsi lama tidak terbaca. Rotasi hanya sah bersama rencana
  re-enkripsi (dekripsi dengan kunci lama, enkripsi ulang dengan kunci baru)
  atau dengan menerima bahwa semua akun terhubung harus dihubungkan ulang.
- Backup kunci ini terpisah dari backup D1, di password manager. Backup D1
  tanpa kunci ini tidak bisa memulihkan token OAuth; kunci ini tanpa D1
  tidak berguna. Keduanya bersama adalah akses penuh, jadi jangan simpan di
  tempat yang sama.
- Bila kunci diduga bocor: anggap semua token OAuth di D1 bocor. Cabut/
  rotasi token di tiap platform, pasang kunci baru, hubungkan ulang akun.

### 1.2 `META_WEBHOOK_VERIFY_TOKEN`

String acak yang kita pilih sendiri, dipakai Meta saat memverifikasi
callback `GET /webhooks/meta` (`hub.verify_token` harus sama persis).
Ini berbeda dari `META_APP_SECRET`, yang dipakai memverifikasi tanda tangan
`x-hub-signature-256` pada POST webhook; keduanya wajib ada agar webhook
benar-benar terpercaya.

- Pasang nilai yang sama di secret Worker dan di pengaturan webhook Meta
  app (callback URL `https://bereskonten.pages.dev/webhooks/meta`).
- Rotasi: ganti di Meta app dan di Worker dalam jendela yang sama, lalu
  picu verifikasi ulang dari dashboard Meta. Selama tidak cocok, Meta
  menolak/menonaktifkan pengiriman webhook; polling cron adalah cadangan,
  bukan pengganti.
- Status aman untuk dicek dari API: `verify_token_configured` dan
  `app_secret_configured` (boolean) di `GET /v1/automations/status`.
  Nilai tokennya sendiri tidak pernah ditampilkan.
- Gejala umum: `403 webhook_verify_failed` berarti token belum cocok;
  `403 webhook_signature_failed` berarti `META_APP_SECRET` salah/belum ada.

### 1.3 Secret lain yang sudah dikenal kode

Nama-nama ini dirujuk kode Worker; pasang hanya yang memang dipakai fitur
yang aktif, dan cabut yang tidak dipakai lagi:

- Auth/aplikasi: `BERESKONTEN_API_KEY`, `CSRF_SECRET`, `GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS`.
- Platform: `META_APP_ID`, `META_APP_SECRET`, `META_ACCESS_TOKEN`,
  `META_PAGE_ACCESS_TOKEN`, `INSTAGRAM_ACCESS_TOKEN`, `THREADS_APP_ID`,
  `THREADS_APP_SECRET`, `THREADS_ACCESS_TOKEN`, `TIKTOK_CLIENT_KEY`,
  `TIKTOK_CLIENT_SECRET` (+ varian sandbox), `LINKEDIN_CLIENT_ID`,
  `LINKEDIN_CLIENT_SECRET`, `PINTEREST_CLIENT_ID`, `PINTEREST_CLIENT_SECRET`,
  `TELEGRAM_BOT_TOKEN`.
- Email: lihat bagian 2.

Rotasi secret platform mengikuti aturan platform masing-masing; setelah
rotasi, uji satu aksi baca yang aman (mis. status koneksi) sebelum
menganggapnya beres. Token OAuth pengguna yang tersimpan terenkripsi tidak
ikut berubah saat secret aplikasi dirotasi, kecuali platform mencabutnya.

## 2. Email transaksional

Adapter: `apps/api/src/email-provider.js`. Fungsi utama `sendEmail`,
`emailProviderStatus`, template `buildVerifyEmail` / `buildResetEmail` /
`buildInviteEmail`, dan jalan pintas `sendVerifyEmail` / `sendResetEmail` /
`sendInviteEmail`. Hasil kirim selalu terstruktur
(`{ ok, provider, code?, status?, attempts, retryable }`) dan tidak pernah
mengklaim terkirim bila provider belum terkonfigurasi
(`code: "email_not_configured"`).

### 2.1 Pilihan provider

| Provider | Kapan dipilih | Env wajib | Env opsional |
|---|---|---|---|
| Resend (utama) | Otomatis bila terkonfigurasi | `RESEND_API_KEY`, `EMAIL_FROM` | — |
| Brevo (cadangan tanpa kartu) | Otomatis bila Resend tidak ada | `BREVO_API_KEY`, `EMAIL_FROM` | — |
| Webhook generik | Otomatis bila Resend tidak ada dan URL terpasang | `EMAIL_WEBHOOK_URL` (https) | `EMAIL_WEBHOOK_SECRET` |
| MailChannels | Hanya bila `EMAIL_PROVIDER=mailchannels` | `MAILCHANNELS_API_KEY`, `EMAIL_FROM` | Trio DKIM di bawah |
| Mati | `EMAIL_PROVIDER=none` | — | — |

`EMAIL_PROVIDER=resend|mailchannels|webhook|none` memaksa pilihan;
kosong/`auto` berarti Resend → Brevo → webhook → tidak terkonfigurasi. MailChannels
sengaja tidak dipilih otomatis hanya karena `EMAIL_FROM` ada, supaya
perilaku "email belum aktif" tidak berubah diam-diam.

- `EMAIL_FROM`: `BeresKonten <no-reply@domain-kita>` atau email saja.
  Domainnya harus domain yang kita kendalikan dan terverifikasi di provider.
- MailChannels DKIM (opsional, tapi bertiga atau tidak sama sekali):
  `MAILCHANNELS_DKIM_DOMAIN`, `MAILCHANNELS_DKIM_SELECTOR`,
  `MAILCHANNELS_DKIM_PRIVATE_KEY` (secret). Selain itu domain pengirim
  wajib lolos Domain Lockdown + SPF MailChannels, kalau tidak email ditolak
  provider. Adapter ini belum diuji ke akun MailChannels nyata.
- Webhook generik adalah kontrak ke layanan email milik sendiri, bukan
  pengiriman email itu sendiri. Penerima menerima `POST` JSON
  `{ type: "email.send", idempotency_key, from, to, subject, text, html, ... }`
  dengan header `Idempotency-Key` dan, bila `EMAIL_WEBHOOK_SECRET`
  terpasang, `Authorization: Bearer <secret>`. Penerima WAJIB memeriksa
  secret itu dan men-dedupe berdasarkan `idempotency_key`, karena retry
  dapat mengirim payload yang sama. URL wajib https (http hanya localhost).

### 2.2 Perilaku kirim

- Timeout per percobaan default 8 detik (maks. 30 detik).
- Retry terbatas: maks. 3 percobaan total, hanya untuk timeout, error
  jaringan, HTTP 429, dan HTTP 5xx, dengan backoff + jitter dan menghormati
  `Retry-After` (dibatasi 5 detik). HTTP 4xx lain tidak di-retry.
- Idempotency key yang sama dipakai antar-retry. Di Resend ini menahan
  duplikat (kunci berlaku 24 jam di sisi Resend). Di MailChannels tidak ada
  jaminan serupa, jadi retry setelah timeout berisiko email ganda — terima
  risiko itu sadar-sadar atau pakai Resend/webhook yang men-dedupe.
- Template verify/reset/invite membawa tautan bertoken: jangan log tautan,
  token, atau isi email. Masa berlaku default mengikuti kode yang ada:
  verify 48 jam, reset 60 menit, invite 7 hari.
- Status untuk admin/health: `emailProviderStatus(env)` hanya mengembalikan
  boolean, nama provider, dan nama env yang kurang — tanpa nilai secret,
  alamat pengirim, atau URL webhook.

### 2.3 DNS dan deliverability

Sebelum mengandalkan email untuk verifikasi/reset/invite:

1. Verifikasi domain pengirim di provider (Resend/MailChannels) dan pasang
   record SPF + DKIM yang diberikan provider. Satu domain hanya boleh punya
   satu record SPF; gabungkan `include:`-nya, jangan buat record kedua.
2. Pasang DMARC mulai dari `p=none` dengan alamat laporan, naikkan ke
   `quarantine`/`reject` setelah laporan bersih.
3. Kirim uji ke beberapa penyedia inbox (Gmail, Outlook, Yahoo) dari alamat
   produksi, periksa folder spam dan header autentikasi (SPF/DKIM/DMARC
   pass). Ini langkah manual operator; adapter tidak membuktikan
   deliverability.
4. Pantau bounce/complaint di dashboard provider. Alamat yang hard-bounce
   jangan dikirimi berulang; keluhan spam pada email transaksional biasanya
   berarti ada yang menyalahgunakan formulir (periksa rate limit auth).

## 3. Backup D1

```bash
node scripts/backup-d1.mjs --dry-run     # lihat rencana, tidak menjalankan apa pun
node scripts/backup-d1.mjs               # export remote bereskonten-db
node scripts/backup-d1.mjs --local       # export database lokal wrangler dev
```

Skrip menjalankan `wrangler d1 export <database> --remote
--output=<file> --config=worker/wrangler.toml`, lalu menulis sidecar
`<file>.sha256` dan `<file>.manifest.json` (database, waktu UTC, ukuran,
SHA-256). File hasil default di `backups/d1/` dengan nama
`<database>-<timestamp-utc>.sql`, izin `0600`, dan skrip menolak menimpa
file yang sudah ada tanpa `--force`.

Aturan operasi:

- Isi `.sql` adalah seluruh data, termasuk hash kata sandi, hash token, dan
  token OAuth terenkripsi. Perlakukan setara secret: jangan commit, jangan
  kirim lewat chat/email, simpan terenkripsi di luar repo (mis. bucket R2
  privat dengan enkripsi sisi klien, atau storage offline), dan batasi
  siapa yang bisa mengunduhnya.
- Export yang berjalan memblokir request database lain (peringatan
  Cloudflare), jadi jalankan saat trafik rendah dan jangan paralel dengan
  deploy/migrasi. Export tidak mendukung virtual table (mis. FTS5); bila
  nanti ada, prosedur backup harus ditinjau ulang. Angka integer sangat
  besar bisa kehilangan presisi saat export/import.
- Rekomendasi jadwal (target, belum terpasang): harian, simpan 7 harian +
  4 mingguan + 3 bulanan, lalu hapus yang lebih tua. Backup yang tidak
  pernah diuji restore-nya dianggap tidak ada: uji restore ke database
  lokal/staging minimal sebulan sekali (bagian 4) dan catat hasilnya.
- D1 Time Travel (bila tersedia di paket akun) adalah pelengkap untuk
  kesalahan sesaat, bukan pengganti backup file di luar Cloudflare.
  Periksa ketersediaannya di dashboard sebelum mengandalkannya.
- Sebelum migrasi skema atau perubahan data besar: backup dulu, catat nama
  file + checksum-nya di catatan perubahan.

## 4. Restore D1

Restore adalah operasi destruktif. Prosedur yang dianjurkan selalu lewat
database baru, bukan menimpa produksi yang sedang jalan:

1. Pilih file backup + sidecar `.sha256`/`.manifest.json`-nya. Verifikasi
   tanpa menjalankan apa pun:

   ```bash
   node scripts/restore-d1.mjs --file=backups/d1/<file>.sql --dry-run
   ```

2. Buat database tujuan baru/kosong (mis. `bereskonten-db-restore`) lewat
   dashboard/Wrangler. File export memuat `CREATE TABLE`, jadi mengimpor ke
   database yang tabelnya sudah ada akan bertabrakan di tengah jalan.
3. Import dengan guard lengkap. Manifest backup berasal dari
   `bereskonten-db`, jadi restore ke nama lain butuh
   `--allow-database-mismatch` yang disengaja:

   ```bash
   node scripts/restore-d1.mjs \
     --file=backups/d1/<file>.sql \
     --database=bereskonten-db-restore \
     --remote --allow-database-mismatch \
     --confirm-restore=bereskonten-db-restore
   ```

   Di terminal interaktif skrip meminta ketik persis
   `RESTORE bereskonten-db-restore`. Untuk `--remote`, database tujuan
   di-export dulu sebagai backup pra-restore di `backups/d1/`
   (`--skip-pre-backup` hanya bila benar-benar paham risikonya).
   Default tanpa `--remote` adalah `--local`.
4. Verifikasi database hasil restore sebelum dipakai: daftar tabel, jumlah
   baris tabel kunci (users, workspaces, destinations, posts), satu login
   uji, dan status koneksi platform. Ingat token OAuth hanya terbaca bila
   `TOKEN_ENCRYPTION_KEY` yang sama terpasang.
5. Baru setelah verifikasi: arahkan binding `DB` di `wrangler.toml` ke
   database hasil restore dan deploy, atau jadwalkan jendela maintenance
   untuk restore ke nama produksi. Simpan database lama sampai yakin,
   jangan langsung dihapus.
6. Bila import gagal di tengah: anggap database tujuan terisi sebagian.
   Jangan import ulang ke database yang sama; mulai lagi dari database
   kosong baru.

Guard yang ditegakkan skrip: checksum wajib cocok (sidecar atau
`--sha256=<hex>`; tanpa checksum ditolak kecuali
`--allow-missing-checksum`), `--confirm-restore` harus sama persis dengan
nama database tujuan, konfirmasi ketik di terminal interaktif
(`--non-interactive` wajib eksplisit untuk CI), dan backup pra-restore
untuk tujuan remote. Import file dibatasi Cloudflare maks. 5 GiB.

## 5. R2 (belum terpasang)

Saat ini tidak ada binding R2 di `worker/wrangler.toml`; media masih
bergantung pada URL/platform masing-masing. Bila R2 ditambahkan nanti
(mis. untuk media unggahan pengguna atau arsip backup), prosedur minimumnya:

1. Buat bucket privat terpisah per keperluan, mis. `bereskonten-media` dan
   `bereskonten-backups`. Jangan campur backup database dengan media publik
   di bucket yang sama.

   ```bash
   npx wrangler r2 bucket create bereskonten-media
   ```

2. Tambahkan binding di `wrangler.toml` (nama binding mis. `MEDIA`) dan
   akses hanya lewat Worker. Bucket tidak dibuat publik; file disajikan
   lewat route Worker yang memeriksa kepemilikan workspace, atau URL
   bertanda tangan berumur pendek. Jangan jadikan URL objek permanen
   sebagai kontrol akses.
3. Kredensial S3-compatible R2 (bila dipakai di luar binding) adalah
   secret: buat token API dengan izin seminimal mungkin per bucket,
   simpan sebagai secret Worker/CI, rotasi berkala, cabut yang tidak
   dipakai. Binding Worker sendiri tidak butuh access key.
4. Pasang lifecycle rule: media sementara/unggahan gagal dibersihkan,
   arsip backup mengikuti retensi bagian 3. Uji bahwa rule benar-benar
   menghapus objek contoh.
5. Backup D1 yang disimpan di R2 tetap harus terenkripsi sebelum unggah
   (enkripsi sisi klien) dan bucket-nya privat; R2 bukan pengganti
   enkripsi. Media pengguna juga perlu backup/versi sendiri — backup D1
   tidak mencakup objek R2.
6. Pantau ukuran bucket, jumlah objek, dan operasi kelas A/B di dashboard
   Cloudflare; lonjakan tak wajar bisa berarti penyalahgunaan unggahan.

## 6. Monitoring dan respons insiden

Yang sudah ada di kode: `GET /health` (hidup/mati sederhana),
`GET /v1/automations/status` (status webhook boolean + polling), cron
scheduler tiap menit di `wrangler.toml`, dan rate limit berbasis D1.
Modul `apps/api/src/observability.js` sudah tersedia dan teruji
(`test/observability.test.js`): log JSON terstruktur dengan request-id dan
redaksi secret/PII, pencatatan error ke D1 `error_logs`, wrapper fetch/cron,
ringkasan error, dan retensi log. Modul ini **sudah terpasang** di `index.js`: `withObservability` membungkus
fetch (request-id di header respons, log terstruktur, exception tercatat
sekali), catch terluar mencatat error 500 tersanitasi dengan route
ternormalisasi dan menjawab pesan generik, cron tiap 5 menit mengevaluasi
alert dan tiap jam memangkas log lewat retensi. Alert: bila error server
(status >= 500) mencapai `ERROR_ALERT_THRESHOLD` (default 10) dalam
`ERROR_ALERT_WINDOW_MINUTES` (default 60), event `error_alert` dicatat dan
bila `ERROR_ALERT_WEBHOOK_URL` (secret) terpasang, payload hitungan saja
(tanpa pesan/PII) di-POST ke sana, dengan cooldown
`ERROR_ALERT_COOLDOWN_MINUTES` (default 60). `GET /health/ready` memuat
detail `checks.observability` yang aman (level log, retensi, ambang alert,
boolean webhook terkonfigurasi — tanpa nilai secret). Ringkasan admin:
`GET /v1/errors/summary` (scope admin) dan daftar `GET /v1/errors`.
Backup/restore teruji lokal dengan fixture temp
(`test/backup-restore.test.js`); export kini atomik (file sementara lalu
rename) dan folder `backups/` masuk `.gitignore`.
Sisanya adalah target operasi yang perlu dipasang operator:

- Uptime: periksa `/health` dan halaman login dari luar Cloudflare tiap
  1–5 menit; alert bila gagal 2–3 kali beruntun. `/health` hijau tidak
  membuktikan D1/platform sehat, jadi tambahkan pemeriksaan berkala yang
  membaca status automations/koneksi dengan kredensial admin.
- Log Worker: aktifkan Workers Logs/Logpush bila paket mendukung, retensi
  secukupnya, dan pastikan log tidak memuat token, tautan verify/reset,
  isi email, atau header Authorization. Cari pola `*_failed` dari kode
  error yang sudah ada.
- Metrik: request/error/latensi Worker, ukuran dan query D1, hasil cron
  (delivery jatuh tempo yang gagal berulang), serta bounce/complaint dan
  kuota di dashboard provider email. Alert pada lonjakan 5xx, cron yang
  berhenti, dan kegagalan kirim email di atas ambang kecil yang disepakati.
- Webhook Meta: alert bila verifikasi gagal berulang atau tidak ada event
  masuk padahal ada aktivitas komentar; polling 5 menit adalah cadangan,
  dan statusnya terlihat di `/v1/automations/status`.

Runbook singkat:

| Gejala | Periksa dulu | Tindakan |
|---|---|---|
| Email verify/reset tidak sampai | `emailProviderStatus`, dashboard provider (bounce/kuota), DNS SPF/DKIM | Perbaiki env/DNS; jangan klaim terkirim ke user sebelum provider menerima |
| `email_not_configured` | Env provider + `EMAIL_FROM`, `EMAIL_PROVIDER` | Pasang secret yang kurang, deploy ulang bila perlu |
| Provider 429/5xx berulang | Kuota/rate limit provider, status provider | Turunkan laju kirim, tunggu; retry adapter sudah terbatas |
| `webhook_verify_failed` | `META_WEBHOOK_VERIFY_TOKEN` vs pengaturan Meta | Samakan nilainya, verifikasi ulang dari Meta |
| `webhook_signature_failed` | `META_APP_SECRET` | Pasang secret app yang benar; jangan matikan verifikasi tanda tangan |
| Token platform tidak terbaca | `TOKEN_ENCRYPTION_KEY` berubah/hilang? | Pulihkan kunci yang sama dari password manager; bila hilang, hubungkan ulang akun |
| D1 error/penuh | Dashboard D1, ukuran database, query lambat | Backup dulu sebelum perubahan; pertimbangkan arsip data lama |
| Backup gagal | Output wrangler, izin akun Cloudflare, ruang disk | Jalankan manual saat trafik rendah; jangan abaikan kegagalan beruntun |
| Dugaan secret bocor | Log/akses terakhir | Rotasi secret terkait, cabut token platform, periksa aktivitas akun |

Setiap insiden yang menyentuh data pengguna: catat waktu, dampak, dan
tindakan di catatan operasi, dan jangan menghapus bukti log sebelum
penyebabnya jelas.

## 7. Checklist perubahan backend

- [ ] Secret baru dipasang lewat `wrangler secret put`, tidak masuk repo.
- [ ] Status boolean terverifikasi (bukan nilai secret) setelah deploy.
- [ ] Backup D1 terbaru + checksum tercatat sebelum migrasi/perubahan data.
- [ ] Email: provider terkonfigurasi, DNS lolos, kirim uji manual diterima.
- [ ] Webhook: verifikasi Meta hijau, satu event uji tercatat.
- [ ] Restore drill terakhir tidak lebih tua dari sebulan.
- [ ] Alert uptime/log/cron masih aktif setelah perubahan.


## 8. Email gratis tanpa kartu dan konfigurasi aman

Pilihan utama tetap Resend Free: 3.000 email/bulan, maks. 100/hari, tanpa
kartu, tetapi pengiriman produksi membutuhkan domain sendiri yang DNS-nya
bisa diatur untuk SPF/DKIM/DMARC. `bereskonten.pages.dev` bukan domain yang
DNS-nya kita kendalikan, jadi jangan mengarang `EMAIL_FROM` dari domain itu.
Cadangan Brevo Free: 300 email/hari, tanpa kartu, API transaksional tersedia,
tetapi akun harus disetujui Brevo dan sender/domain tetap harus diverifikasi;
email gratis dapat membawa penanda Brevo. MailerSend tidak dipilih karena
paket gratisnya meminta kartu. Cloudflare Email Sending gratis hanya untuk
alamat tujuan terverifikasi milik akun, bukan pengguna umum; kirim ke semua
pengguna membutuhkan Workers Paid.

Urutan aktivasi yang aman:

1. Siapkan domain sendiri dan arahkan DNS ke Cloudflare.
2. Buat akun Resend Free tanpa kartu, tambahkan domain, pasang record
   SPF/DKIM/DMARC persis dari dashboard Resend, tunggu status verified.
3. Buat API key khusus sending access. Pasang sebagai secret Worker
   `RESEND_API_KEY`; pasang `EMAIL_FROM` sebagai variabel/secret konfigurasi
   dengan alamat pada domain terverifikasi. Jangan tempel nilai key di repo,
   chat, screenshot, atau log.
4. Bila memakai Brevo, buat sender/domain, tunggu persetujuan, lalu pasang
   `BREVO_API_KEY` sebagai secret dan `EMAIL_FROM` yang sama terverifikasi.
   Adapter memilih Resend lebih dulu, lalu Brevo.
5. Periksa `/health/ready`: `email_configured` harus true tanpa menampilkan
   secret. Kirim uji verify/reset/invite ke alamat milik operator dan periksa
   SPF/DKIM/DMARC pass sebelum membuka pendaftaran umum.

Sampai langkah domain dan key selesai, email memang belum aktif dan halaman
auth harus tetap jujur menyatakan itu.


## 9. Monitoring, backup, dan restore drill

- `x-request-id` tersedia pada respons untuk korelasi Workers Logs.
- `GET /v1/errors/summary` scope admin memberi agregat error tanpa pesan
  mentah. Alert ambang memakai `ERROR_ALERT_THRESHOLD`,
  `ERROR_ALERT_WINDOW_MINUTES`, `ERROR_ALERT_COOLDOWN_MINUTES`, dan secret
  opsional `ERROR_ALERT_WEBHOOK_URL`.
- Backup D1 memakai `scripts/backup-d1.mjs`; restore memakai
  `scripts/restore-d1.mjs` dengan checksum dan guard target. Drill lokal
  fixture wajib lolos sebelum restore produksi dipertimbangkan.
- Restore produksi tidak otomatis dan tidak dijalankan dari cron.
