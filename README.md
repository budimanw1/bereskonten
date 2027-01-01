# BeresKonten

**Konten tayang, urusan beres.**

Penjadwal dan penerbit konten multi-platform untuk kreator affiliate, UMKM, dan freelancer Indonesia.

## Status MVP (29 Desember 2026)

- Backend REST API jalan tanpa dependensi eksternal (Node.js >= 20 saja).
- **Telegram Channel: otomatis.** Bot jadi admin channel, konten terjadwal terkirim sendiri.
- Platform lain (Instagram, TikTok, Threads, YouTube, Facebook, X, Pinterest, LinkedIn, Discord): status `action_needed` — dijadwalkan dan diingatkan, upload tetap manual sampai izin API resmi tiap platform didapat. Kami tidak menjanjikan auto-posting yang belum diizinkan platform.
- Setiap promo bisa punya masa kedaluwarsa; jadwal yang melewati kedaluwarsa ditolak, pengiriman yang telat melewati kedaluwarsa dibatalkan, bukan tetap ditayangkan.
- Pengiriman gagal dicoba lagi maksimal 3 kali. Hasil yang tidak diketahui (jaringan putus di tengah kirim) ditandai `unknown` dan tidak dikirim ulang membabi buta agar tidak dobel.

## Jalankan

```bash
cp .env.example .env   # isi BERESKONTEN_API_KEY dan TELEGRAM_BOT_TOKEN
export $(grep -v '^#' .env | xargs)
npm start              # http://localhost:3210
npm test
```

Token bot dibuat lewat [@BotFather](https://t.me/BotFather), lalu bot ditambahkan sebagai admin di channel tujuan dengan izin posting.

## Endpoint

Daftar lengkap dan contoh curl ada di [docs/api.md](docs/api.md). Ringkasnya:

| Kelompok | Endpoint |
|---|---|
| Sistem | `GET /health`, `GET /v1/openapi.json`, `GET /v1/me` |
| Tujuan | `GET/POST /v1/destinations`, `GET/DELETE /v1/destinations/{id}`, `POST /v1/destinations/{id}/test` |
| Konten | `GET/POST /v1/posts`, `GET/PATCH/DELETE /v1/posts/{id}`, `POST /v1/posts/{id}/schedule`, `POST /v1/posts/{id}/publish-now`, `POST /v1/posts/{id}/cancel` |
| Pengiriman | `GET /v1/deliveries`, `POST /v1/deliveries/{id}/retry`, `POST /v1/deliveries/{id}/mark-done` |
| Insight | `GET /v1/insights/summary` |

Semua endpoint `/v1` wajib header `Authorization: Bearer <api_key>`.

## Worker Cloudflare

Worker produksi memakai `worker/wrangler.toml` dan entri `apps/api/src/index.js`. Perintah `npm start` di atas menjalankan server Node terpisah. Lihat [konfigurasi Workers Builds](docs/workers-builds.md) untuk bundling tanpa deploy.

## Dokumen

- [Persiapan demo peninjauan platform](docs/platform-review.md)
- [Kontrak webhook dan pemulihan antrean](docs/events-referrals-merchant-qr.md)

- [Riset MVP](docs/riset-mvp.md) — pasar, kompetitor, izin platform, harga, validasi 30 hari.
- [Prompt riset](docs/prompt-riset-mvp.md)
- [API](docs/api.md)

## Auth email & pengiriman email

Daftar/masuk email + kata sandi ada di `/register` dan `/login` (selain Google).
Kata sandi disimpan sebagai hash PBKDF2-SHA256 + salt; token verifikasi email
disimpan sebagai hash SHA-256 dan kedaluwarsa 48 jam (`/verify-email#token=...`).
Akun baru dapat Pro Trial 14 hari dan wajib konfirmasi email sebelum masuk dashboard,
lalu melewati welcome wizard di `/welcome`.

Pengiriman email sungguhan memakai Resend dan baru aktif bila secret Worker
`RESEND_API_KEY` dan `EMAIL_FROM` terpasang. Selama belum terpasang, halaman
`/check-email` menyatakan jujur bahwa link belum terkirim (token tetap dibuat).
