# BeresKonten UI · Tahap 1

Fondasi opt-in untuk HTML vanilla dan template server-rendered. Semua perubahan ada di folder ini. Belum terhubung ke entry point Pages atau Worker. Jangan memuat CSS ini secara global atau mengganti token lama pada tahap ini.

## Build lokal

Gunakan Node 22 dan npm dari direktori design-system.

```sh
npm ci
npm run build
python3 -m http.server 8080 --bind 127.0.0.1
```

Buka http://127.0.0.1:8080/preview.html. Gunakan npm run dev untuk kompilasi ulang saat menyunting CSS. Preview memakai data ilustrasi dan tautan bagian dokumen lokal. Tidak mengirim form, memanggil API atau menyimpan konten.

## Sumber dan aturan perubahan

- tokens.css adalah sumber nilai desain. Tailwind v4 mengekspor seluruh variabel --*-bk-* melalui @theme static. Dilarang menyalin nilai ke halaman. Perubahan palet, ukuran dan varian harus melalui PR fondasi dengan alasan serta contoh.
- components.css menyimpan pola komponen. Bungkus area yang diadopsi dengan .bk-ui. Gunakan kelas bk-* hanya dalam area ini. Jangan menimpa kelas lama seperti .nav, .primary atau .card.
- index.css menetapkan urutan layer. Preflight dan pemindaian otomatis dinonaktifkan. Tambahkan hanya utility bernama lengkap ke @source inline. Hindari penyusunan nama kelas dinamis, warna arbitrer, !important dan reset global.
- preview.html dan preview.js adalah contoh penggunaan terpisah. Pertahankan contoh saat mengubah kontrak komponen. Jangan bawa skrip demo ke produksi.

## Standar visual

| Peran | Token | Aturan |
| --- | --- | --- |
| Navigasi | navy, soft, selected, accent | Navy untuk semua mode dan Pengaturan. Teks putih, ikon lembut, pink untuk indikator aktif. |
| Konten | page, surface, ink, muted, line | Halaman abu muda, kartu putih, judul navy. Brand hanya untuk materi identitas. |
| Form | control, focus, action, hover | Border input kontras, fokus terlihat, satu aksi utama per kelompok. |
| Status | success, danger | Selalu sertai keterangan teks. |
| Tipografi | font-bk-ui dan text-bk-* | Sistem lokal. Judul halaman 24/32, bagian 16/24, isi 14/20, keterangan 13/20, badge 12/16 dalam rem. |
| Bobot | regular, medium, semibold | Isi 400, label dan aksi 500, judul dan menu aktif 600. |
| Spasi | xs, sm, md, lg, card, section | 4, 8, 12, 16, 20, 24 px pada root 16px. Pertahankan root browser dan dukung zoom 200%. |
| Sudut dan bayangan | radius-bk-control, radius-bk-card, shadow-bk-card, shadow-bk-dialog | Kontrol 6px, kartu dan dialog 8px. Bayangan ringan, tanpa bayangan pada sidebar. |

## Kontrak komponen

| Komponen | Pemakaian |
| --- | --- |
| .bk-button | Gunakan button untuk aksi, a untuk navigasi. Tambahkan .bk-button--primary untuk aksi utama. Saat menunggu, gunakan disabled, aria-busy dan teks status. |
| .bk-field + .bk-input | Label dengan for dan id unik. Hubungkan bantuan atau .bk-error lewat aria-describedby. Set aria-invalid saat gagal. Target 40px, minimal 44px pada sentuh dan input 16px di HP. |
| .bk-card | Section dengan .bk-heading. Tambahkan .bk-stack atau .bk-row untuk jarak. Jangan membuat seluruh kartu interaktif jika di dalamnya ada tombol. |
| .bk-table-wrap + .bk-table | Gunakan tabel semantik, th scope dan nama yang jelas. Beri pembungkus region bernama dan tabindex untuk gulir horizontal. Tampilkan keadaan kosong, memuat, dan gagal sesuai data asli. |
| .bk-modal | Dialog native dengan aria-labelledby, showModal(), tombol tutup dan Esc. Kembalikan fokus ke pemicu. Lebar 480px, panel bawah di bawah 640px. Masukkan teks pengguna lewat textContent. |
| .bk-sidebar | Anak langsung header, nav, footer. Hanya nav bergulir. Gunakan .bk-nav dan aria-current="page". Jangan beri overflow pada induk sticky. Gunakan navigasi HP yang dapat ditutup. |
| .bk-topbar | Judul .bk-title dan aksi kontekstual yang dapat membungkus. Pakai hanya pada halaman yang membutuhkan topbar. |

## Adopsi Cloudflare pada tahap berikutnya

Build di luar runtime. Untuk Pages salin dist/bereskonten.css ke direktori aset publik yang ditentukan saat migrasi. Untuk Worker gunakan aset CSS hasil build melalui URL stylesheet yang tersedia pada origin aplikasi. Muat hanya pada halaman yang disetujui. Jangan publikasikan folder demo, node_modules atau sumber proyek. Jangan gunakan CDN Tailwind, kompilasi per request, atau dependensi runtime baru.

Migrasi satu halaman per PR. Pertahankan route, nama field, validasi, sesi, OAuth dan handler. Perhatikan CSS lama tanpa layer karena dapat mengalahkan aturan ber-layer. Lepaskan aturan lama yang bertabrakan hanya pada halaman yang dimigrasikan. Pastikan navigasi keyboard, fokus, kontras dan pembesaran teks sebelum adopsi produksi.
