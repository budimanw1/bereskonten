import test from 'node:test';
import assert from 'node:assert/strict';
import { emailProviderStatus, sendEmail } from '../apps/api/src/email-provider.js';
import { corsPreflight, withSecurityHeaders } from '../apps/api/src/http-security.js';
import { permissionForRoute } from '../apps/api/src/route-permissions.js';
import { normalizeTrialEmail, isDisposableEmail, claimTrial } from '../apps/api/src/trial-guard.js';
import { canWorkspaceRole } from '../packages/shared/src/backend-hardening.js';

test('Brevo dipilih setelah Resend dan payload API benar', async () => {
  const env = { BREVO_API_KEY: 'xkeysib-test', EMAIL_FROM: 'BeresKonten <no-reply@example.com>' };
  assert.equal(emailProviderStatus(env).provider, 'brevo');
  let seen;
  const result = await sendEmail(env, { to: 'user@example.com', subject: 'Halo', text: 'Isi' }, {
    fetchImpl: async (url, init) => {
      seen = { url, init, body: JSON.parse(init.body) };
      return Response.json({ messageId: 'msg-1' });
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(seen.init.headers['api-key'], 'xkeysib-test');
  assert.equal(seen.body.sender.email, 'no-reply@example.com');
  assert.equal(seen.body.textContent, 'Isi');
});

test('CSP HSTS dan CORS hanya origin diizinkan', async () => {
  const req = new Request('https://bereskonten.pages.dev/health', {
    headers: { origin: 'https://bereskonten.pages.dev' },
  });
  const res = withSecurityHeaders(req, Response.json({ ok: true }), {});
  assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(res.headers.get('strict-transport-security'), /max-age=31536000/);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://bereskonten.pages.dev');
  const bad = new Request('https://bereskonten.pages.dev/v1/me', {
    method: 'OPTIONS', headers: { origin: 'https://evil.example' },
  });
  assert.equal(corsPreflight(bad, {}).status, 403);
});

test('pemetaan role route membatasi member', () => {
  assert.equal(permissionForRoute('DELETE', '/v1/posts/abc'), 'posts:delete');
  assert.equal(canWorkspaceRole('member', 'posts:delete'), false);
  assert.equal(canWorkspaceRole('member', 'posts:create'), true);
  assert.equal(permissionForRoute('POST', '/v1/billing/qris-invoices'), 'billing:manage');
  assert.equal(canWorkspaceRole('admin', 'billing:manage'), false);
  assert.equal(permissionForRoute('POST', '/v1/automations'), 'automations:manage');
  assert.equal(canWorkspaceRole('member', 'automations:manage'), false);
});

test('normalisasi trial email dan disposable', () => {
  assert.equal(normalizeTrialEmail('Budi.Man+promo@googlemail.com'), 'budiman@gmail.com');
  assert.equal(isDisposableEmail('x@mailinator.com'), true);
});

function fakeDb() {
  const rows = new Map();
  return {
    rows,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() {
              if (sql.includes('COUNT(*)')) {
                const prefix = String(args[0]).replace('%', '');
                return { n: [...rows.keys()].filter((k) => k.startsWith(prefix)).length };
              }
              const row = rows.get(args[0]);
              return row ? { user_id: row.user_id } : null;
            },
            async run() {
              if (sql.startsWith('INSERT OR IGNORE INTO trial_claims')) {
                if (!rows.has(args[0])) rows.set(args[0], { user_id: args[1], kind: args[2] });
              }
              return { meta: { changes: 1 } };
            },
          };
        },
        async run() { return { meta: { changes: 1 } }; },
      };
    },
  };
}

test('trial hanya sekali per email ternormalisasi', async () => {
  const env = { DB: fakeDb() };
  const first = await claimTrial(env, { userId: 'u1', email: 'budi.man@gmail.com', ip: '1.2.3.4' });
  const second = await claimTrial(env, { userId: 'u2', email: 'budiman+lagi@gmail.com', ip: '5.6.7.8' });
  assert.ok(first);
  assert.equal(second, null);
  assert.equal(await claimTrial(env, { userId: 'u3', email: 'x@yopmail.com' }), null);
});
