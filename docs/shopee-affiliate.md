# Shopee Affiliate di BeresKonten

BeresKonten menyimpan produk affiliate milik user/workspace dan mengubahnya
jadi draf post multi-platform. Ada dua jalur link, dan batasnya jelas:

1. **Manual (selalu jalan).** Link affiliate resmi dibuat pemilik akun di
   Shopee Affiliate, lalu ditempel sebagai `affiliate_url` produk.
   BeresKonten tidak pernah mengarang link affiliate.
2. **OpenAPI resmi (bila disetujui Shopee).** Client GraphQL ke
   `https://open-api.affiliate.shopee.co.id/graphql` memakai App ID dan
   secret milik user sendiri. Akses OpenAPI di Indonesia bisa belum dibuka
   untuk individu; bila Shopee menolak (mis. kode 10035), error diteruskan
   apa adanya dan jalur manual tetap dipakai.

## Produk affiliate

`POST /v1/shopee/products` dengan `name` dan `product_url` (wajib host
Shopee: `shopee.co.id`, `s.shopee.co.id`, `shope.ee`). Field opsional:
`price_idr`, `commission_percent`, `estimated_commission_idr` (dihitung dari
harga × persen bila kosong, tetap label estimasi), `media_url`,
`affiliate_url`, `sub_id`/`sub_ids` (maks 5, hanya huruf dan angka sesuai
aturan Shopee), `shop_name`, `notes`, `short_slug`, `workspace_id`.

Bila `affiliate_url` ada, link pendek BeresKonten (`/l/<slug>`) dibuat
otomatis dan kliknya tercatat sebelum diteruskan ke Shopee. Statistik:
`GET /v1/shopee/products/{id}/stats?days=30`. Komisi dan konversi resmi
tetap di laporan Shopee Affiliate, bukan di BeresKonten.

CRUD lengkap: `GET /v1/shopee/products` (filter `status`, `search`, paging),
`GET/PATCH/DELETE /v1/shopee/products/{id}`. Hapus produk tidak mematikan
link pendek kecuali `?delete_short_link=true`, agar tautan yang sudah
tersebar tidak mati diam-diam.

`POST /v1/shopee/products/{id}/to-post` membuat draf post: teks berisi link
pendek BeresKonten plus disclosure affiliate otomatis, `link_url` langsung
ke Shopee (untuk Pin Pinterest), `media_url` dari produk, dan
`destination_ids` multi-platform yang divalidasi kepemilikannya. Produk
tanpa `affiliate_url` ditolak dengan pesan jujur, bukan link karangan.

## Kredensial OpenAPI per user

`PUT /v1/shopee/credentials` dengan `{ app_id, secret }` dari halaman Open
API akun Shopee Affiliate user. Secret disimpan terenkripsi AES-256-GCM dan
tidak pernah dikembalikan API; `GET /v1/shopee/credentials` hanya memberi
status dan App ID tersamar. Jangan kirim secret lewat chat.

Syarat server: secret Worker `TOKEN_ENCRYPTION_KEY` (base64 32 byte acak)
harus terpasang. Tanpa itu penyimpanan secret ditolak `503` daripada
menyimpan plaintext. `DELETE /v1/shopee/credentials` menghapus kredensial.

## Operasi OpenAPI

Tanda tangan setiap permintaan:
`Authorization: SHA256 Credential={AppId}, Timestamp={unix}, Signature={sha256(AppId + Timestamp + rawPayload + Secret)}`
dengan rawPayload string JSON persis yang dikirim.

- `GET /v1/shopee/product-offers?keyword=&shop_id=&item_id=&page=&limit=`
  menjalankan `productOfferV2`.
- `POST /v1/shopee/products/import-offer` dengan `{ shop_id, item_id }`
  mengimpor offer jadi produk tersimpan (`offerLink` Shopee menjadi
  `affiliate_url`, `commissionRate` desimal diubah ke persen).
- `POST /v1/shopee/generate-short-link` dengan `{ origin_url, sub_id }`
  menjalankan `generateShortLink`; tambah `product_id` untuk langsung
  menyimpannya ke produk.
- `GET /v1/shopee/conversion-report?purchase_time_start=&purchase_time_end=`
  menjalankan `conversionReport`.

Error Shopee dipetakan jujur: 10035 akses OpenAPI belum dibuka (403, dengan
petunjuk fallback manual), 10020 signature tidak valid (401), 10030 rate
limit (429).

## MCP

Tools: `list_shopee_affiliate_products`, `create_shopee_affiliate_product`,
`update_shopee_affiliate_product`, `delete_shopee_affiliate_product`,
`shopee_affiliate_product_stats`, `shopee_affiliate_product_to_post`,
`shopee_credentials_status`, `shopee_product_offers`,
`shopee_generate_short_link`, `shopee_import_offer`,
`shopee_conversion_report`. Menyimpan secret sengaja tidak ada di MCP agar
secret tidak lewat chat; pakai endpoint REST kredensial dari perangkat
sendiri.
