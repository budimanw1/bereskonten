# Pinterest × Shopee Affiliate

Status jujur: app Pinterest BeresKonten masih **Trial access pending**. Backend helper ini menyimpan draf/jadwal Pin affiliate, tetapi belum membuktikan connect OAuth atau posting live. Setelah Trial disetujui, Pin sandbox hanya terlihat pemilik; akses Standard diperlukan untuk penggunaan publik/pengguna umum.

## REST

`POST /v1/pinterest/affiliate-pins` dengan Bearer API key.

```json
{
  "title": "Smartwatch untuk aktivitas harian",
  "description": "Cek spesifikasi dan harga terbaru di Shopee.",
  "destination_id": "ID destination board Pinterest",
  "media_url": "https://contoh.id/smartwatch.jpg",
  "link_url": "https://s.shopee.co.id/xxxx",
  "alt_text": "Smartwatch hitam di pergelangan tangan",
  "scheduled_at": "2027-01-01T12:00:00+07:00"
}
```

Tanpa `scheduled_at` hasilnya draf. `scheduled_at: "queue"` atau `queue: true` memakai slot jam posting workspace berikutnya.

Validasi: destination harus board Pinterest milik user/workspace, gambar wajib HTTPS publik, link wajib HTTPS Shopee Indonesia/short link Shopee menuju produk/kampanye, judul maksimal 100 karakter, deskripsi maksimal 800 karakter, alt text maksimal 500 karakter. Disclosure `#affiliate` ditambahkan otomatis bila belum ada. Klaim absolut yang tidak terverifikasi seperti garansi 100%, pasti sembuh, termurah se-Indonesia, atau tanpa risiko ditolak.

BeresKonten tidak membuat link affiliate Shopee dan tidak menjamin komisi, klik, penjualan, atau persetujuan Pinterest. Link harus dibuat pemilik akun di Shopee Affiliate dan gambar harus punya hak pakai.

## MCP

Tool `create_pinterest_affiliate_pin` memakai field yang sama. Post umum `create_post` juga menerima `title`, `link_url`, dan `alt_text`; bila tujuan Pinterest dan ada link, link divalidasi sebagai Shopee dan disclosure ditambahkan.
