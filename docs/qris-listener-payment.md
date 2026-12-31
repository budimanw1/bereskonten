# Pembayaran paket QRIS via qris-listener

Dokumen ini menjelaskan integrasi pembayaran paket BeresKonten memakai
**qris-listener**: aplikasi Android NotificationListener di HP merchant
membaca notifikasi pembayaran QRIS masuk, server qris-listener
meneruskannya sebagai webhook bertanda tangan, dan BeresKonten
mencocokkan nominalnya dengan invoice yang sedang pending.

**Ini bukan payment gateway.** BeresKonten tidak memproses, menahan,
atau meneruskan uang, tidak terhubung ke bank/e-wallet, dan tidak bisa
melakukan refund, chargeback, atau settlement. Dana masuk langsung ke
rekening merchant pemilik BeresKonten; yang diotomatiskan hanya
*pencocokan nominal* dan aktivasi paket. Refund dan koreksi tetap
manual oleh pemilik merchant.

## Kenapa qris-listener (perbandingan tiga repo)

| Repo | Penilaian | Keputusan |
|---|---|---|
| `budimanw1/qris-listener` | Paling layak: ada server produksi, aplikasi Android NotificationListener, QR dinamis, webhook Standard Webhooks (`whsec_`), retry pengiriman, dan idempotency. | **Dipakai** sebagai sumber event pembayaran. |
| paylistener | Lebih sederhana (Node, kode unik 1–999, webhook `invoice.paid`), tetapi APK debug yang signature-nya berubah-ubah dan secret belum terenkripsi tambahan. | Tidak dipakai; pola kode unik + webhook-nya mirip, jadi endpoint BeresKonten tetap menerima HMAC generik sebagai fallback pengirim sejenis. |
| qris-listener-discovery | Hanya JSON alamat server untuk discovery. Bukan payment engine. | **Tidak pernah dijadikan sumber kebenaran pembayaran.** Alamat dari discovery bisa berubah atau dipalsukan; yang menentukan event sah hanyalah tanda tangan webhook dengan secret bersama. |

Konsekuensi pilihan ini di kode (`apps/api/src/qris-payments.js`):
webhook menerima **Standard Webhooks** sebagai skema utama (sesuai
qris-listener) dan **HMAC generik** sebagai fallback. Bila header
Standard Webhooks hadir, skema itu wajib valid — tidak ada fallback
diam-diam ke generik (anti-downgrade).

## Alur

1. User membuat invoice paket. BeresKonten mengalokasikan **kode unik
   1–499** yang belum dipakai invoice pending lain, sehingga nominal
   bayar = harga paket + kode unik (contoh Starter Rp9.900 + kode 123
   = Rp10.023). Invoice kedaluwarsa default 60 menit; sesudah itu kode
   bebas dipakai lagi dan pembayaran telat tidak lagi dicocokkan.
2. User membayar QRIS merchant **tepat sebesar nominal invoice**
   (QR statis merchant atau QR dinamis dari server qris-listener bila
   dikonfigurasi di sana; BeresKonten sendiri tidak membuat gambar QR
   dan tidak menyimpan payload QR merchant).
3. Notifikasi pembayaran masuk terbaca NotificationListener di HP
   merchant, server qris-listener mengirim webhook ke
   `POST /webhooks/qris-listener` dengan retry bila gagal.
4. BeresKonten memverifikasi tanda tangan + timestamp, mencatat event
   (idempotency per `event_id`), lalu mencocokkan nominal persis
   dengan invoice `pending` yang belum kedaluwarsa.
5. Cocok: invoice menjadi `paid`, `users.plan` dan
   `users.plan_expires_at` diperbarui. Paket yang sama dan masih aktif
   diperpanjang dari expiry lama; paket berbeda berlaku segera dari
   sekarang (sisa paket lama tidak ditumpuk). `plan_expires_at` yang
   sudah lewat membuat paket efektif turun ke Gratis/trial
   (`effectivePlan` dan `planForUser` menghormatinya; nilai `null`
   pada baris lama berarti tanpa expiry).
6. Tidak cocok (nominal salah, invoice kedaluwarsa, event refund,
   dsb.): event dicatat `unmatched` dengan alasannya untuk
   rekonsiliasi manual, paket tidak berubah. Pengiriman ulang event
   yang sama dicatat sebagai duplikat (`duplicate_count`) dan tidak
   diproses dua kali.

Harga mengikuti halaman billing: Starter Rp9.900, Basic Rp14.900,
Pro Rp19.900, Agency Rp99.000 per bulan; periode 1/3/6/12 bulan
dengan diskon 0/7/10/17%.

## Konfigurasi (wajib sebelum bisa dipakai)

Tanpa secret, integrasi **menolak dengan jujur**: membuat invoice
menjawab `503 qris_listener_not_configured` (agar tidak ada pembayaran
yang menggantung tanpa konfirmasi) dan webhook menjawab 503 tanpa
memproses apa pun. `GET /health/ready` menampilkan
`checks.qris_listener_configured` (boolean saja, secret tidak pernah
ditampilkan).

Langkah pemilik:

1. Jalankan server qris-listener dan aplikasi Android-nya di HP
   merchant yang menerima notifikasi QRIS. HP harus menyala, online,
   dan aplikasinya dikecualikan dari penghemat baterai.
2. Di server qris-listener, arahkan webhook ke
   `https://bereskonten.pages.dev/webhooks/qris-listener`
   (atau domain Worker `bereskonten-api.devnoca.workers.dev`).
3. Samakan secret di kedua sisi. Untuk Standard Webhooks, secret
   berbentuk `whsec_<base64>` dari qris-listener. Pasang di Worker
   sebagai secret, jangan pernah ditulis ke repo/chat:

   ```bash
   cd worker
   npx wrangler secret put QRIS_LISTENER_WEBHOOK_SECRET
   ```

   Secret minimal 16 karakter (kunci hasil dekode `whsec_` juga
   minimal 16 byte); yang lebih pendek diperlakukan sebagai belum
   dipasang. Rotasi secret berarti mengganti di kedua sisi bersamaan.
4. Deploy Worker, lalu verifikasi: `/health/ready` menunjukkan
   `qris_listener_configured: true`, dan `POST /webhooks/qris-listener`
   tanpa tanda tangan menjawab `401`, bukan 200.

## Kontrak webhook

### Standard Webhooks (utama, qris-listener)

Header `webhook-id`, `webhook-timestamp` (detik Unix), dan
`webhook-signature: v1,<base64>`. Tanda tangan adalah HMAC-SHA256
atas string `<webhook-id>.<webhook-timestamp>.<body mentah>` dengan
kunci hasil dekode base64 dari secret `whsec_...`. Timestamp di luar
toleransi ±5 menit ditolak (anti-replay); `webhook-id` menjadi
`event_id` idempotency, jadi retry qris-listener dengan id yang sama
aman.

### HMAC generik (fallback)

Header `x-qris-timestamp` (detik atau milidetik) dan
`x-qris-signature: sha256=<hex>`, HMAC-SHA256 atas
`<timestamp>.<body mentah>` dengan kunci string secret apa adanya.
`event_id` diambil dari body.

### Body

Payload asli qris-listener yang diterima:

```json
{
  "id": "evt_...",
  "type": "payment.paid",
  "livemode": true,
  "data": { "invoice": { "payable": 10023, "status": "paid" } }
}
```

Event `payment.unmatched` dari qris-listener (`data.amount`) juga
dicocokkan ke invoice BeresKonten, karena invoice BeresKonten tidak
dibuat di server listener. Bentuk generik `amount_idr` tetap diterima.

`amount_idr` juga diterima sebagai `amount`/`nominal`/`total`, berupa
angka bulat atau teks format Indonesia (`"Rp10.023"`, `"10.023,00"`);
pecahan sen dan teks bebas ditolak, tidak ditebak. Tipe event yang
mengandung `refund`, `void`, `cancel`, `fail`, `expired`, atau
`reversal` dicatat unmatched dan tidak pernah mengaktifkan paket.
Body mentah tidak disimpan (notifikasi bisa memuat nama pembayar);
yang disimpan hanya hash SHA-256-nya plus nominal, sumber, dan status
pencocokan.

Respons: `200` untuk `matched`, `unmatched`, dan `duplicate` (event
sudah tercatat; retry tidak mengubah hasil, unmatched direkonsiliasi
manual). `401` tanda tangan/timestamp tidak valid, `400` JSON/event_id
tidak valid, `413` body >64 KB, `503` secret belum dipasang, `500`
gagal internal (pengirim boleh retry dengan event_id yang sama).

## API invoice

Semua endpoint terisolasi per user: autentikasi sesi dashboard
(POST wajib CSRF same-origin) atau `Authorization: Bearer <api_key>`
dengan API key terikat user. Scope API key mengikuti aturan umum
(`read` untuk GET, `write` untuk POST).

```bash
# Buat invoice (201; 200 dengan reused:true bila invoice pending yang
# sama sudah ada; 503 bila secret listener belum dipasang)
curl -X POST https://bereskonten.pages.dev/v1/billing/qris-invoices \
  -H "Authorization: Bearer <API_KEY>" -H 'content-type: application/json' \
  -d '{"plan":"starter","months":1}'

# Daftar invoice sendiri (filter status=pending|paid|expired)
curl "https://bereskonten.pages.dev/v1/billing/qris-invoices?status=pending" \
  -H "Authorization: Bearer <API_KEY>"

# Detail satu invoice sendiri (milik user lain = 404)
curl https://bereskonten.pages.dev/v1/billing/qris-invoices/<id> \
  -H "Authorization: Bearer <API_KEY>"
```

Respons invoice berisi `amount_idr` (nominal tepat yang harus
dibayar), `unique_code`, `expires_at`, `status`, dan instruksi bayar.
Maksimal 5 invoice pending per user; pool kode unik global 499, jadi
bila semua terpakai invoice baru menjawab `409 unique_code_exhausted`
sampai sebagian kedaluwarsa.

Tool MCP yang setara: `create_qris_invoice`, `list_qris_invoices`,
`get_qris_invoice`.

## Risiko dan batas yang harus disadari

- **Notifikasi adalah sumber kebenaran yang rapuh.** Format notifikasi
  bank/e-wallet bisa berubah sewaktu-waktu dan parser bisa gagal
  membaca nominal; notifikasi bisa tertahan penghemat baterai, HP
  mati/offline, atau aplikasi ter-uninstall. Akibatnya pembayaran sah
  bisa tidak terkonfirmasi otomatis dan harus direkonsiliasi manual
  dari mutasi merchant. Sebaliknya, pembayaran lain di luar invoice
  yang nominalnya kebetulan sama persis dengan invoice pending bisa
  salah cocok — kode unik + expiry pendek memperkecil, bukan
  menghilangkan, risiko ini.
- **ToS dan ketentuan merchant.** Membaca notifikasi dan
  mengotomatiskan konfirmasi harus sesuai ketentuan bank/e-wallet dan
  penyelenggara QRIS merchant yang dipakai; sebagian penyedia
  melarang scraping/otomasi notifikasi atau mewajibkan jalur resmi
  (API merchant/payment gateway berizin) untuk penerimaan pembayaran
  usaha. Gunakan QRIS merchant resmi atas nama usaha sendiri, catat
  penerimaan untuk pembukuan/pajak, dan pindah ke gateway resmi bila
  volume atau ketentuan mengharuskannya.
- **HP merchant adalah kunci.** Siapa pun yang menguasai HP/server
  listener dan secret webhook bisa memalsukan event pembayaran.
  Kunci HP, batasi akses server qris-listener, jaga secret seperti
  kata sandi, dan rotasi bila ada dugaan bocor.
- **Tidak ada jaminan dana.** Webhook membuktikan ada notifikasi
  terbaca, bukan bukti settlement final dari penyelenggara. Sengketa,
  refund, dan pembayaran nominal salah ditangani manual oleh pemilik
  merchant; invoice kedaluwarsa yang terlanjur dibayar masuk daftar
  unmatched untuk ditindaklanjuti, bukan otomatis aktif.
- **Batas teknis saat ini.** BeresKonten tidak menampilkan gambar QR
  (user membayar QR merchant/QR dinamis dari sisi qris-listener),
  tidak ada halaman checkout/billing UI untuk alur ini, tidak ada
  notifikasi email saat paket aktif, dan belum ada uji pembayaran
  sungguhan ujung-ke-ujung dengan bank/merchant asli. Event unmatched
  baru tercatat di tabel `qris_payment_events`, belum ada halaman
  admin untuk rekonsiliasinya.
