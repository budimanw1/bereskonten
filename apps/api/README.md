# @bereskonten/api

Tahap 4 migrasi monorepo: seluruh domain API sudah fisik di `src/`
(workspaces, accounts, calendar, ideas, links, automations,
connect-links, profile-prefs, media-storage, email-provider,
account-security, admin, linkedin, pinterest, shopee-affiliate,
google-auth, email-auth, qris-payments); path lama di `worker/src`
adalah shim re-export.
Entry deploy Cloudflare Worker yang live tetap `worker/src/index.js` dengan
`worker/wrangler.toml` dan D1 `bereskonten-db`. Cutover entry hanya setelah
preview Worker dari path baru lolos health, MCP, cron, dan binding.
