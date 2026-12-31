// Migrasi monorepo: modul + entry fisik di apps/packages, path lama shim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const physical = [
  'packages/ui/src/ui-system.js',
  'packages/ui/src/dashboard-icons.js',
  'packages/ui/src/dashboard-type.js',
  'packages/ui/src/a11y-css.js',
  'packages/ui/src/auth-css.js',
  'packages/ui/src/dashboard-styles.js',
  'packages/ui/src/dashboard-page-styles.js',
  'packages/ui/src/account-styles.js',
  'packages/shared/src/security.js',
  'packages/shared/src/backend-hardening.js',
  'apps/api/src/pinterest-affiliate.js',
  'apps/web/src/public-views.js',
  'apps/web/src/legal-pages.js',
  'apps/web/src/meta-callback.js',
  'apps/api/src/workspaces.js',
  'apps/api/src/workspace-members.js',
  'apps/api/src/accounts.js',
  'apps/api/src/calendar.js',
  'apps/api/src/ideas.js',
  'apps/api/src/links.js',
  'apps/api/src/automations.js',
  'apps/api/src/connect-links.js',
  'apps/api/src/profile-prefs.js',
  'apps/api/src/media-storage.js',
  'apps/api/src/email-provider.js',
  'apps/api/src/account-security.js',
  'apps/api/src/admin.js',
  'apps/api/src/linkedin.js',
  'apps/api/src/pinterest.js',
  'apps/api/src/shopee-affiliate.js',
  'apps/api/src/google-auth.js',
  'apps/api/src/email-auth.js',
  'apps/api/src/qris-payments.js',
  'apps/api/src/brand-assets.js',
  'apps/api/src/gamis-image.js',
  'apps/web/src/dashboard-pages.js',
];

test('modul fisik tahap 2-4 ada di apps/packages dan shim lama menunjuk ke sana', () => {
  for (const path of physical) {
    assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path);
    const name = path.split('/').pop();
    const shim = readFileSync(new URL(`../worker/src/${name}`, import.meta.url), 'utf8');
    assert.match(shim, new RegExp(`export \\* from '\\.\\./\\.\\./${path.replaceAll('/', '\\/')}'`));
  }
});

test('shim lama me-re-export implementasi fisik yang sama', async () => {
  const lama = await import('../worker/src/security.js');
  const fisik = await import('../packages/shared/src/security.js');
  assert.equal(lama.sha256Hex, fisik.sha256Hex);
  const uiLama = await import('../worker/src/ui-system.js');
  const uiFisik = await import('../packages/ui/src/ui-system.js');
  assert.equal(uiLama.tokens, uiFisik.tokens);
  const accLama = await import('../worker/src/accounts.js');
  const accFisik = await import('../apps/api/src/accounts.js');
  assert.equal(accLama.ensureAccountSchema, accFisik.ensureAccountSchema);
  const web = await import('../apps/web/src/legal-pages.js');
  assert.equal(typeof web.termsPage, 'function');
});

test('cutover entry: wrangler dan Pages menunjuk entry apps', async () => {
  const wrangler = readFileSync(new URL('../worker/wrangler.toml', import.meta.url), 'utf8');
  assert.match(wrangler, /main = "..\/apps\/api\/src\/index\.js"/);
  const pagesShim = readFileSync(new URL('../pages/_worker.js', import.meta.url), 'utf8');
  assert.match(pagesShim, /apps\/web\/src\/pages-worker\.js/);
  const api = (await import('../apps/api/src/index.js')).default;
  assert.equal(typeof api.fetch, 'function');
  assert.equal(typeof api.scheduled, 'function');
  const health = await api.fetch(new Request('https://bereskonten.pages.dev/health'), {}, { waitUntil() {} });
  assert.equal(health.status, 200);
  const web = (await import('../apps/web/src/index.js')).default;
  assert.equal(typeof web.fetch, 'function');
});
