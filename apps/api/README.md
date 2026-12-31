# @bereskonten/api

Tahap 1 migrasi monorepo. Entry deploy Cloudflare Worker yang live tetap
`worker/src/index.js` dengan `worker/wrangler.toml` dan D1 `bereskonten-db`.
Folder ini batas kepemilikan API dan shim kompatibilitas. Cutover entry hanya
setelah preview Worker dari path baru lolos health, MCP, cron, dan binding.
