# Tahap 2 · Navigasi aplikasi

Hanya shell Dashboard dan Pengaturan yang mengadopsi fondasi tahap 1. Konten halaman tetap memakai komponen semula. Tidak ada perubahan pada Pages, API, sesi atau rute.

## Mengubah tema

Dari folder design-system, jalankan npm ci lalu npm run build:shell. Commit perubahan sumber bersama packages/ui/src/shell-theme.generated.js. Jangan menyunting file hasil build. Worker mengimpor string CSS statis saat merender shell, tanpa Tailwind di runtime. npm run build tetap untuk preview lokal.

Gunakan tokens.css dan components.css sebagai sumber bersama. shell.css berisi penyesuaian khusus navigasi dan penghubung CSS lama. Gunakan kelas bk-ui hanya pada sidebar dan topbar. Jangan memindahkannya ke body atau pembungkus konten. Tetap gunakan satu h1 dan letakkan aksi halaman di sebelah judul.

## Perilaku

- Desktop di atas 1050px memakai sidebar tetap dengan pilihan ringkas tersimpan. Tablet dan HP memakai drawer dengan Esc, penguncian fokus, dan tombol tutup. Di bawah 40rem breadcrumb berada di baris sendiri.
- Menu utama tetap utuh di kedua mode. Sesi Developer menambahkan grup Developer. Mode tidak mengatur otorisasi.
- Breadcrumb mengikuti halaman aktif. Pengaturan menggunakan label dari menu yang sama. Tombol kembali, profil dan navigasi bawah tetap tersedia.
- Tinjau kedua mode, drawer, keyboard, zoom 200% dan judul panjang saat melakukan evaluasi visual. Jangan menggunakan data contoh pada shell produksi.
