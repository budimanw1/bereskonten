# @bereskonten/api

Tahap 3 migrasi monorepo: `pinterest-affiliate.js`, `workspaces.js`,
`workspace-members.js`, `accounts.js`, `calendar.js`, `ideas.js`,
`links.js`, dan `automations.js` sudah fisik di `src/` (path lama di
`worker/src` shim), domain API sisa menyusul bertahap.
Entry deploy Cloudflare Worker yang live tetap `worker/src/index.js` dengan
`worker/wrangler.toml` dan D1 `bereskonten-db`. Cutover entry hanya setelah
preview Worker dari path baru lolos health, MCP, cron, dan binding.
