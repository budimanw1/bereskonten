# @bereskonten/api

Migrasi monorepo selesai: seluruh domain API fisik di `src/`
(workspaces, accounts, calendar, ideas, links, automations,
connect-links, profile-prefs, media-storage, email-provider,
account-security, admin, linkedin, pinterest, shopee-affiliate,
google-auth, email-auth, qris-payments, index).
Entry deploy Cloudflare Worker live adalah `src/index.js`, dikonfigurasi
`worker/wrangler.toml` dengan D1 `bereskonten-db`.
