# @bereskonten/web

Tahap 2 migrasi monorepo: `public-views.js`, `legal-pages.js`, dan
`meta-callback.js` sudah fisik di `src/` (path lama di `worker/src` shim).
Entry deploy Cloudflare Pages yang live tetap `pages/_worker.js` dan aset
tetap di `pages/`; jangan pindahkan aset/entry sebelum konfigurasi Pages
diganti dan diverifikasi di preview.
