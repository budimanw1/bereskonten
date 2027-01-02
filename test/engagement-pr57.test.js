// Regresi tahap komentar & inbox terpadu (PR #57) + pesan callback OAuth
// spesifik. State lokal hanya dari upsert sinkronisasi; aksi platform
// dimock lewat callback, tidak ada aksi publik sungguhan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  resetEngagementSchemaForTest, upsertComments, upsertConversations,
  listComments, commentCounts, getComment, updateComment, resolveComments,
  resolveAllComments, replyToComment, moderateComment, syncEngagement,
  lastEngagementSync, listConversations, updateConversation,
  resolveConversations, listMessages, sendDm, retryDm, getDmAttachment,
  listSavedReplies, createSavedReply, updateSavedReply, deleteSavedReply,
} from '../apps/api/src/engagement.js';
import { buildOpenApi, API_OPERATIONS } from '../apps/api/src/openapi.js';
import { permissionForRoute, RESOURCE_TABLES } from '../apps/api/src/route-permissions.js';

const worker = (await import('../apps/api/src/index.js')).default;

function makeEnv() {
  resetEngagementSchemaForTest();
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return {
        _b: [], bind(...a) { this._b = a; return this; },
        async run() {
          const i = db.prepare(sql).run(...this._b.map((v) => v ?? null));
          return { success: true, meta: { changes: Number(i.changes) } };
        },
        async first() { return db.prepare(sql).get(...this._b.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._b.map((v) => v ?? null)) }; },
      };
    },
    async batch(sts) {
      const out = []; db.exec('BEGIN');
      try { for (const s of sts) out.push(await s.run()); db.exec('COMMIT'); }
      catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
      return out;
    },
  };
  return { DB, _db: db };
}

const dest = { id: 'dest-fb', platform: 'facebook', user_id: 'user-1', workspace_id: 'ws-1', chat_id: 'page-1', username: 'page' };
const dest2 = { id: 'dest-ig', platform: 'instagram', user_id: 'user-2', workspace_id: 'ws-2', chat_id: 'ig-1', username: 'ig' };
const args = { userId: 'user-1', workspaceIds: ['ws-1'] };

test('upsert komentar idempoten, status lokal tidak ditimpa sync, isolasi user', async () => {
  const env = makeEnv();
  const rows = [
    { platform_comment_id: 'c1', platform_post_id: 'p1', author_name: 'Ani', text: 'halo', platform_created_at: '2027-01-02T01:00:00Z' },
    { platform_comment_id: 'c2', platform_post_id: 'p1', author_name: 'Budi', text: 'harga?', platform_created_at: '2027-01-02T02:00:00Z', has_own_reply: true },
  ];
  assert.deepEqual(await upsertComments(env, { userId: 'user-1', destination: dest, rows }),
    { inserted: 2, updated: 0 });
  assert.deepEqual(await upsertComments(env, { userId: 'user-1', destination: dest, rows }),
    { inserted: 0, updated: 2 });
  const page = await listComments(env, { ...args, query: {} });
  assert.equal(page.data.length, 2);
  assert.equal(page.data[0].platform_comment_id, 'c2');
  assert.equal(page.data[0].reply_status, 'replied');
  const counts = await commentCounts(env, args);
  assert.equal(counts.open, 1); assert.equal(counts.total, 2);
  const c1 = page.data.find((c) => c.platform_comment_id === 'c1');
  await updateComment(env, { ...args, id: c1.id, body: { reply_status: 'ignored' } });
  await upsertComments(env, { userId: 'user-1', destination: dest, rows });
  assert.equal((await getComment(env, { ...args, id: c1.id })).reply_status, 'ignored');
  await assert.rejects(getComment(env, { userId: 'user-2', workspaceIds: ['ws-2'], id: c1.id }),
    /tidak ditemukan/);
  await assert.rejects(updateComment(env, { ...args, id: c1.id, body: { reply_status: 'done' } }),
    /reply_status/);
});

test('resolve terpilih dan resolve-all hanya menyentuh milik pemanggil', async () => {
  const env = makeEnv();
  await upsertComments(env, { userId: 'user-1', destination: dest, rows: [
    { platform_comment_id: 'a' }, { platform_comment_id: 'b' }, { platform_comment_id: 'c' }] });
  await upsertComments(env, { userId: 'user-2', destination: dest2, rows: [
    { platform_comment_id: 'x' }] });
  const page = await listComments(env, { ...args, query: {} });
  const ids = page.data.map((c) => c.id);
  assert.equal((await resolveComments(env, { ...args, body: { comment_ids: [ids[0]] } })).resolved, 1);
  assert.equal((await resolveAllComments(env, { ...args, body: {} })).resolved, 2);
  assert.equal((await commentCounts(env, args)).open, 0);
  assert.equal((await commentCounts(env, { userId: 'user-2', workspaceIds: ['ws-2'] })).open, 1);
  await assert.rejects(resolveComments(env, { ...args, body: { comment_ids: [] } }), /comment_ids/);
});

test('reply/hide/like hanya mengubah state setelah platform mengonfirmasi', async () => {
  const env = makeEnv();
  await upsertComments(env, { userId: 'user-1', destination: dest, rows: [
    { platform_comment_id: 'c1', text: 'halo' }] });
  const [comment] = (await listComments(env, { ...args, query: {} })).data;
  await assert.rejects(replyToComment(env, { ...args, id: comment.id, body: { text: 'siap' },
    action: async () => { throw Object.assign(new Error('izin kurang'), { code: 'needs_reauth', status: 403 }); } }),
    /izin kurang/);
  assert.equal((await getComment(env, { ...args, id: comment.id })).reply_status, 'unreplied');
  const replied = await replyToComment(env, { ...args, id: comment.id, body: { text: 'siap' },
    action: async () => ({ id: 'r1' }) });
  assert.equal(replied.comment.reply_status, 'replied');
  const hidden = await moderateComment(env, { ...args, id: comment.id, kind: 'hide', value: true,
    action: async () => ({ success: true }) });
  assert.equal(hidden.comment.hidden, true);
  const liked = await moderateComment(env, { ...args, id: comment.id, kind: 'like', value: false,
    action: async () => ({ success: true }) });
  assert.equal(liked.comment.liked, false);
});

test('sync mencatat status dan error per destination secara jujur', async () => {
  const env = makeEnv();
  const result = await syncEngagement(env, {
    userId: 'user-1', kind: 'comments', upsert: upsertComments,
    sources: [
      { destination: dest, load: async () => [{ platform_comment_id: 'c1' }] },
      { destination: { id: 'd-tt', platform: 'tiktok' },
        load: async () => { throw Object.assign(new Error('belum didukung'), { code: 'platform_not_supported' }); } },
    ],
  });
  assert.equal(result.status, 'done');
  assert.equal(result.inserted, 1);
  assert.equal(result.errors.length, 1);
  const last = await lastEngagementSync(env, { userId: 'user-1', kind: 'comments' });
  assert.equal(last.status, 'done');
  assert.equal(last.result.errors[0].code, 'platform_not_supported');
});

test('percakapan: upsert, reopen oleh pesan masuk baru, read/resolve, pesan', async () => {
  const env = makeEnv();
  const row = {
    platform_conversation_id: 'conv1', contact_platform_id: 'psid-1', contact_name: 'Ani',
    platform_updated_at: '2027-01-02T01:00:00Z', last_message_at: '2027-01-02T01:00:00Z',
    messages: [{ platform_message_id: 'm1', direction: 'in', text: 'halo',
      sender_platform_id: 'psid-1', platform_created_at: '2027-01-02T01:00:00Z',
      attachments: [{ type: 'image/jpeg', url: 'https://scontent.xx.fbcdn.net/a.jpg' }] }],
  };
  await upsertConversations(env, { userId: 'user-1', destination: dest, rows: [row] });
  await upsertConversations(env, { userId: 'user-1', destination: dest, rows: [row] });
  let page = await listConversations(env, { ...args, query: {} });
  assert.equal(page.data.length, 1);
  assert.equal(page.counts.unread, 1);
  const conv = page.data[0];
  const msgs = await listMessages(env, { ...args, conversationId: conv.id, query: {} });
  assert.equal(msgs.data.length, 1);
  assert.equal(msgs.data[0].attachments[0].download_path,
    `/v1/inbox/messages/${msgs.data[0].id}/attachments/0`);
  const att = await getDmAttachment(env, { ...args, messageId: msgs.data[0].id, index: 0 });
  assert.match(att.url, /fbcdn\.net/);
  await updateConversation(env, { ...args, id: conv.id, body: { status: 'done', read: true } });
  page = await listConversations(env, { ...args, query: {} });
  assert.equal(page.data[0].status, 'done'); assert.equal(page.data[0].read, true);
  // Pesan masuk lebih baru membuka lagi dan menandai belum dibaca.
  await upsertConversations(env, { userId: 'user-1', destination: dest, rows: [{
    ...row, last_message_at: '2027-01-02T03:00:00Z',
    messages: [...row.messages, { platform_message_id: 'm2', direction: 'in', text: 'kak?',
      sender_platform_id: 'psid-1', platform_created_at: '2027-01-02T03:00:00Z' }],
  }] });
  page = await listConversations(env, { ...args, query: {} });
  assert.equal(page.data[0].status, 'open'); assert.equal(page.data[0].read, false);
  assert.equal((await resolveConversations(env, { ...args, body: { conversation_ids: [conv.id] } })).resolved, 1);
  await assert.rejects(updateConversation(env, { ...args, id: conv.id, body: { read: false } }), /read/);
});

test('kirim DM idempoten, gagal bisa retry, unknown tidak bisa retry', async () => {
  const env = makeEnv();
  await upsertConversations(env, { userId: 'user-1', destination: dest, rows: [{
    platform_conversation_id: 'conv1', contact_platform_id: 'psid-1', messages: [] }] });
  const [conv] = (await listConversations(env, { ...args, query: {} })).data;
  let calls = 0;
  const ok = async () => { calls++; return { message_id: 'pm1' }; };
  const sent = await sendDm(env, { ...args, conversationId: conv.id,
    body: { text: 'siap kak' }, idempotencyKey: 'k1', action: ok });
  assert.equal(sent.data[0].status, 'sent');
  const replay = await sendDm(env, { ...args, conversationId: conv.id,
    body: { text: 'siap kak' }, idempotencyKey: 'k1', action: ok });
  assert.equal(replay.idempotent_replay, true); assert.equal(calls, 1);
  await assert.rejects(sendDm(env, { ...args, conversationId: conv.id,
    body: { text: 'beda' }, idempotencyKey: 'k1', action: ok }), /Idempotency-Key/);
  // Gagal jelas -> failed -> retry sukses.
  await assert.rejects(sendDm(env, { ...args, conversationId: conv.id, body: { text: 'kedua' },
    action: async () => { throw Object.assign(new Error('jendela 24 jam lewat'), { code: 'failed', status: 400 }); } }),
    (err) => err.message_row?.status === 'failed');
  const failed = (await listMessages(env, { ...args, conversationId: conv.id, query: {} }))
    .data.find((m) => m.status === 'failed');
  const retried = await retryDm(env, { ...args, messageId: failed.id, action: ok });
  assert.equal(retried.data[0].status, 'sent');
  // Hasil tidak jelas -> unknown, retry ditolak.
  await assert.rejects(sendDm(env, { ...args, conversationId: conv.id, body: { text: 'ketiga' },
    action: async () => { throw Object.assign(new Error('timeout'), { code: 'unknown' }); } }),
    (err) => err.message_row?.status === 'unknown');
  const unknown = (await listMessages(env, { ...args, conversationId: conv.id, query: {} }))
    .data.find((m) => m.status === 'unknown');
  await assert.rejects(retryDm(env, { ...args, messageId: unknown.id, action: ok }), /unknown/);
});

test('saved replies CRUD dan isolasi pemilik', async () => {
  const env = makeEnv();
  const created = await createSavedReply(env, { userId: 'user-1', body: { title: 'Salam', text: 'Halo kak' } });
  assert.equal((await listSavedReplies(env, { userId: 'user-1' })).data.length, 1);
  assert.equal((await listSavedReplies(env, { userId: 'user-2' })).data.length, 0);
  const updated = await updateSavedReply(env, { userId: 'user-1', id: created.id,
    body: { title: 'Salam 2', text: 'Halo kak, siap dibantu' } });
  assert.equal(updated.title, 'Salam 2');
  await assert.rejects(deleteSavedReply(env, { userId: 'user-2', id: created.id }), /tidak ditemukan/);
  assert.equal((await deleteSavedReply(env, { userId: 'user-1', id: created.id })).ok, true);
  await assert.rejects(createSavedReply(env, { userId: 'user-1', body: { title: '', text: 'x' } }), /title/);
});

test('OpenAPI memuat operasi engagement dan izin route benar', () => {
  const ids = API_OPERATIONS.map((o) => o.operationId);
  for (const id of ['countOpenComments', 'getComment', 'updateComment', 'replyToComment',
    'hideComment', 'likeComment', 'resolveComments', 'resolveAllComments', 'syncComments',
    'getCommentSync', 'listConversations', 'resolveConversations', 'getConversation',
    'updateConversation', 'listDmMessages', 'sendDm', 'setDmTyping', 'retryDm', 'reactToDm',
    'getDmAttachment', 'listSavedReplies', 'createSavedReply', 'updateSavedReply', 'deleteSavedReply']) {
    assert.ok(ids.includes(id), id);
  }
  assert.equal(new Set(ids).size, ids.length);
  const spec = buildOpenApi('https://bereskonten.pages.dev');
  assert.ok(spec.paths['/v1/comments/counts'].get);
  assert.ok(spec.paths['/v1/inbox/conversations/{id}/messages'].post);
  assert.equal(permissionForRoute('GET', '/v1/comments/counts'), 'inbox:read');
  assert.equal(permissionForRoute('POST', '/v1/inbox/conversations/x/messages'), 'inbox:send');
  const tables = RESOURCE_TABLES.map(([, t]) => t);
  assert.ok(tables.includes('engagement_comments'));
  assert.ok(tables.includes('engagement_conversations'));
});

test('callback TikTok dibuka langsung menjelaskan penyebabnya, bukan generik', async () => {
  const env = makeEnv();
  const res = await worker.fetch(new Request('https://bereskonten.pages.dev/auth/tiktok/callback'), env);
  const html = await res.text();
  assert.equal(res.status, 400);
  assert.match(html, /dibuka langsung atau tautannya tidak lengkap/);
  assert.match(html, /bukan untuk dibuka manual/);
});

test('callback dengan state tanpa cookie sesi menjelaskan browser/kedaluwarsa', async () => {
  const env = makeEnv();
  const res = await worker.fetch(new Request(
    'https://bereskonten.pages.dev/auth/tiktok/callback?state=abc&code=xyz'), env);
  const html = await res.text();
  assert.equal(res.status, 400);
  assert.match(html, /tidak ditemukan di browser ini/);
  assert.match(html, /10 menit/);
  assert.doesNotMatch(html, /xyz/);
});

test('callback dengan state tidak cocok dibedakan dari sesi hilang', async () => {
  const env = makeEnv();
  const res = await worker.fetch(new Request(
    'https://bereskonten.pages.dev/auth/tiktok/callback?state=abc',
    { headers: { cookie: 'bk_tt_state=beda' } }), env);
  const html = await res.text();
  assert.match(html, /tidak cocok dengan proses/);
  assert.doesNotMatch(html, /beda/);
});
