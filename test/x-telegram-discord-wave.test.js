import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  xConfigured, xPkcePair, xAuthUrl, xExchangeCode, xToken, xPost, xQuota,
  xCostEstimate, xPosts, xInsights,
} from '../apps/api/src/x.js';
import {
  telegramValidateBotChat, telegramPost, telegramHistory, normalizeTelegramChatId,
} from '../apps/api/src/telegram.js';
import {
  discordConfigured, discordAuthUrl, discordPost, syncDiscordDestinations,
  DISCORD_PERMISSIONS,
} from '../apps/api/src/discord.js';
import { normalizeTargetOptions, validatePostContentForDestinations } from '../apps/api/src/post-content.js';
import { normalizeConnectPlatform, CONNECT_PLATFORMS } from '../apps/api/src/connect-links.js';
import { publishingAccess } from '../apps/api/src/platform-permissions.js';
import { createAutomation, processComment, testAutomation } from '../apps/api/src/automations.js';
import { API_OPERATIONS } from '../apps/api/src/openapi.js';
import { encryptTokenValue } from '../packages/shared/src/security.js';

const KEY = Buffer.alloc(32, 7).toString('base64');
function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return { _b: [], bind(...a) { this._b = a; return this; },
        async run() { const i = db.prepare(sql).run(...this._b.map((v) => v ?? null)); return { success: true, meta: { changes: Number(i.changes) } }; },
        async first() { return db.prepare(sql).get(...this._b.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._b.map((v) => v ?? null)) }; } };
    },
    async batch(sts) { const out = []; for (const s of sts) out.push(await s.run()); return out; },
  };
  db.exec(`CREATE TABLE connections (id TEXT PRIMARY KEY, platform TEXT, open_id TEXT,
    access_token TEXT, refresh_token TEXT, scope TEXT, expires_at TEXT,
    created_at TEXT, updated_at TEXT, user_id TEXT, workspace_id TEXT, connect_link_id TEXT);
    CREATE TABLE destinations (id TEXT PRIMARY KEY, platform TEXT, name TEXT, chat_id TEXT,
    username TEXT, user_id TEXT, workspace_id TEXT, connection_id TEXT, metadata TEXT,
    created_at TEXT, updated_at TEXT);
    CREATE TABLE deliveries (id TEXT PRIMARY KEY, post_id TEXT, destination_id TEXT,
    status TEXT, provider_message_id TEXT, published_at TEXT, created_at TEXT);`);
  return { DB, _db: db, TOKEN_ENCRYPTION_KEY: KEY, ...extra };
}
async function seedConnection(env, platform, { expired = false } = {}) {
  const id = 'conn-' + platform;
  env._db.prepare('INSERT INTO connections VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(
    id, platform, 'ext1',
    await encryptTokenValue(env, 'access-lama'),
    await encryptTokenValue(env, 'refresh-lama'),
    platform === 'x' ? 'tweet.read tweet.write users.read media.write offline.access' : 'bot identify guilds',
    expired ? Date.now() - 1000 : Date.now() + 3600_000,
    '2027-01-01', '2027-01-01', 'u1', 'w1', null);
  return id;
}
function mockFetch(handler) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return handler(String(url), init, calls);
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

test('X belum dikonfigurasi bila key kosong; auth URL PKCE S256 tanpa secret', async () => {
  assert.equal(xConfigured({}), false);
  assert.throws(() => xAuthUrl({}, 'https://app.example/auth/x/callback', 's', 'c'),
    (e) => e.code === 'platform_not_configured');
  const env = { X_CLIENT_ID: 'cid', X_CLIENT_SECRET: 'jangan-bocor' };
  const pkce = await xPkcePair();
  assert.ok(pkce.verifier.length >= 43);
  const url = new URL(xAuthUrl(env, 'https://app.example/auth/x/callback', 'state1', pkce.challenge));
  assert.equal(url.origin + url.pathname, 'https://x.com/i/oauth2/authorize');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('code_challenge'), pkce.challenge);
  assert.match(url.searchParams.get('scope'), /tweet\.write/);
  assert.match(url.searchParams.get('scope'), /offline\.access/);
  assert.ok(!url.toString().includes('jangan-bocor'));
  const quota = await xQuota({}, null);
  assert.equal(quota.status, 'not_configured');
  assert.equal(quota.usage, null);
});

test('estimasi biaya X jujur: post, URL, thread per post', () => {
  assert.equal(xCostEstimate({ text: 'halo' }).estimated_total_usd, 0.015);
  assert.equal(xCostEstimate({ text: 'cek https://example.com/x' }).estimated_total_usd, 0.20);
  const thread = xCostEstimate({ text: 'satu', threadParts: [{ text: 'dua' }, { text: 'tiga example.com' }] });
  assert.equal(thread.items.length, 3);
  assert.equal(thread.estimated_total_usd, 0.23);
  assert.match(thread.note, /tidak melakukan pembayaran/);
});

test('X exchange + refresh memakai PKCE/Basic dan token tersimpan terenkripsi', async () => {
  const env = makeEnv({ X_CLIENT_ID: 'cid', X_CLIENT_SECRET: 'secret' });
  const mock = mockFetch((url, init) => {
    assert.match(url, /api\.x\.com\/2\/oauth2\/token/);
    assert.match(init.headers.authorization, /^Basic /);
    const body = new URLSearchParams(init.body);
    if (body.get('grant_type') === 'authorization_code') {
      assert.equal(body.get('code_verifier'), 'verifier1');
      return json({ access_token: 'a1', refresh_token: 'r1', expires_in: 7200, scope: 'tweet.write' });
    }
    assert.equal(body.get('refresh_token'), 'refresh-lama');
    return json({ access_token: 'access-baru', refresh_token: 'refresh-baru', expires_in: 7200, scope: 'tweet.write offline.access' });
  });
  try {
    const data = await xExchangeCode(env, 'code1', 'https://app.example/auth/x/callback', 'verifier1');
    assert.equal(data.access_token, 'a1');
    const connId = await seedConnection(env, 'x', { expired: true });
    assert.equal(await xToken(env, connId, 'u1'), 'access-baru');
    const row = env._db.prepare('SELECT * FROM connections WHERE id=?').get(connId);
    assert.match(row.access_token, /^enc:v1:/);
    assert.match(row.refresh_token, /^enc:v1:/);
    assert.ok(!JSON.stringify(row).includes('access-baru'));
    assert.ok(!JSON.stringify(row).includes('refresh-baru'));
  } finally { mock.restore(); }
});

test('X post teks/media/reply/thread memakai endpoint resmi; parsial dilaporkan', async () => {
  const env = makeEnv({ X_CLIENT_ID: 'cid' });
  const connId = await seedConnection(env, 'x');
  const dest = { id: 'd1', platform: 'x', chat_id: '42', username: 'toko', user_id: 'u1', connection_id: connId };
  let tweetSeq = 0;
  const mock = mockFetch((url, init) => {
    if (url.includes('cdn.example.com')) {
      return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg', 'content-length': '3' } });
    }
    if (url.endsWith('/2/media/upload')) return json({ data: { id: 'media1' } });
    if (url.endsWith('/2/media/metadata')) return json({ data: {} });
    if (url.endsWith('/2/tweets')) {
      tweetSeq++;
      return json({ data: { id: 'tweet' + tweetSeq } }, 201, { 'x-rate-limit-remaining': '99' });
    }
    throw new Error('url tak terduga ' + url);
  });
  try {
    const out = await xPost(env, dest, {
      media_items: [{ url: 'https://cdn.example.com/a.jpg', alt_text: 'produk' }],
      thread_parts: [{ text: 'lanjutan', media_items: [] }],
      options: { reply_to_id: '999' },
    }, 'halo', 'u1');
    assert.equal(out.provider_message_id, 'tweet1');
    assert.deepEqual(out.published_ids, ['tweet1', 'tweet2']);
    const bodies = mock.calls.filter((c) => c.url.endsWith('/2/tweets')).map((c) => JSON.parse(c.init.body));
    assert.deepEqual(bodies[0].media.media_ids, ['media1']);
    assert.equal(bodies[0].reply.in_reply_to_tweet_id, '999');
    assert.equal(bodies[1].reply.in_reply_to_tweet_id, 'tweet1');
  } finally { mock.restore(); }

  let n = 0;
  const mock2 = mockFetch((url) => {
    if (url.endsWith('/2/tweets')) {
      n++;
      return n === 1 ? json({ data: { id: 'root1' } }, 201)
        : json({ detail: 'ditolak' }, 403);
    }
    throw new Error('url tak terduga ' + url);
  });
  try {
    await assert.rejects(
      () => xPost(env, dest, { media_items: [], thread_parts: [{ text: 'x', media_items: [] }], options: {} }, 'root', 'u1'),
      (e) => e.code === 'partial_thread' && e.provider_message_id === 'root1'
        && e.published_ids.length === 1 && /tayang sebagian/.test(e.message));
  } finally { mock2.restore(); }
});

test('X history/insights/quota tidak mengarang saat usage belum dipasang', async () => {
  const env = makeEnv({ X_CLIENT_ID: 'cid' });
  const connId = await seedConnection(env, 'x');
  const dest = { id: 'd1', platform: 'x', chat_id: '42', username: 'toko', user_id: 'u1', connection_id: connId };
  const mock = mockFetch((url) => {
    if (url.includes('/users/me')) return json({ data: { id: '42', username: 'toko', name: 'Toko', public_metrics: { followers_count: 10 } } });
    if (url.includes('/users/42/tweets')) return json({ data: [{ id: 't1', text: 'halo', public_metrics: { like_count: 2, impression_count: 5 } }], meta: {} });
    throw new Error('url tak terduga ' + url);
  });
  try {
    const history = await xPosts(env, dest, {}, 'u1');
    assert.equal(history.data[0].url, 'https://x.com/toko/status/t1');
    const insights = await xInsights(env, dest, {}, 'u1');
    assert.equal(insights.profile.public_metrics.followers_count, 10);
    assert.equal(insights.recent_totals.like_count, 2);
    const quota = await xQuota(env, dest, 'u1');
    assert.equal(quota.status, 'usage_not_configured');
    assert.equal(quota.usage, null);
  } finally { mock.restore(); }
});

test('Telegram getChat/getChatMember memvalidasi channel dan menolak private/tanpa izin', async () => {
  assert.equal(normalizeTelegramChatId('https://t.me/channelku'), '@channelku');
  assert.equal(normalizeTelegramChatId('-100123'), '-100123');
  const token = '123456789:AAEtokenbotrahasia1234567890';
  let chatType = 'channel'; let canPost = true;
  const mock = mockFetch((url, init) => {
    const body = JSON.parse(init.body);
    if (url.endsWith('/getMe')) return json({ ok: true, result: { id: 777, username: 'botku' } });
    if (url.endsWith('/getChat')) return json({ ok: true, result: { id: -1001, type: chatType, title: 'Channel', username: 'channelku' } });
    if (url.endsWith('/getChatMember')) return json({ ok: true, result: { status: 'administrator', can_post_messages: canPost } });
    if (url.endsWith('/getChatMemberCount')) return json({ ok: true, result: 123 });
    throw new Error('url tak terduga ' + url + JSON.stringify(body));
  });
  try {
    const ok = await telegramValidateBotChat(token, '@channelku');
    assert.equal(ok.chat.id, -1001);
    assert.equal(ok.memberCount, 123);
    chatType = 'private';
    await assert.rejects(() => telegramValidateBotChat(token, '@channelku'), /channel atau group/);
    chatType = 'channel'; canPost = false;
    await assert.rejects(() => telegramValidateBotChat(token, '@channelku'),
      (e) => /post messages/.test(e.message) && !e.message.includes(token));
  } finally { mock.restore(); }
});

test('Telegram kirim message/photo/video/document/media group; caption panjang ditolak', async () => {
  const env = makeEnv();
  const connId = await seedConnection(env, 'telegram');
  // Ganti token koneksi dengan token bot format valid (terenkripsi).
  const botToken = '123456789:AAEtokenbotrahasia1234567890';
  env._db.prepare('UPDATE connections SET access_token=? WHERE id=?')
    .run(await encryptTokenValue(env, botToken), connId);
  const dest = { id: 'd1', platform: 'telegram', chat_id: '-1001', user_id: 'u1', connection_id: connId };
  const methods = [];
  const mock = mockFetch((url, init) => {
    const method = url.split('/').pop();
    methods.push({ method, body: JSON.parse(init.body) });
    if (method === 'sendMediaGroup') return json({ ok: true, result: [{ message_id: 5 }, { message_id: 6 }] });
    return json({ ok: true, result: { message_id: methods.length } });
  });
  try {
    await telegramPost(env, dest, { media_items: [], options: {} }, 'halo', 'u1');
    await telegramPost(env, dest, { media_items: [{ url: 'https://cdn.example.com/a.jpg' }], options: {} }, 'cap', 'u1');
    await telegramPost(env, dest, { media_items: [{ url: 'https://cdn.example.com/a.mp4' }], options: { reply_to_id: '9' } }, 'cap', 'u1');
    await telegramPost(env, dest, { media_items: [{ url: 'https://cdn.example.com/a.pdf' }], options: {} }, 'cap', 'u1');
    const album = await telegramPost(env, dest, {
      media_items: [{ url: 'https://cdn.example.com/1.jpg' }, { url: 'https://cdn.example.com/2.mp4' }],
      options: { disable_notification: true },
    }, 'album', 'u1');
    assert.deepEqual(methods.map((m) => m.method),
      ['sendMessage', 'sendPhoto', 'sendVideo', 'sendDocument', 'sendMediaGroup']);
    assert.equal(methods[2].body.reply_parameters.message_id, 9);
    assert.equal(methods[4].body.media[0].caption, 'album');
    assert.equal(album.provider_message_ids.length, 2);
    await assert.rejects(
      () => telegramPost(env, dest, { media_items: [{ url: 'https://cdn.example.com/a.jpg' }], options: {} }, 'x'.repeat(1025), 'u1'),
      /Caption media Telegram maksimal 1024/);
    assert.equal(methods.length, 5, 'caption terlalu panjang tidak boleh terkirim terpotong');
    const history = await telegramHistory(env, dest, 'u1').catch((e) => e);
    // getMe/getChat tidak dimock di sini; yang penting tidak ada history karangan.
    assert.ok(history instanceof Error || history.platform_history_available === false);
  } finally { mock.restore(); }
});

test('Discord belum dikonfigurasi bila app kosong; auth URL least-privilege', () => {
  assert.equal(discordConfigured({}), false);
  assert.throws(() => discordAuthUrl({}, 'https://app.example/auth/discord/callback', 's'),
    (e) => e.code === 'platform_not_configured');
  const env = { DISCORD_CLIENT_ID: 'cid', DISCORD_CLIENT_SECRET: 's', DISCORD_BOT_TOKEN: 'b' };
  const url = new URL(discordAuthUrl(env, 'https://app.example/auth/discord/callback', 'state1'));
  assert.equal(url.searchParams.get('scope'), 'bot identify guilds');
  const perms = BigInt(url.searchParams.get('permissions'));
  assert.equal(perms, BigInt(DISCORD_PERMISSIONS));
  assert.equal(perms & (1n << 3n), 0n, 'tidak boleh Administrator');
  assert.equal(perms & (1n << 17n), 0n, 'tidak boleh Mention Everyone');
});

test('Discord sync hanya channel yang dapat diposting bot, hint guild diverifikasi', async () => {
  const env = makeEnv({ DISCORD_CLIENT_ID: 'cid', DISCORD_CLIENT_SECRET: 's', DISCORD_BOT_TOKEN: 'bot' });
  const mock = mockFetch((url) => {
    if (url.includes('/guilds/g1/channels')) return json([
      { id: 'c1', name: 'umum', type: 0, permission_overwrites: [] },
      { id: 'c2', name: 'rahasia', type: 0, permission_overwrites: [{ id: 'g1', type: 0, allow: '0', deny: String(1 << 11) }] },
      { id: 'c3', name: 'forum', type: 15, permission_overwrites: [], available_tags: [{ id: 't1', name: 'promo' }] },
      { id: 'c4', name: 'suara', type: 2, permission_overwrites: [] },
    ]);
    if (url.includes('/guilds/g1/roles')) return json([
      { id: 'g1', permissions: String((1 << 10) | (1 << 11)) },
      { id: 'r1', permissions: String(1n << 35n) },
    ]);
    if (url.includes('/guilds/g1/members/bot1')) return json({ roles: ['r1'], user: { id: 'bot1' } });
    if (url.endsWith('/users/@me')) return json({ id: 'bot1', username: 'bereskonten' });
    if (url.includes('/guilds/g1')) return json({ id: 'g1', name: 'Komunitas', approximate_member_count: 50 });
    throw new Error('url tak terduga ' + url);
  });
  try {
    const saved = [];
    const out = await syncDiscordDestinations(env, async (_env, item) => {
      saved.push(item); return { id: 'dest-' + item.chat_id, ...item };
    }, { guildIdHint: 'g1', ownerUserId: 'u1' });
    assert.deepEqual(saved.map((d) => d.chat_id), ['c1', 'c3']);
    assert.equal(saved[1].metadata.requires_thread_name, true);
    assert.equal(out.destinations.length, 2);
  } finally { mock.restore(); }
});

test('Discord post teks/embed/media/reply/thread tanpa mention bawaan', async () => {
  const env = makeEnv({ DISCORD_CLIENT_ID: 'cid', DISCORD_CLIENT_SECRET: 's', DISCORD_BOT_TOKEN: 'bot' });
  const dest = { id: 'd1', platform: 'discord', chat_id: 'c1', user_id: 'u1', connection_id: 'x', metadata: '{"channel_type":0}' };
  const payloads = [];
  let seq = 0;
  const mock = mockFetch(async (url, init) => {
    if (url.includes('cdn.example.com')) {
      return new Response(new Uint8Array([1, 2]), { headers: { 'content-type': 'image/png' } });
    }
    if (url.endsWith('/threads')) return json({ id: 'thread1' });
    if (url.includes('/messages')) {
      seq++;
      if (init.body instanceof FormData) payloads.push(JSON.parse(init.body.get('payload_json')));
      else payloads.push(JSON.parse(init.body));
      return json({ id: 'm' + seq, channel_id: url.includes('thread1') ? 'thread1' : 'c1' });
    }
    throw new Error('url tak terduga ' + url);
  });
  try {
    const out = await discordPost(env, dest, {
      media_items: [{ url: 'https://cdn.example.com/a.png', alt_text: 'gambar' }],
      thread_parts: [{ text: 'lanjutan', media_items: [] }],
      options: { reply_to_id: 'm0', embed_title: 'Promo', embed_description: 'Detail', thread_name: 'Promo hari ini' },
    }, 'halo @everyone', 'u1');
    assert.equal(out.provider_message_id, 'm1');
    assert.deepEqual(out.published_ids, ['m1', 'm2']);
    assert.deepEqual(payloads[0].allowed_mentions, { parse: [] });
    assert.equal(payloads[0].embeds[0].title, 'Promo');
    assert.equal(payloads[0].message_reference.message_id, 'm0');
    assert.equal(payloads[0].attachments[0].description, 'gambar');
  } finally { mock.restore(); }
});

test('post-content opsi baru hanya untuk platform yang benar', () => {
  const opts = normalizeTargetOptions({
    d1: { reply_to_id: '123', embed_title: 'Judul', applied_tags: ['111'] },
    d2: { parse_mode: 'HTML', disable_notification: true, message_thread_id: 7 },
  });
  validatePostContentForDestinations({ targetOptions: { d1: opts.d1 } }, [{ id: 'd1', platform: 'discord' }]);
  validatePostContentForDestinations({ targetOptions: { d2: opts.d2 } }, [{ id: 'd2', platform: 'telegram' }]);
  assert.throws(() => validatePostContentForDestinations(
    { targetOptions: { d1: opts.d1 } }, [{ id: 'd1', platform: 'telegram' }]), /belum didukung/);
  assert.throws(() => normalizeTargetOptions({ d1: { parse_mode: 'Markdown' } }), /parse_mode/);
  assert.throws(() => validatePostContentForDestinations(
    { threadParts: [{ text: 'x'.repeat(281), media_items: [] }] }, [{ id: 'x1', platform: 'x' }]), /maksimal 280/);
  assert.throws(() => validatePostContentForDestinations(
    { mediaItems: Array.from({ length: 5 }, (_, i) => ({ url: 'https://a.example.com/' + i + '.jpg' })) },
    [{ id: 'x1', platform: 'x' }]), /maksimal 4/);
});

test('connect-links, publishing access, OpenAPI, MCP, dan UI memuat gelombang baru', () => {
  assert.equal(normalizeConnectPlatform('x'), 'x');
  assert.equal(normalizeConnectPlatform('telegram'), 'telegram');
  assert.equal(normalizeConnectPlatform('discord'), 'discord');
  assert.equal(Object.keys(CONNECT_PLATFORMS).length, 9);
  assert.equal(publishingAccess({ platform: 'x', connection_id: 'c' }, { scope: 'tweet.write', expires_at: Date.now() + 1000 }), 'check');
  assert.equal(publishingAccess({ platform: 'discord', connection_id: 'c' }, { scope: 'bot identify guilds' }), 'check');
  assert.equal(publishingAccess({ platform: 'telegram' }, null), 'unknown');
  const ids = API_OPERATIONS.map((op) => op.operationId);
  assert.equal(new Set(ids).size, ids.length);
  const paths = API_OPERATIONS.map((op) => op.method + ' ' + op.path);
  for (const p of ['post /v1/accounts/sync-x', 'get /v1/x/quota', 'post /v1/x/cost-estimate',
    'get /v1/telegram/history', 'post /v1/accounts/sync-discord', 'get /v1/discord/insights']) {
    assert.ok(paths.includes(p), p);
  }
  const index = readFileSync(new URL('../apps/api/src/index.js', import.meta.url), 'utf8');
  for (const tool of ['sync_x_account', 'x_cost_estimate', 'telegram_history', 'list_discord_channels']) {
    assert.ok(index.includes("name: '" + tool + "'"), tool);
  }
  const accounts = readFileSync(new URL('../apps/web/src/account-views.js', import.meta.url), 'utf8');
  assert.match(accounts, /value="x"/); assert.match(accounts, /value="telegram"/); assert.match(accounts, /value="discord"/);
  assert.match(accounts, /pay-per-use/);
  const compose = readFileSync(new URL('../apps/web/src/dashboard-compose.js', import.meta.url), 'utf8');
  assert.match(compose, /x:'X'/); assert.match(compose, /discord:'Discord'/);
  const client = readFileSync(new URL('../apps/web/src/dashboard-compose-client.js', import.meta.url), 'utf8');
  assert.match(client, /x:280/); assert.match(client, /discord:2000/); assert.match(client, /telegram:media\.value\.trim\(\)\?1024:4096/);
});

test('otomasi X/Discord balasan publik; Telegram ditolak jujur', async () => {
  assert.throws(() => testAutomation({ platform: 'telegram', keyword: 'LINK', dm_text: 'x', text: 'LINK' }),
    /belum didukung/);
  assert.throws(() => testAutomation({ platform: 'x', keyword: 'LINK', dm_text: 'rahasia', text: 'LINK' }),
    /satu akun\/channel/);
  const preview = testAutomation({ platform: 'discord', destination_id: 'dc1', keyword: 'LINK',
    dm_text: 'rahasia', public_reply_text: 'Cek etalase ya', text: 'LINK dong' });
  assert.equal(preview.dm_preview, null);
  assert.equal(preview.public_reply_preview, 'Cek etalase ya');

  const env = makeEnv();
  env._db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, status TEXT DEFAULT 'active');
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, colour TEXT, timezone TEXT, is_default INTEGER, created_at TEXT);`);
  env._db.prepare("INSERT INTO users VALUES ('u1','u@example.test','active')").run();
  env._db.prepare("INSERT INTO workspaces VALUES ('w1','u1','W','Biru','Asia/Jakarta',1,?)").run(new Date().toISOString());
  env._db.prepare("INSERT INTO destinations (id,platform,name,chat_id,user_id,workspace_id,created_at,updated_at) VALUES ('x1','x','X','42','u1','w1',?,?)")
    .run(new Date().toISOString(), new Date().toISOString());
  const rule = await createAutomation(env, 'u1', { workspace_id: 'w1', platform: 'x', destination_id: 'x1',
    keyword: 'LINK', dm_text: 'JANGAN PUBLIK', public_reply_text: 'Balasan publik aman' });
  assert.equal(rule.action, 'public_reply');
  let sentText = null;
  const outcomes = await processComment(env, { id: 'm1', platform: 'x', destination_id: 'x1', workspace_id: 'w1',
    post_id: 'c1', commenter_id: 'buyer', commenter_username: 'buyer', account_username: 'toko', text: 'LINK dong' },
  async (_rule, _comment, text) => { sentText = text; return { id: 'reply1' }; });
  assert.equal(outcomes[0].status, 'sent');
  assert.equal(sentText, 'Balasan publik aman');
});
