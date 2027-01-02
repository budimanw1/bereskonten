import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  shopeeSellerStatus, shopeeSign, shopeeAuthUrl, saveShopeeSellerShop,
  listShopeeSellerShops, getShopeeSellerShop, callShopeeSeller,
  refreshShopeeSellerToken, SHOPEE_SELLER_OPERATIONS, shopeeSellerChatStatus,
  listShopeeSellerChatConversations, listShopeeSellerChatMessages,
  sendShopeeSellerChatMessage, createShopeeSellerChatDraft,
  decideShopeeSellerChatDraft, verifyShopeeSellerWebhook,
  processShopeeSellerWebhook, normalizeShopeeChatMessage,
} from '../apps/api/src/shopee-seller.js';
import { API_OPERATIONS } from '../apps/api/src/openapi.js';

const ENC = Buffer.alloc(32, 7).toString('base64');
function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return { _b: [], bind(...a) { this._b = a; return this; },
        async run() { const i = db.prepare(sql).run(...this._b.map((v) => v ?? null)); return { meta: { changes: Number(i.changes) } }; },
        async first() { return db.prepare(sql).get(...this._b.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._b.map((v) => v ?? null)) }; } };
    },
  };
  return { DB, _db: db, TOKEN_ENCRYPTION_KEY: ENC, ...extra };
}
const configured = () => makeEnv({
  SHOPEE_SELLER_PARTNER_ID: '123456', SHOPEE_SELLER_PARTNER_KEY: 'partner-secret',
  SHOPEE_SELLER_ENV: 'sandbox',
});

test('env kosong jujur belum dikonfigurasi', async () => {
  const env = makeEnv();
  const status = shopeeSellerStatus(env, []);
  assert.equal(status.configured, false);
  assert.equal(status.status, 'not_configured');
  assert.equal(status.connect_path, null);
  await assert.rejects(() => shopeeAuthUrl(env, 'https://example.test/callback'),
    (e) => e.status === 503 && e.code === 'shopee_seller_not_configured');
});

test('signing HMAC SHA256 dan auth URL sandbox sesuai kontrak v2', async () => {
  const expected = createHmac('sha256', 'partner-secret')
    .update('123456/api/v2/shop/auth_partner1700000000').digest('hex');
  assert.equal(await shopeeSign('partner-secret',
    '123456/api/v2/shop/auth_partner1700000000'), expected);
  const url = new URL(await shopeeAuthUrl(configured(),
    'https://bereskonten.pages.dev/auth/shopee-seller/callback', 1700000000));
  assert.equal(url.origin, 'https://partner.test-stable.shopeemobile.com');
  assert.equal(url.pathname, '/api/v2/shop/auth_partner');
  assert.equal(url.searchParams.get('sign'), expected);
  assert.equal(url.searchParams.get('partner_id'), '123456');
});

test('token toko terenkripsi, isolasi user/workspace, refresh berotasi', async () => {
  const env = configured();
  const saved = await saveShopeeSellerShop(env, { user_id: 'u1', workspace_id: 'w1' }, 999,
    { access_token: 'access-1', refresh_token: 'refresh-1', expire_in: 14400 },
    { shop_name: 'Toko Uji', region: 'ID' });
  const row = await getShopeeSellerShop(env, 'u1', saved.id, [{id:'w1',role:'owner'}]);
  assert.notEqual(row.access_token, 'access-1');
  assert.notEqual(row.refresh_token, 'refresh-1');
  assert.equal((await listShopeeSellerShops(env, 'u2', [])).length, 0);
  assert.equal((await listShopeeSellerShops(env, 'u2', ['w1'])).length, 0);
  assert.equal((await listShopeeSellerShops(env,'u2',[{id:'w1',role:'admin'}])).length,1);
  assert.equal(await getShopeeSellerShop(env, 'u2', saved.id, []), null);

  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /\/api\/v2\/auth\/access_token\/get\?/);
    assert.deepEqual(JSON.parse(init.body),
      { partner_id: 123456, shop_id: 999, refresh_token: 'refresh-1' });
    return Response.json({ access_token: 'access-2', refresh_token: 'refresh-2', expire_in: 14400 });
  };
  try {
    assert.equal(await refreshShopeeSellerToken(env, row), 'access-2');
  } finally { globalThis.fetch = original; }
  const fresh = await getShopeeSellerShop(env, 'u1', saved.id, [{id:'w1',role:'owner'}]);
  assert.notEqual(fresh.access_token, row.access_token);
  assert.notEqual(fresh.refresh_token, 'refresh-2');
});

test('kategori resmi memakai path v2 dan tanda tangan shop', async () => {
  const env = configured();
  const saved = await saveShopeeSellerShop(env, { user_id: 'u1', workspace_id: 'w1' }, 999,
    { access_token: 'access-1', refresh_token: 'refresh-1', expire_in: 14400 });
  const row = await getShopeeSellerShop(env, 'u1', saved.id, [{id:'w1',role:'owner'}]);
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(String(url)), init });
    return Response.json({ error: '', message: '', response: { ok: true, shop_name: 'Toko Uji', region: 'ID' } });
  };
  try {
    for (const key of ['shop/info', 'products/list', 'products/stock', 'orders/list',
      'logistics/ship', 'payment/escrow-detail', 'discounts/list', 'returns/list']) {
      const result = await callShopeeSeller(env, row, key,
        SHOPEE_SELLER_OPERATIONS[key].method === 'GET' ? { page_size: 10 } : { item_id: 1 });
      assert.equal(result.data.ok, true);
    }
  } finally { globalThis.fetch = original; }
  assert.equal(calls.length, 8);
  for (const call of calls) {
    const ts = call.url.searchParams.get('timestamp');
    const expected = createHmac('sha256', 'partner-secret')
      .update(`123456${call.url.pathname}${ts}access-1999`).digest('hex');
    assert.equal(call.url.searchParams.get('sign'), expected);
    assert.equal(call.url.searchParams.get('shop_id'), '999');
  }
  assert.ok(calls.some((c) => c.url.pathname === '/api/v2/product/update_stock'));
  assert.ok(calls.some((c) => c.url.pathname === '/api/v2/payment/get_escrow_detail'));
});

test('OpenAPI memuat operasi Shopee Seller', () => {
  const paths = API_OPERATIONS.map((op) => `${op.method} ${op.path}`);
  assert.ok(paths.includes('get /v1/shopee-seller/status'));
  assert.ok(paths.includes('post /v1/shopee-seller/shops/{id}/products/stock'));
  assert.ok(paths.includes('get /v1/shopee-seller/shops/{id}/returns/list'));
  assert.equal(Object.keys(SHOPEE_SELLER_OPERATIONS).length, 47);
});


test('chat tanpa env atau izin menjawab status jujur dan 503', async () => {
  assert.equal(shopeeSellerChatStatus(makeEnv()).status, 'not_configured');
  const env = configured();
  assert.equal(shopeeSellerChatStatus(env).status, 'permission_pending');
  const saved = await saveShopeeSellerShop(env, { user_id: 'u1' }, 999,
    { access_token: 'access-1', refresh_token: 'refresh-1', expire_in: 14400 });
  const row = await getShopeeSellerShop(env, 'u1', saved.id, [{id:'w1',role:'owner'}]);
  await assert.rejects(() => listShopeeSellerChatConversations(env, row),
    (e) => e.status === 503 && e.code === 'shopee_seller_chat_permission_pending');
  const local = await listShopeeSellerChatConversations(env, row, {}, { sync: false });
  assert.equal(local.chat.status, 'permission_pending');
  assert.equal(local.conversations.length, 0);
});

test('payload chat teks gambar item order tervalidasi', () => {
  assert.deepEqual(normalizeShopeeChatMessage({ to_id: 42, message_type: 'text', content: { text: 'Halo' } }),
    { to_id: 42, message_type: 'text', content: { text: 'Halo' } });
  assert.equal(normalizeShopeeChatMessage({ to_id: 42, type: 'image', image_url: 'https://example.com/a.jpg' }).message_type, 'image');
  assert.deepEqual(normalizeShopeeChatMessage({ to_id: 42, type: 'product', item_id: 77 }).content, { item_id: 77 });
  assert.deepEqual(normalizeShopeeChatMessage({ to_id: 42, type: 'order', order_sn: '260102ABC' }).content, { order_sn: '260102ABC' });
  assert.throws(() => normalizeShopeeChatMessage({ to_id: 42, type: 'image', image_url: 'http://example.com/a.jpg' }), /HTTPS/);
});

test('inbox sync, draf otomasi, persetujuan manusia, dan webhook terverifikasi', async () => {
  const env = makeEnv({ SHOPEE_SELLER_PARTNER_ID: '123456', SHOPEE_SELLER_PARTNER_KEY: 'partner-secret',
    SHOPEE_SELLER_ENV: 'sandbox', SHOPEE_SELLER_CHAT_ENABLED: '1' });
  const saved = await saveShopeeSellerShop(env, { user_id: 'u1', workspace_id: 'w1' }, 999,
    { access_token: 'access-1', refresh_token: 'refresh-1', expire_in: 14400 });
  const row = await getShopeeSellerShop(env, 'u1', saved.id, [{id:'w1',role:'owner'}]);
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = new URL(String(url)); calls.push({ u, init });
    if (u.pathname.endsWith('/get_conversation_list')) return Response.json({ error: '', response: {
      conversation_list: [{ conversation_id: 'c1', to_id: 42, to_name: 'Pembeli', unread_count: 1,
        latest_message_content: { text: 'Stok ada?' }, last_message_time: 1700000000 }], next_cursor: 'n1' } });
    if (u.pathname.endsWith('/get_message')) return Response.json({ error: '', response: {
      message_list: [{ message_id: 'm1', from_id: 42, message_type: 'text', content: { text: 'Stok ada?' }, created_time: 1700000000 }] } });
    if (u.pathname.endsWith('/send_message')) return Response.json({ error: '', response: { message_id: 'm2', conversation_id: 'c1' } });
    return Response.json({ error: 'unexpected' }, { status: 500 });
  };
  try {
    const inbox = await listShopeeSellerChatConversations(env, row);
    assert.equal(inbox.conversations[0].buyer_name, 'Pembeli');
    const messages = await listShopeeSellerChatMessages(env, row, 'c1');
    assert.equal(messages.messages[0].content.text, 'Stok ada?');
    await assert.rejects(() => sendShopeeSellerChatMessage(env, row,
      { conversation_id: 'c1', to_id: 42, message_type: 'text', content: { text: 'Ada' } }),
      (e) => e.code === 'human_approval_required');
    const { draft } = await createShopeeSellerChatDraft(env, row,
      { conversation_id: 'c1', to_id: 42, message_type: 'item', content: { item_id: 77 }, source: 'automation' },
      { user_id: 'u1' });
    assert.equal(draft.status, 'pending_approval');
    const decided = await decideShopeeSellerChatDraft(env, row, draft.id, 'approve', { user_id: 'u1' });
    assert.equal(decided.draft.status, 'sent');
    await assert.rejects(() => decideShopeeSellerChatDraft(env, row, draft.id, 'approve', { user_id: 'u1' }),
      (e) => e.code === 'draft_already_decided');
  } finally { globalThis.fetch = original; }
  assert.ok(calls.some((c) => c.u.pathname === '/api/v2/sellerchat/send_message'));
  const sendCall = calls.find((c) => c.u.pathname.endsWith('/send_message'));
  assert.deepEqual(JSON.parse(sendCall.init.body),
    { to_id: 42, message_type: 'item', content: { item_id: 77 } });

  const payload = { shop_id: 999, code: 10, timestamp: 1700000001, data: {
    conversation_id: 'c2', message_id: 'm3', from_id: 43, message_type: 'text',
    content: { text: 'Kapan kirim?' }, created_time: 1700000001 } };
  const raw = JSON.stringify(payload);
  const callback = 'https://bereskonten.pages.dev/webhooks/shopee-seller';
  const signature = createHmac('sha256', 'partner-secret').update(`${callback}|${raw}`).digest('hex');
  assert.equal(await verifyShopeeSellerWebhook(env, callback, raw, signature), true);
  assert.equal(await verifyShopeeSellerWebhook(env, callback, raw, '0'.repeat(64)), false);
  assert.equal((await processShopeeSellerWebhook(env, payload, raw)).matched_shop, true);
  assert.equal((await processShopeeSellerWebhook(env, payload, raw)).duplicate, true);
  const local = await listShopeeSellerChatConversations(env, row, {}, { sync: false });
  assert.ok(local.conversations.some((c) => c.conversation_id === 'c2'));
});

test('OpenAPI memuat kontrak chat Shopee', () => {
  const paths = API_OPERATIONS.map((op) => `${op.method} ${op.path}`);
  assert.ok(paths.includes('get /v1/shopee-seller/chat/status'));
  assert.ok(paths.includes('post /v1/shopee-seller/shops/{id}/chat/send'));
  assert.ok(paths.includes('post /v1/shopee-seller/shops/{id}/chat/drafts/{draftId}/approve'));
  assert.equal(API_OPERATIONS.length, 301);
});

import { dashboardSeller } from '../apps/api/src/dashboard-seller.js';

const origin='https://app.test';
function dashboard(env,q='',form,user={id:'u1',name:'Seller'},source=origin) {
  const req=new Request(origin+'/dashboard/shopee-seller?'+q,form?{
    method:'POST',headers:{origin:source},body:new URLSearchParams(form),
  }:{});
  return dashboardSeller(env,req,user,[{id:'w1',role:'owner',is_default:1,name:'Utama'},
    {id:'w2',role:'member',name:'Privat'}]);
}

test('dashboard seller: session, unconfigured, denied workspace and origin',async()=>{
  const env=makeEnv();
  assert.equal((await dashboard(env,'',null,null)).status,401);
  const res=await dashboard(env);
  assert.match(res.headers.get('cache-control'),/no-store/);
  const html=await res.text();
  assert.match(html,/Belum dikonfigurasi/);
  assert.match(html,/peninjauan Shopee/);
  assert.doesNotMatch(html,/PARTNER_KEY|shopee-seller\/start/);
  assert.equal((await dashboard(env,'workspace_id=w2')).status,400);
  assert.equal((await dashboard(env,'tab=chat',{action:'approve'},undefined,'https://foreign.test')).status,403);
});

test('dashboard seller: scoped shop, product and order registry, provider data allowlist',async t=>{
  const env=configured();
  const save=(user_id,workspace_id,id,shop_name)=>saveShopeeSellerShop(env,{user_id,workspace_id},id,
    {access_token:'hidden-access',expire_in:14400},{shop_name});
  const mine=await save('u1','w1',51,'<store>');
  const other=await save('u2','w1',52,'hidden-store');
  await save('u1','w2',53,'wrong-space');
  const paths=[];
  t.mock.method(globalThis,'fetch',async url=>{
    paths.push(url.pathname);
    const response=url.pathname.endsWith('/get_item_list')?{item:[{item_id:24,item_status:'NORMAL'}]}:
      url.pathname.endsWith('/get_item_base_info')?{item_list:[{item_id:24,item_name:'<product>'}]}:
      {order_list:[{order_sn:'ORDER-1',order_status:'SHIPPED',address:'hidden-address'}]};
    return Response.json({response});
  });
  const html=await (await dashboard(env)).text();
  assert.match(html,/&#60;store&#62;/);
  assert.doesNotMatch(html,/wrong-space|hidden-store|hidden-access|partner-secret/);
  assert.equal((await dashboard(env,'shop='+other.id+'&tab=orders')).status,400);
  assert.match(await (await dashboard(env,'tab=chat')).text(),/Izin Chat API belum aktif/);
  assert.equal(paths.length,0);
  assert.match(await (await dashboard(env,'shop='+mine.id+'&tab=products')).text(),/&#60;product&#62;/);
  const orders=await (await dashboard(env,'tab=orders')).text();
  assert.match(orders,/ORDER-1/);
  assert.doesNotMatch(orders,/hidden-address/);
  assert.equal(paths.length,3);
});

test('dashboard seller: no direct send, wrong buyer, unapproved or repeated delivery',async t=>{
  const env={...configured(),SHOPEE_SELLER_CHAT_ENABLED:'1'};
  const shop=await saveShopeeSellerShop(env,{user_id:'u1',workspace_id:'w1'},51,
    {access_token:'hidden-access',expire_in:14400});
  let sent=0;
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    if (url.pathname.endsWith('/get_conversation_list')) return Response.json({response:{
      conversation_list:[{conversation_id:'thread1',to_id:42,to_name:'Buyer'}]}});
    if (url.pathname.endsWith('/get_message')) return Response.json({response:{message_list:[]}});
    assert.ok(url.pathname.endsWith('/send_message'));
    assert.equal(JSON.parse(init.body).to_id,42);
    sent++;
    return Response.json({response:{message_id:'receipt'}});
  });
  const q='tab=chat&shop='+shop.id;
  await dashboard(env,q);
  const path=q+'&thread='+env._db.prepare('SELECT id FROM shopee_chat_conversations').get().id;
  const post=form=>dashboard(env,path,{recipient:'42',...form});
  assert.equal((await post({action:'send',human_approved:'true'})).status,400);
  assert.equal((await post({action:'draft',recipient:'99',reply:'B'})).status,400);
  assert.equal((await post({action:'draft',reply:'<reply>'})).status,303);
  const draft=env._db.prepare('SELECT id FROM shopee_chat_drafts').get().id;
  const page=await (await dashboard(env,path)).text();
  assert.match(page,/&#60;reply&#62;/);
  assert.match(page,/Setujui dan kirim/);
  assert.equal((await post({action:'approve',draft})).status,400);
  assert.equal(sent,0);
  assert.equal((await post({action:'approve',draft,confirm:'human'})).status,303);
  assert.equal((await post({action:'approve',draft,confirm:'human'})).status,400);
  assert.equal(sent,1);
});

import { beginSellerState, consumeSellerState } from '../apps/api/src/tenant-access.js';
import { permissionForRoute } from '../apps/api/src/route-permissions.js';

test('Seller OAuth redirect bound to actor, cookie and workspace, single-use and expiring',async()=>{
  const env=configured();
  const state=await beginSellerState(env.DB,'u1','w1');
  const redirect=origin+'/auth/shopee-seller/callback?state='+state;
  assert.equal(new URL(await shopeeAuthUrl(env,redirect)).searchParams.get('redirect'),redirect);
  const req=(url=redirect,cookie=state)=>new Request(url,{headers:{cookie:'bk_shopee_state='+cookie}});
  for(const r of [req(redirect+'&state='+state),req(redirect+'&workspace_id=w2'),req(origin),req(redirect,'bad'),req(redirect+'x')])
    assert.equal(await consumeSellerState(env.DB,r,'u1'),null);
  assert.equal(await consumeSellerState(env.DB,req(),'u2'),null);
  const attempts=await Promise.all([1,2].map(()=>consumeSellerState(env.DB,req(),'u1')));
  assert.deepEqual(attempts.filter(Boolean),['w1']);
  const expired=await beginSellerState(env.DB,'u1','w1');
  env._db.exec('UPDATE shopee_oauth_states SET expires=0');
  assert.equal(await consumeSellerState(env.DB,req(origin+'?state='+expired,expired),'u1'),null);
});

test('Shopee resource guards, conflicting grant and legacy ambiguous notification',async()=>{
  const env=configured(), grant={access_token:'fixture',expire_in:3600};
  const row=await saveShopeeSellerShop(env,{user_id:'u1',workspace_id:'w1'},999,grant);
  const roles=[{id:'w1',role:'member'},{id:'w2',role:'owner'}];
  assert.deepEqual(await listShopeeSellerShops(env,'u2',roles),[]);
  for(const id of [row.id,'999']){
    for(const [method,path] of [['GET','/orders/list'],['POST','/refresh'],['DELETE',''],['GET','/chat/conversations'],['POST','/chat/send']]){
      const permission=permissionForRoute(method,'/v1/shopee-seller/shops/'+id+path);
      assert.equal(await getShopeeSellerShop(env,'u2',id,roles,permission),null);
    }
  }
  await assert.rejects(saveShopeeSellerShop(env,{user_id:'u2',workspace_id:'w2'},999,grant),{status:409});
  env._db.exec("INSERT INTO shopee_seller_shops(id,user_id,workspace_id,shop_id,access_token,created_at,updated_at) VALUES('s2','u2','w2','999','fixture','t','t')");
  const event={code:10,shop_id:999,data:{conversation_id:'c',message_id:'m'}};
  await assert.rejects(processShopeeSellerWebhook(env,event,JSON.stringify(event)),{status:409});
});
