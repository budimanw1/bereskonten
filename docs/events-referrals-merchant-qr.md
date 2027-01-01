## Webhook keluar v1

Pendaftaran REST dan dashboard tetap pasif. Di Pengaturan → Webhook, pemilik memilih peristiwa per tujuan dan memasukkan kunci acak **64 karakter heksadesimal kecil** yang juga dipasang di penerima. Secret disimpan terenkripsi menggunakan `TOKEN_ENCRYPTION_KEY` dengan konteks pemilik dan ID tujuan. Jangan gunakan kunci API atau menyisipkan rahasia di URL.

Operator perlu mengisi `WEBHOOK_ALLOWED_ORIGINS` dengan origin HTTPS yang telah ditinjau, dipisahkan koma, tanpa path, slash akhir, wildcard atau port nonstandar. Kosong berarti blokir. Setiap origin mengizinkan seluruh path. Gunakan hanya domain penerima khusus dengan DNS publik yang dikendalikan pihak tepercaya. Jangan izinkan host bersama, proxy, penerus URL atau DNS yang bisa diubah pelanggan. Pemeriksaan ini tidak melakukan pinning DNS. Redirect tidak diikuti.

### Kontrak penerima

- POST JSON UTF-8 berisi `version` angka 1, `id` string unik per tujuan dan transisi, `type`, `occurred_at` ISO UTC serta `data.post_id`. Tidak ada teks, media, alamat tujuan atau metadata akun.
- `post.scheduled` termasuk impor CSV langsung. Perubahan status lain ialah `post.published`, `post.partially_published`, `post.failed`, `post.action_required` dan `post.cancelled`. Hanya pemilik post. Menyimpan status sama tidak memicu kiriman ulang. Tidak ada backfill.
- `X-BK-Timestamp` dalam detik Unix. `X-BK-Signature` adalah `v1=` disusul hex kecil HMAC-SHA256 dari byte timestamp, titik ASCII dan body mentah. Gunakan 64 karakter kunci sebagai **teks UTF-8**. Tolak timestamp di luar toleransi jam penerima. Bandingkan tanda tangan secara konstan sebelum memproses data.
- Cocokkan `Idempotency-Key` dengan `id` yang ditandatangani. Dedup secara atomik di penerima, termasuk saat respons sebelumnya hilang. Urutan pengiriman tidak dijamin. Balas 2xx dalam 5 detik.
- Trigger D1 memasukkan pekerjaan saat status berubah. Cron mengambil paling banyak enam per putaran, tiga sekaligus. Lease 60 detik, maksimal tiga klaim. Gangguan jaringan, timeout, 408, 425, 429 dan 5xx dicoba lagi paling cepat setelah 60 lalu 300 detik. Perubahan konfigurasi memindahkan antrean yang event-nya masih dilanggani ke revision baru dan hanya membatalkan yang event-nya dicabut; pencabutan tujuan dan penghapusan post membatalkan antrean terkait. Kondisi sementara seperti akun nonaktif, origin belum disetujui, atau kunci enkripsi belum tersedia menunda job (klaim dikembalikan, coba lagi 5 menit kemudian) paling lama 24 jam sejak peristiwa sebelum menjadi blocked. Permintaan yang sudah keluar tidak dapat ditarik.
- Dashboard menampilkan 50 upaya terkini. Pembersihan bertahap setelah 30 hari. Hasil HTTP tidak menjamin proses bisnis selesai. Jika eksekusi terputus sebelum pencatatan, nomor upaya bisa melompat. Tidak ada hasil sintetis. Konfigurasi yang diblokir sebelum fetch tidak dihitung sebagai upaya.

## Atribusi

`GET /v1/referrals/events` membutuhkan kunci terikat pengguna dengan akses baca. Respons `source=workspace_invites`, `pricing=unpriced`, `data` maksimal 20 entri dan `next` sebagai nilai parameter `before`. Dashboard Afiliasi menggunakan kueri yang sama. Entri `workspace.invite_accepted` menyimpan ID peristiwa, ID sumber unik, waktu penerimaan, waktu pencatatan dan status `unpriced`. Satu event per pasangan pengundang-penerima dan hanya penerimaan sejak 1 Januari 2027; undangan lama tidak di-backfill. Hanya pengundang yang dapat melihat riwayatnya. ID penerima dan email tidak dikirim.

Pencatatan setelah penerimaan dan rekonsiliasi saat dibaca mensyaratkan kecocokan undangan, anggota dan identitas berbeda. Sumber yang sudah hilang tidak direkonstruksi. Jika undangan dihapus, catatan tetap tanpa pemetaan ke pengguna. Tidak ada bukti referral pemasaran, penjualan, nilai komisi ataupun kelayakan pembayaran. Identitas ganda tanpa penanda bersama tidak dapat disimpulkan.

## QRIS merchant

Operator harus memperoleh gambar QRIS statis resmi dari penyedia serta memverifikasi nama merchant yang ditampilkan saat dipindai dan kecocokan dengan akun listener sebelum mengaktifkan. Pasang `QRIS_MERCHANT_DISPLAY_NAME` dan `QRIS_MERCHANT_QR_PNG_BASE64` bersama. Gunakan base64 PNG murni satu baris tanpa awalan data URI, maksimum aplikasi 32768 karakter dan 4096 piksel per sisi, sesuaikan juga dengan batas konfigurasi platform. Hanya gambar QR publik, tanpa data pribadi lain. Aplikasi memvalidasi struktur PNG (chunk, CRC, IHDR, IDAT, IEND) dan client mendekode gambar. Invoice tidak dibuat sama sekali bila konfigurasi QR merchant belum lengkap. Keaslian isi QR memerlukan verifikasi operator.

`GET /dashboard/billing/merchant-qr?invoice_id=…` memakai sesi pemilik, listener terkonfigurasi, invoice IDR pending, belum kedaluwarsa dan nominal konsisten. Tidak menghasilkan QR dari kode unik atau notifikasi. Nama dan gambar tidak tersedia di API daftar invoice. QR statis tetap memerlukan input nominal invoice lengkap oleh pembayar.

## Operasional

Skema tambahan dibuat sesuai pola inisialisasi D1 saat digunakan. Tabel `hook_subscriptions`, `hook_jobs` dan `hook_attempts` mengikuti skema webhook. Trigger pada posts dipasang saat aktivasi pertama. `referral_events` menolak UPDATE dan DELETE. Saat rollback aplikasi, hentikan langganan lebih dulu karena trigger D1 bertahan setelah rollback kode. Jangan menghapus tabel outbox selama trigger masih terpasang. Tidak ada perubahan jadwal cron atau pengaturan Cloudflare dalam repositori.
