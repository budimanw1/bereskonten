# @bereskonten/web

Migrasi monorepo selesai: view publik, legal, meta, dashboard, dan akun
fisik di `src/`. Entry Pages fisik `src/pages-worker.js`; `pages/_worker.js`
dipertahankan sebagai shim karena output dir Cloudflare masih `pages/`.

## Dashboard dan akun

`src/dashboard-home.js` dan `src/account-views.js` merender HTML dengan
shell dari `packages/ui/src/`. View, skrip browser dan style khusus
panel dashboard berada di direktori yang sama dengan view utama.
`src/index.js` mempertahankan ekspor default Pages dan menyediakan ekspor
bernama untuk view dashboard dan akun.

Handler dashboard, proses form, dan akses data tetap berada di apps/api.
