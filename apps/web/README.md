# @bereskonten/web

Tahap 2 migrasi monorepo: `public-views.js`, `legal-pages.js`, dan
`meta-callback.js` sudah fisik di `src/` (path lama di `worker/src` shim).
Entry deploy Cloudflare Pages yang live tetap `pages/_worker.js` dan aset
tetap di `pages/`; jangan pindahkan aset/entry sebelum konfigurasi Pages
diganti dan diverifikasi di preview.

## Dashboard dan akun

`src/dashboard-home.js` dan `src/account-views.js` merender HTML dengan
shell dari `packages/ui/src/`. View, skrip browser dan style khusus
panel dashboard berada di direktori yang sama dengan view utama.
`src/index.js` mempertahankan ekspor default Pages dan menyediakan ekspor
bernama untuk view dashboard dan akun.

Path lama di `worker/src/` meneruskan ekspor. Handler dashboard, proses
form dan akses data tetap berada di Worker.
