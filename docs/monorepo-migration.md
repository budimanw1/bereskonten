# Migrasi monorepo BeresKonten

Status: tahap 4 selesai (seluruh domain API sisa fisik di apps/api, termasuk QRIS), cutover deploy belum dilakukan.

```text
bereskonten/
├─ apps/
│  ├─ web/src/    # public-views, legal-pages, meta-callback (fisik)
│  │              # index.js shim ke pages/_worker.js (Pages live)
│  └─ api/src/    # seluruh domain API fisik: workspaces, accounts,
│                 # calendar, ideas, links, automations, connect-links,
│                 # profile-prefs, media, email, account-security, admin,
│                 # linkedin, pinterest, shopee-affiliate, auth, qris
│                 # index.js shim ke worker/src/index.js (Worker live)
├─ packages/
│  ├─ ui/src/     # ui-system, dashboard-icons/type, a11y/auth-css,
│  │              # dashboard/account styles (fisik)
│  └─ shared/src/ # security, backend-hardening (fisik)
├─ pages/        # entry/aset Pages live, belum dipindah
├─ worker/       # entry/modul Worker live; modul tahap 2 tinggal shim
├─ docs/ test/ brand/ scripts/
└─ package.json  # workspaces apps/* + packages/*
```

Modul tahap 2-4 dipindah fisik ke apps/packages; path lama di `worker/src`
menjadi re-export shim satu baris agar import lama, entry Worker, dan deploy
Cloudflare tidak berubah. Tes `test/monorepo-structure.test.js` menjaga
pasangan fisik/shim itu.

## Peta kepemilikan

- `apps/web`: landing, auth pages, dashboard views, Pages proxy.
- `apps/api`: REST, MCP, OAuth callback, cron, D1, platform integrations.
- `packages/ui`: design tokens, shell, komponen dashboard/public.
- `packages/shared`: security, plan/quota, role, idempotency, error log.

## Aturan cutover aman

1. Jangan ubah root deploy, Pages output, Worker main, nama Worker, D1, cron,
   secret, atau route pada tahap shim.
2. Pindahkan satu modul per PR, tinggalkan re-export shim di path lama.
3. Setiap PR wajib `npm test`, health, MCP tools/list, dan cek route tanpa login.
4. Cutover `apps/api` hanya setelah preview Worker path baru memakai binding
   yang sama dan cron terbukti; cutover `apps/web` hanya setelah preview Pages.
5. Hapus shim hanya setelah tidak ada import lama dan satu deploy stabil.

## Tahap berikut

- Ekstrak `packages/ui` shell/komponen dashboard oleh pemilik UI (ChatGPT);
  tahap 2 baru token/style/ikon, shell masih di `worker/src`.
- Pindahkan view web lain (dashboard-home/pages, account-views) ke
  `apps/web/src` setelah shell UI pindah.
- Terakhir ganti konfigurasi Cloudflare ke entry apps (wrangler main dan
  Pages output) dan verifikasi live; hapus shim setelah satu deploy stabil.
