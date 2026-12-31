# Migrasi monorepo BeresKonten

Status: selesai. Entry Worker fisik di `apps/api/src/index.js`
(`worker/wrangler.toml` main menunjuk ke sana), entry Pages fisik di
`apps/web/src/pages-worker.js`, dan shim modul lama `worker/src/*.js`
sudah dihapus. `pages/_worker.js` dipertahankan sebagai shim satu baris
karena output dir Cloudflare Pages masih `pages/`.

```text
bereskonten/
├─ apps/
│  ├─ web/src/    # public/legal/meta, dashboard/account views, Pages entry
│  └─ api/src/    # index Worker, REST/MCP/cron, seluruh domain API
├─ packages/
│  ├─ ui/src/     # design system, shell, styles, icons
│  └─ shared/src/ # security, backend-hardening
├─ pages/         # output Pages; _worker.js shim ke apps/web
├─ worker/        # wrangler.toml, schema, aset publik; tanpa shim JS
├─ docs/ test/ scripts/
└─ package.json   # workspaces apps/* + packages/*
```

Tes `test/monorepo-structure.test.js` menjaga modul fisik, ketiadaan shim
`worker/src`, dan entry Cloudflare. Import tes memakai path fisik
apps/packages.

## Peta kepemilikan

- `apps/web`: landing, auth pages, dashboard views, Pages proxy.
- `apps/api`: REST, MCP, OAuth callback, cron, D1, platform integrations.
- `packages/ui`: design tokens, shell, komponen dashboard/public.
- `packages/shared`: security, plan/quota, role, idempotency, error log.
