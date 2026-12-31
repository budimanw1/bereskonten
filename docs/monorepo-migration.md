# Migrasi monorepo BeresKonten

Status: tahap 1 selesai, cutover deploy belum dilakukan.

```text
bereskonten/
├─ apps/
│  ├─ web/       # shim ke pages/_worker.js (Pages live)
│  └─ api/       # shim ke worker/src/index.js (Worker live)
├─ packages/
│  ├─ ui/        # shim ui-system + shell
│  └─ shared/    # shim security + backend-hardening
├─ pages/        # entry/aset Pages live, belum dipindah
├─ worker/       # entry/modul Worker live, belum dipindah
├─ docs/ test/ brand/ scripts/
└─ package.json  # workspaces apps/* + packages/*
```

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

- Ekstrak `packages/ui` fisik dari ui-system/shell oleh pemilik UI.
- Ekstrak `packages/shared` fisik dari security/backend-hardening.
- Pisahkan modul API per domain di `apps/api/src` dengan shim lama.
- Terakhir ganti konfigurasi Cloudflare ke entry apps dan verifikasi live.
