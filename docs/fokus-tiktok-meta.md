# Fokus utama BeresKonten: TikTok + Meta

Keputusan pemilik, 29 Desember 2026: fokus utama **TikTok dan Meta** — Instagram, Threads, dan Fanspage (Facebook Page). Telegram tetap didukung, tapi bukan fokus.

## Adapter yang sudah dibangun di Worker

| Platform | Jalur resmi | Yang dibutuhkan | Catatan izin |
|---|---|---|---|
| TikTok | Content Posting API, Direct Post foto (`/v2/post/publish/content/init/`) | `TIKTOK_ACCESS_TOKEN`, `media_url` publik | Belum lolos audit: terkunci `SELF_ONLY`. Setelah audit set `TIKTOK_PRIVACY_LEVEL=PUBLIC_TO_EVERYONE` |
| Instagram | Graph API: buat container `/media`, lalu `/media_publish` | `INSTAGRAM_ACCESS_TOKEN`/`META_ACCESS_TOKEN`, IG User ID di `chat_id`, `media_url` publik | Akun Professional; pengguna luar butuh Advanced Access + verifikasi bisnis |
| Threads | Threads API: `/threads`, lalu `/threads_publish` | `THREADS_ACCESS_TOKEN`, Threads User ID di `chat_id` | Pengguna luar butuh persetujuan akses |
| Fanspage | Graph API `/{page-id}/feed` atau `/photos` | `META_PAGE_ACCESS_TOKEN`, Page ID di `chat_id` | Page saja; pengguna luar butuh review |

Token disimpan sebagai secret Cloudflare, tidak pernah masuk repo atau respons API.

## Urutan menyambungkan akun sendiri (sebelum app review)

1. Buat aplikasi di Meta for Developers, tambahkan produk Instagram, Threads, dan Facebook Login.
2. Akun sendiri dijadikan admin/tester aplikasi, ambil token dan ID (Page ID, IG User ID, Threads User ID).
3. Buat aplikasi di TikTok for Developers, aktifkan Content Posting API, akun sendiri jadi target sandbox.
4. Deploy Worker, set secret, buat destination per platform, tes `POST /v1/destinations/{id}/test`.
5. Setelah alur akun sendiri stabil: ajukan Advanced Access Meta dan audit TikTok dengan video demo alur lengkap, kebijakan privasi, dan halaman penghapusan data.

Yang tidak dilakukan: login bot, cookie sesi, atau otomasi browser sebagai pengganti izin resmi. Itu risiko suspend akun.
