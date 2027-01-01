# Cloudflare Workers Builds — bereskonten-api

The Worker is a vanilla ES module. Its canonical configuration lives in `worker/wrangler.toml`.
Wrangler bundles `apps/api/src/index.js` and the imported views and packages directly.
Pages uses a different entry (`pages/_worker.js`).

| Build setting | Value |
| --- | --- |
| Repository | budimanw1/bereskonten |
| Worker name | bereskonten-api |
| Project root | worker |
| Build command from that directory | `npm --prefix .. run build:worker` |
| Equivalent command from repository root | `npm run build:worker` |
| Build runtime | Node 22.19+ or Node 24 with npm |
| Dry-run output | worker/.wrangler/build/README.md only; bundle is validated, not retained |

The package script pins Wrangler and uses only dry-run bundling. No account credentials,
production secrets or deployment commands are needed for this build. Do not serve
the output as static assets. Changes outside worker/ also affect the bundle, including
apps/api, apps/web, packages and the root package.json. Avoid watch rules limited to worker/.

Workers Builds project linkage, branch triggers, preview and deployment commands are
managed separately in Cloudflare. A dry-run build step does not disable a later deploy
step in that service. This repository change does not connect a project or change those settings.
Keep the existing D1 binding, compatibility date, runtime variables and schedule.

Reference: https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
