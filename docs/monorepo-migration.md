# Migrasi monorepo BeresKonten

Status: cutover entry dilakukan — entry Worker fisik di apps/api/src/index.js (worker/wrangler.toml main menunjuk ke sana), entry Pages fisik di apps/web/src/pages-worker.js (pages/_worker.js shim). Shim modul lama di worker/src masih ada sampai satu deploy stabil terbukti, lalu dihapus.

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

- Setelah deploy cutover stabil: hapus shim di `worker/src` dan arahkan
  import tes ke path fisik apps/packages.
- Konfigurasi Pages di dashboard Cloudflare (output dir `pages/`) tetap;
  `pages/_worker.js` hanya shim ke apps/web.
