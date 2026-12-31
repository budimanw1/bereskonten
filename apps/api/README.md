# @bereskonten/api

Tahap 2 migrasi monorepo: `pinterest-affiliate.js` sudah fisik di `src/`
(path lama di `worker/src` shim), domain API lain menyusul satu per PR.
Entry deploy Cloudflare Worker yang live tetap `worker/src/index.js` dengan
`worker/wrangler.toml` dan D1 `bereskonten-db`. Cutover entry hanya setelah
preview Worker dari path baru lolos health, MCP, cron, dan binding.
