# Workers Builds — bereskonten-api

## Satu jalur bundling

Gunakan checkout lengkap pada satu SHA. Konfigurasi kanonis `worker/wrangler.toml` memakai `main = "../apps/api/src/index.js"` relatif terhadap TOML dan `no_bundle = false`. Wrangler mengikuti impor ke tampilan dan paket bersama. Jangan arahkan ke server Node `src/server.js`, entri Pages `pages/_worker.js` atau hasil dry-run.

- Root Workers Builds yang direkomendasikan untuk proyek ini adalah `worker`. Perintah build dari sana ialah `npm --prefix .. run build:worker`.
- Jika direktori aktif adalah root repositori, padanannya `npm run build:worker`. Pilih satu saja. npm menjalankan script dari root paket sehingga jalur konfigurasi dan keluaran sama.
- Script `build:worker` di [package.json](../package.json) mem-pin Wrangler 4.177.0 hanya untuk dry-run ini (Wrangler bukan dependency dan tidak ada lockfile root). Tetap gunakan `--dry-run --config worker/wrangler.toml --outdir worker/.wrangler/build`. Jangan tambahkan `[build].command` yang memanggil Wrangler lagi. Pin ini tidak membuktikan langkah deploy/preview memakai toolchain yang sama; tetapkan perintah deploy/preview secara eksplisit dengan versi dan `--config` yang sama, atau jadikan Wrangler devDependency terkunci.
- Direktori `worker/.wrangler/build` bersifat lokal dan diabaikan Git. Tidak ada kontrak nama berkas keluaran. Jangan mengunggahnya sebagai aset statis.
- Input mencakup `worker/`, `apps/api/`, `apps/web/`, `packages/` dan `package.json`. Filter hanya `worker/` bisa melewatkan perubahan aplikasi.

## Reproduksi dan batasan

Untuk reproduksi gunakan versi Node dan npm yang sama dengan catatan build sumber. Baseline Node 22.19.0 dicatat di `worker/.node-version`. Jika runner tidak membaca berkas tersebut, operator perlu mencocokkan versi build secara eksplisit. Catat versi npm aktual. Pengaturan dashboard belum diverifikasi. Catat SHA, versi persis Node/npm/Wrangler, direktori aktif, perintah dan hasil tanpa variabel rahasia. Persyaratan engine aplikasi bukan pin runtime build. Script memakai npx sehingga memerlukan akses registry atau cache yang cocok. Repositori tidak memiliki lockfile root untuk dependensi transitif CLI. Pin langsung tidak menjamin hasil identik per byte.

Build ini hanya memeriksa bundling saat dijalankan. Jangan menambahkan token akun, secret runtime, migrasi D1 atau perintah deploy ke langkah ini. Pengaitan proyek, trigger cabang, langkah deploy dan preview dikelola terpisah di Cloudflare. Dry-run di langkah build tidak menonaktifkan langkah lain. Panduan ini tidak menyatakan pengaturan produksi telah diperiksa atau diubah.

[Referensi konfigurasi Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)

## Kontrak kandidat rilis

| Konteks | Direktori aktif | Perintah bundling setelah izin | Konfigurasi |
|---|---|---|---|
| Workers Builds | `worker/` | `npm --prefix .. run build:worker` | `worker/wrangler.toml` dari root paket |
| Reproduksi checkout | root repo | `npm run build:worker` | konfigurasi dan output yang sama |

- [ ] Catat SHA, asal branch, versi Node dari `worker/.node-version`, npm dan Wrangler aktual, manifest input, jalur output bersih dan hasil dry-run. Jangan gunakan output sebelumnya sebagai bukti.
- [ ] Periksa pemetaan Pages dan Worker di catatan rilis terpisah. Tahan bila versi UI dan API berbeda kontrak, ada perubahan binding, rute, rahasia, cron atau langkah deploy otomatis yang tidak diotorisasi.
- [ ] Pastikan script pengawas eksternal dan modul SQLite Node tidak diimpor ke Worker. Pengawas menggunakan lingkungan dan penyimpanan sendiri. Rahasia probe hanya untuk runtime setelah persetujuan, tidak diperlukan untuk bundling.
- [ ] Tahan bila versi Node, registry, CLI atau direktori aktif berbeda tanpa penjelasan. Catat deviasi dan pemiliknya di [runbook](release-verification.md). Rekaman bundling tidak membuktikan kesiapan D1, aksesibilitas atau status layanan.
