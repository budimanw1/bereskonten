# Workers Builds — bereskonten-api

## Satu jalur bundling

Gunakan checkout lengkap pada satu SHA. Konfigurasi kanonis `worker/wrangler.toml` memakai `main = "../apps/api/src/index.js"` relatif terhadap TOML dan `no_bundle = false`. Wrangler mengikuti impor ke tampilan dan paket bersama. Jangan arahkan ke server Node `src/server.js`, entri Pages `pages/_worker.js` atau hasil dry-run.

- Root Workers Builds yang direkomendasikan untuk proyek ini adalah `worker`. Perintah build dari sana ialah `npm --prefix .. run build:worker`.
- Jika direktori aktif adalah root repositori, padanannya `npm run build:worker`. Pilih satu saja. npm menjalankan script dari root paket sehingga jalur konfigurasi dan keluaran sama.
- Script `build:worker` di [package.json](../package.json) mem-pin Wrangler 4.177.0 hanya untuk dry-run ini (Wrangler bukan dependency dan tidak ada lockfile root). Tetap gunakan `--dry-run --config worker/wrangler.toml --outdir worker/.wrangler/build`. Jangan tambahkan `[build].command` yang memanggil Wrangler lagi. Pin ini tidak membuktikan langkah deploy/preview memakai toolchain yang sama; tetapkan perintah deploy/preview secara eksplisit dengan versi dan `--config` yang sama, atau jadikan Wrangler devDependency terkunci.
- Direktori `worker/.wrangler/build` bersifat lokal dan diabaikan Git. Tidak ada kontrak nama berkas keluaran. Jangan mengunggahnya sebagai aset statis.
- Input mencakup `worker/`, `apps/api/`, `apps/web/`, `packages/` dan `package.json`. Filter hanya `worker/` bisa melewatkan perubahan aplikasi.

## Reproduksi dan batasan

Untuk reproduksi gunakan versi Node dan npm yang sama dengan catatan build sumber. Baseline yang disarankan Node 22.19.0 dengan npm bawaannya, tetapi repo belum mem-pin-nya (tidak ada `.nvmrc`/`.node-version`, `package.json` hanya `>=20`); tetapkan lewat mekanisme yang didukung Workers Builds (mis. build variable `NODE_VERSION`) dan catat nilai dashboard-nya, yang saat panduan ini ditulis belum diverifikasi. Catat SHA, versi persis Node/npm/Wrangler, direktori aktif, perintah dan hasil tanpa variabel rahasia. Persyaratan engine aplikasi bukan pin runtime build. Script memakai npx sehingga memerlukan akses registry atau cache yang cocok. Repositori tidak memiliki lockfile root untuk dependensi transitif CLI. Pin langsung tidak menjamin hasil identik per byte.

Build ini hanya memeriksa bundling saat dijalankan. Jangan menambahkan token akun, secret runtime, migrasi D1 atau perintah deploy ke langkah ini. Pengaitan proyek, trigger cabang, langkah deploy dan preview dikelola terpisah di Cloudflare. Dry-run di langkah build tidak menonaktifkan langkah lain. Panduan ini tidak menyatakan pengaturan produksi telah diperiksa atau diubah.

[Referensi konfigurasi Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
