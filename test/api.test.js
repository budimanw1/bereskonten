import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp } from '../src/app.js';

let appServer; let telegramServer; let base; let sent = [];
const KEY = 'test-key';

before(async () => {
  telegramServer = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    sent.push({ url: req.url, body: JSON.parse(Buffer.concat(chunks).toString()) });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, result: { message_id: 42 } }));
  });
  await new Promise((r) => telegramServer.listen(0, r));
  const telegramBase = `http://127.0.0.1:${telegramServer.address().port}`;
  const app = createApp({ apiKey: KEY, telegramToken: 'test-token', telegramBase });
  appServer = app.server;
  await new Promise((r) => appServer.listen(0, r));
  base = `http://127.0.0.1:${appServer.address().port}`;
});
after(() => { appServer.close(); telegramServer.close(); });

async function api(path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}`, ...(options.headers || {}) },
  });
  return { status: res.status, body: await res.json() };
}

test('health terbuka, endpoint lain wajib kunci', async () => {
  const health = await fetch(`${base}/health`);
  assert.equal(health.status, 200);
  const noKey = await fetch(`${base}/v1/me`);
  assert.equal(noKey.status, 401);
});

test('alur penuh: destination telegram + manual, draf, publish, mark-done, insight', async () => {
  const tg = await api('/v1/destinations', { method: 'POST', body: JSON.stringify({ platform: 'telegram', name: 'Channel Promo', chat_id: '@promoku' }) });
  assert.equal(tg.status, 201);
  assert.equal(tg.body.capability, 'automatic');
  const ig = await api('/v1/destinations', { method: 'POST', body: JSON.stringify({ platform: 'instagram', name: 'IG Toko', username: 'tokoku' }) });
  assert.equal(ig.body.capability, 'action_needed');

  const post = await api('/v1/posts', {
    method: 'POST',
    headers: { 'idempotency-key': 'promo-1' },
    body: JSON.stringify({ text: 'Promo hari ini', destination_ids: [tg.body.id, ig.body.id] }),
  });
  assert.equal(post.status, 201);
  const dupe = await api('/v1/posts', {
    method: 'POST',
    headers: { 'idempotency-key': 'promo-1' },
    body: JSON.stringify({ text: 'Promo hari ini', destination_ids: [tg.body.id, ig.body.id] }),
  });
  assert.equal(dupe.body.id, post.body.id);

  const published = await api(`/v1/posts/${post.body.id}/publish-now`, { method: 'POST', body: '{}' });
  assert.equal(published.body.status, 'partially_published');
  assert.equal(sent.at(-1).body.chat_id, '@promoku');
  const manual = published.body.deliveries.find((d) => d.destination_id === ig.body.id);
  assert.equal(manual.status, 'action_required');

  const done = await api(`/v1/deliveries/${manual.id}/mark-done`, { method: 'POST', body: '{}' });
  assert.equal(done.body.status, 'published');
  const fresh = await api(`/v1/posts/${post.body.id}`);
  assert.equal(fresh.body.status, 'published');

  const insight = await api('/v1/insights/summary');
  assert.equal(insight.body.deliveries_by_platform.telegram.published, 1);
});

test('jadwal melewati kedaluwarsa ditolak', async () => {
  const dests = await api('/v1/destinations');
  const post = await api('/v1/posts', {
    method: 'POST',
    body: JSON.stringify({ text: 'Promo singkat', destination_ids: [dests.body.data[0].id], expires_at: '2026-12-30T00:00:00+07:00' }),
  });
  const scheduled = await api(`/v1/posts/${post.body.id}/schedule`, {
    method: 'POST', body: JSON.stringify({ scheduled_at: '2026-12-31T00:00:00+07:00' }),
  });
  assert.equal(scheduled.status, 400);
  assert.equal(scheduled.body.error.code, 'schedule_after_expiry');
});
