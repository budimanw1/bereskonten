// Tes adapter email dengan fetch mock saja: tidak ada email nyata,
// tidak ada jaringan keluar. Secret di sini nilai palsu khusus tes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmailTemplate,
  createEmailProvider,
  emailProviderStatus,
  parseEmailAddress,
  sendEmail,
  sendInviteEmail,
  sendResetEmail,
  sendVerifyEmail,
} from '../apps/api/src/email-provider.js';

const RESEND_ENV = {
  RESEND_API_KEY: 're_test_palsu',
  EMAIL_FROM: 'BeresKonten <no-reply@bereskonten.example>',
};
const noSleep = async () => {};

function mockFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const call = { url, init, body: JSON.parse(init.body) };
    calls.push(call);
    return handler(call, calls.length);
  };
  return { calls, fetchImpl };
}

const jsonResponse = (status, data = {}, headers = {}) => new Response(
  JSON.stringify(data),
  { status, headers: { 'content-type': 'application/json', ...headers } },
);

test('status tanpa konfigurasi jujur dan tidak membocorkan secret', () => {
  const empty = emailProviderStatus({});
  assert.equal(empty.configured, false);
  assert.equal(empty.provider, null);
  assert.deepEqual(empty.missing, ['RESEND_API_KEY', 'EMAIL_FROM']);

  const ready = emailProviderStatus(RESEND_ENV);
  assert.equal(ready.configured, true);
  assert.equal(ready.provider, 'resend');
  const serialized = JSON.stringify(ready);
  assert.ok(!serialized.includes('re_test_palsu'));
  assert.ok(!serialized.includes('no-reply@bereskonten.example'));

  // EMAIL_FROM saja tidak memilih MailChannels secara diam-diam.
  const fromOnly = emailProviderStatus({ EMAIL_FROM: RESEND_ENV.EMAIL_FROM });
  assert.equal(fromOnly.configured, false);
  assert.equal(fromOnly.provider, null);
  assert.equal(fromOnly.providers.mailchannels.configured, false);

  const off = emailProviderStatus({ ...RESEND_ENV, EMAIL_PROVIDER: 'none' });
  assert.equal(off.configured, false);
  assert.equal(off.provider, null);
});

test('parseEmailAddress menerima nama+email dan menolak header injection', () => {
  assert.deepEqual(
    parseEmailAddress('BeresKonten <No-Reply@Example.COM>'),
    { email: 'no-reply@example.com', name: 'BeresKonten' });
  assert.deepEqual(parseEmailAddress('a@b.co'), { email: 'a@b.co', name: '' });
  assert.equal(parseEmailAddress('a@b.co\r\nBcc: korban@example.com'), null);
  assert.equal(parseEmailAddress('bukan-email'), null);
  assert.equal(parseEmailAddress({ email: 'a@b.co', name: 'x\ny' }), null);
});

test('kirim Resend sukses: payload, header, dan idempotency key', async () => {
  const { calls, fetchImpl } = mockFetch(() => jsonResponse(200, { id: 'email_123' }));
  const result = await sendVerifyEmail(RESEND_ENV, {
    to: 'pengguna@example.com',
    name: 'Sari',
    link: 'https://bereskonten.example/verify-email#token=abc',
  }, { fetchImpl, sleepImpl: noSleep, idempotencyKey: 'verify/user-1' });

  assert.deepEqual(result, {
    ok: true, provider: 'resend', id: 'email_123', status: 200, attempts: 1,
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.equal(calls[0].init.headers.authorization, 'Bearer re_test_palsu');
  assert.equal(calls[0].init.headers['idempotency-key'], 'verify/user-1');
  assert.equal(calls[0].body.from, 'BeresKonten <no-reply@bereskonten.example>');
  assert.deepEqual(calls[0].body.to, ['pengguna@example.com']);
  assert.match(calls[0].body.subject, /Konfirmasi email/);
  assert.match(calls[0].body.text, /berlaku 48 jam/);
  assert.match(calls[0].body.html, /verify-email#token=abc/);
  assert.deepEqual(calls[0].body.tags, [{ name: 'kind', value: 'verify' }]);
});

test('belum terkonfigurasi: tidak memanggil fetch, tidak pura-pura terkirim', async () => {
  const { calls, fetchImpl } = mockFetch(() => jsonResponse(200, { id: 'x' }));
  const result = await sendEmail({}, {
    to: 'pengguna@example.com', subject: 'Halo', text: 'Isi',
  }, { fetchImpl, sleepImpl: noSleep });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'email_not_configured');
  assert.equal(result.attempts, 0);
  assert.equal(calls.length, 0);
});

test('input tidak valid ditolak sebelum fetch', async () => {
  const { calls, fetchImpl } = mockFetch(() => jsonResponse(200, { id: 'x' }));
  for (const message of [
    { to: 'bukan-email', subject: 'Halo', text: 'Isi' },
    { to: 'a@b.co', subject: 'Halo\r\nBcc: x@y.co', text: 'Isi' },
    { to: 'a@b.co', subject: 'Halo', text: '', html: '' },
  ]) {
    const result = await sendEmail(RESEND_ENV, message, { fetchImpl, sleepImpl: noSleep });
    assert.equal(result.ok, false);
    assert.equal(result.code, 'invalid_message');
    assert.equal(result.attempts, 0);
  }
  assert.equal(calls.length, 0);
});

test('retry terbatas untuk 5xx dengan idempotency key yang sama', async () => {
  const { calls, fetchImpl } = mockFetch((call, n) => (
    n < 3 ? jsonResponse(503, { message: 'sibuk' }) : jsonResponse(200, { id: 'email_9' })
  ));
  const delays = [];
  const result = await sendEmail(RESEND_ENV, {
    to: 'a@b.co', subject: 'Halo', text: 'Isi',
  }, {
    fetchImpl,
    sleepImpl: async (ms) => { delays.push(ms); },
    randomImpl: () => 1,
    idempotencyKey: 'tetap-sama',
  });
  assert.equal(result.ok, true);
  assert.equal(result.attempts, 3);
  assert.equal(calls.length, 3);
  assert.ok(calls.every((c) => c.init.headers['idempotency-key'] === 'tetap-sama'));
  assert.deepEqual(delays, [250, 500]);
});

test('HTTP 4xx tidak di-retry dan body error provider tidak diteruskan', async () => {
  const { calls, fetchImpl } = mockFetch(() => jsonResponse(422, {
    message: 'echo rahasia re_test_palsu',
  }));
  const result = await sendEmail(RESEND_ENV, {
    to: 'a@b.co', subject: 'Halo', text: 'Isi',
  }, { fetchImpl, sleepImpl: noSleep });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'provider_rejected');
  assert.equal(result.status, 422);
  assert.equal(result.retryable, false);
  assert.equal(result.attempts, 1);
  assert.equal(calls.length, 1);
  assert.ok(!JSON.stringify(result).includes('re_test_palsu'));
});

test('429 menghormati Retry-After yang dibatasi, lalu menyerah setelah batas', async () => {
  const { calls, fetchImpl } = mockFetch(() => jsonResponse(
    429, {}, { 'retry-after': '60' }));
  const delays = [];
  const result = await sendEmail(RESEND_ENV, {
    to: 'a@b.co', subject: 'Halo', text: 'Isi',
  }, {
    fetchImpl,
    sleepImpl: async (ms) => { delays.push(ms); },
    maxAttempts: 99, // tetap dibatasi adapter
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'provider_rate_limited');
  assert.equal(result.attempts, 3);
  assert.equal(calls.length, 3);
  assert.deepEqual(delays, [5000, 5000]);
});

test('timeout per percobaan dibatalkan dan di-retry terbatas', async () => {
  let attempts = 0;
  const fetchImpl = (url, init) => new Promise((resolve, reject) => {
    attempts++;
    init.signal.addEventListener('abort', () => {
      reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    });
  });
  const result = await sendEmail(RESEND_ENV, {
    to: 'a@b.co', subject: 'Halo', text: 'Isi',
  }, { fetchImpl, sleepImpl: noSleep, timeoutMs: 100, maxAttempts: 2 });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'provider_timeout');
  assert.equal(result.attempts, 2);
  assert.equal(attempts, 2);
});

test('MailChannels hanya eksplisit, payload personalizations + DKIM', async () => {
  const env = {
    EMAIL_PROVIDER: 'mailchannels',
    MAILCHANNELS_API_KEY: 'mc_test_palsu',
    EMAIL_FROM: 'BeresKonten <no-reply@bereskonten.example>',
    MAILCHANNELS_DKIM_DOMAIN: 'bereskonten.example',
    MAILCHANNELS_DKIM_SELECTOR: 'mcdkim',
    MAILCHANNELS_DKIM_PRIVATE_KEY: 'kunci-dkim-palsu',
  };
  assert.equal(emailProviderStatus(env).configured, true);
  assert.ok(!JSON.stringify(emailProviderStatus(env)).includes('kunci-dkim-palsu'));

  // Trio DKIM tidak lengkap = belum terkonfigurasi.
  const partial = emailProviderStatus({ ...env, MAILCHANNELS_DKIM_PRIVATE_KEY: '' });
  assert.equal(partial.configured, false);
  assert.deepEqual(partial.missing, ['MAILCHANNELS_DKIM_PRIVATE_KEY']);

  const { calls, fetchImpl } = mockFetch(() => jsonResponse(202, {}));
  const result = await sendResetEmail(env, {
    to: { email: 'sari@example.com', name: 'Sari' },
    name: 'Sari',
    link: 'https://bereskonten.example/reset-password#token=xyz',
  }, { fetchImpl, sleepImpl: noSleep });
  assert.equal(result.ok, true);
  assert.equal(result.provider, 'mailchannels');
  assert.equal(calls[0].url, 'https://api.mailchannels.net/tx/v1/send');
  assert.equal(calls[0].init.headers['x-api-key'], 'mc_test_palsu');
  assert.deepEqual(calls[0].body.personalizations[0].to,
    [{ email: 'sari@example.com', name: 'Sari' }]);
  assert.deepEqual(calls[0].body.from,
    { email: 'no-reply@bereskonten.example', name: 'BeresKonten' });
  assert.equal(calls[0].body.dkim_domain, 'bereskonten.example');
  assert.equal(calls[0].body.dkim_selector, 'mcdkim');
  assert.match(calls[0].body.content[0].value, /berlaku 60 menit/);
});

test('webhook generik: kontrak JSON, Bearer secret, https wajib', async () => {
  const env = {
    EMAIL_FROM: 'no-reply@bereskonten.example',
    EMAIL_WEBHOOK_URL: 'https://email.internal.example/send',
    EMAIL_WEBHOOK_SECRET: 'webhook_test_palsu',
  };
  const status = emailProviderStatus(env);
  assert.equal(status.provider, 'webhook');
  assert.equal(status.configured, true);
  assert.ok(!JSON.stringify(status).includes('webhook_test_palsu'));
  assert.ok(!JSON.stringify(status).includes('email.internal.example'));

  const { calls, fetchImpl } = mockFetch(() => jsonResponse(200, { message_id: 'wh_1' }));
  const result = await sendInviteEmail(env, {
    to: 'anggota@example.com',
    email: 'anggota@example.com',
    workspaceName: 'Toko Sari',
    inviterName: 'Sari',
    link: 'https://bereskonten.example/invite/abc',
  }, { fetchImpl, sleepImpl: noSleep, idempotencyKey: 'invite/1' });
  assert.equal(result.ok, true);
  assert.equal(result.id, 'wh_1');
  assert.equal(calls[0].init.headers.authorization, 'Bearer webhook_test_palsu');
  assert.equal(calls[0].body.type, 'email.send');
  assert.equal(calls[0].body.idempotency_key, 'invite/1');
  assert.match(calls[0].body.subject, /Toko Sari/);
  assert.match(calls[0].body.text, /berlaku 7 hari/);

  // URL http non-localhost tidak dianggap terkonfigurasi.
  const insecure = emailProviderStatus({
    EMAIL_FROM: env.EMAIL_FROM,
    EMAIL_WEBHOOK_URL: 'http://email.internal.example/send',
  });
  assert.equal(insecure.configured, false);
  assert.equal(insecure.providers.webhook.configured, false);
});

test('prioritas auto: Resend di atas webhook', () => {
  const status = emailProviderStatus({
    ...RESEND_ENV,
    EMAIL_WEBHOOK_URL: 'https://email.internal.example/send',
  });
  assert.equal(status.provider, 'resend');
});

test('template meng-escape HTML dan menolak tautan non-https', () => {
  const invite = buildEmailTemplate('invite', {
    workspaceName: '<script>alert(1)</script>',
    inviterName: 'Sari & Budi',
    email: 'a@b.co',
    link: 'https://bereskonten.example/invite/abc',
  });
  assert.ok(!invite.html.includes('<script>alert(1)</script>'));
  assert.match(invite.html, /&lt;script&gt;/);
  assert.match(invite.html, /Sari &amp; Budi/);

  assert.throws(
    () => buildEmailTemplate('verify', { link: 'http://jahat.example/verify' }),
    (err) => err.code === 'invalid_link');
  assert.throws(
    () => buildEmailTemplate('tidak-ada', {}),
    (err) => err.code === 'unknown_template');
});

test('createEmailProvider membungkus status dan kirim', async () => {
  const { calls, fetchImpl } = mockFetch(() => jsonResponse(200, { id: 'email_7' }));
  const provider = createEmailProvider(RESEND_ENV, { fetchImpl, sleepImpl: noSleep });
  assert.equal(provider.status().configured, true);
  const result = await provider.send({ to: 'a@b.co', subject: 'Halo', text: 'Isi' });
  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);
});
