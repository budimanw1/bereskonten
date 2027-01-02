import {
  shopeeSellerStatus, ensureShopeeSellerSchema, getShopeeSellerShop, callShopeeSeller,
  listShopeeSellerChatConversations, listShopeeSellerChatMessages,
  createShopeeSellerChatDraft, listShopeeSellerChatDrafts, decideShopeeSellerChatDraft,
} from './shopee-seller.js';
import { sellerPage, sellerUrl } from '../../web/src/dashboard-seller.js';

const headers = { 'cache-control':'private, no-store', 'referrer-policy':'no-referrer',
  'content-type':'text/html; charset=utf-8', 'x-frame-options':'DENY' };
const errors = new Map([
  ['shopee_seller_needs_reauth','Periksa izin toko atau sambungkan ulang toko.'],
  ['shopee_seller_chat_permission_pending','Shopee belum mengizinkan akses Chat API.'],
  ['rate_limited','Batas permintaan Shopee tercapai. Tunggu sebentar sebelum mencoba lagi.'],
  ['draft_already_decided','Draf sudah diproses. Muat ulang percakapan untuk melihat statusnya.'],
]);
class Invalid extends Error {}
const check = (ok,message) => { if (!ok) throw new Invalid(message); };
const pageSize = 20;

async function catalog(env,row,q,m) {
  if (m.tab==='products') {
    const offset = Number(q.get('offset') || 0);
    check(Number.isSafeInteger(offset) && offset>=0 && offset<=1000000,'Halaman produk tidak valid.');
    const {data} = await callShopeeSeller(env,row,'products/list',{offset,page_size:pageSize,item_status:'NORMAL'});
    check(Array.isArray(data?.item),'Shopee belum memberikan daftar produk yang dapat dibaca.');
    const items = data.item.slice(0,pageSize);
    const ids = items.map(x=>x.item_id).filter(id=>/^\d+$/.test(String(id)));
    const names = new Map();
    if (ids.length) {
      try {
        const detail = await callShopeeSeller(env,row,'products/detail',{item_id_list:ids.join(',')});
        for (const item of detail.data.item_list) names.set(String(item.item_id),item.item_name);
      } catch { m.partial='Detail produk belum tersedia. ID dan status berasal dari daftar Shopee.'; }
    }
    m.items=items.map(x=>({id:x.item_id,name:names.get(String(x.item_id)),status:x.item_status}));
    if (data.has_next_page && Number(data.next_offset)>offset) m.next={offset:data.next_offset};
    if (offset) m.previous={offset:Math.max(0,offset-pageSize)};
  } else {
    const now=Math.floor(Date.now()/1000), end=Number(q.get('until') || now);
    const cursor=q.get('cursor') || '';
    check(Number.isInteger(end) && end<=now && end>now-86400 && cursor.length<=1024,'Halaman pesanan kedaluwarsa. Buka pesanan terbaru.');
    const {data}=await callShopeeSeller(env,row,'orders/list',{
      time_range_field:'create_time',time_from:end-7*86400,time_to:end,page_size:pageSize,cursor,
      response_optional_fields:'order_status',
    });
    check(Array.isArray(data?.order_list),'Shopee belum memberikan daftar pesanan yang dapat dibaca.');
    m.items=data.order_list.slice(0,pageSize).map(x=>({id:x.order_sn,status:x.order_status}));
    if (data.more && data.next_cursor && data.next_cursor!==cursor) m.next={cursor:data.next_cursor,until:end};
    if (cursor) m.previous={};
  }
}

async function chat(env,row,request,m,q) {
  const post=request.method==='POST';
  const {conversations}=await listShopeeSellerChatConversations(env,row,{page_size:25},{sync:!post});
  m.conversations=conversations;
  const c=conversations.find(x=>x.id===q.get('thread'));
  if (!c && !post && !q.has('thread')) return;
  check(c,'Percakapan tidak tersedia untuk toko ini.');
  m.thread=c;
  const buyer=String(c.buyer_id || '');
  m.replyAllowed=/^[1-9]\d*$/.test(buyer) && Number.isSafeInteger(Number(buyer))
    && c.conversation_id.length<=200 && c.conversation_id.trim()===c.conversation_id;
  const {drafts}=await listShopeeSellerChatDrafts(env,row);
  m.drafts=drafts.filter(d=>d.conversation_id===c.conversation_id && d.to_id===buyer && d.message_type==='text');
  if (!post) {
    m.messages=(await listShopeeSellerChatMessages(env,row,c.conversation_id,{page_size:25})).messages;
    return;
  }
  check(m.replyAllowed,'Penerima belum dapat dipastikan. Muat ulang percakapan.');
  const form=await request.formData(), action=form.get('action');
  const actor={user_id:m.user.id};
  check(form.get('recipient')===buyer,'Penerima berubah. Buka kembali percakapan.');
  if (action==='draft') {
    const text=String(form.get('reply') || '').trim();
    check(text && text.length<=5000,'Isi balasan sepanjang 1–5.000 karakter.');
    await createShopeeSellerChatDraft(env,row,{to_id:buyer,conversation_id:c.conversation_id,
      source:'dashboard',message_type:'text',text},actor);
  } else {
    const d=m.drafts.find(x=>x.id===form.get('draft') && x.status==='pending_approval');
    check(d && d.content?.text && (action==='reject' || action==='approve'),'Pilih draf yang masih menunggu.');
    check(action==='reject' || form.get('confirm')==='human','Tinjau penerima dan isi draf sebelum menyetujui pengiriman.');
    m.approving=action==='approve';
    await decideShopeeSellerChatDraft(env,row,d.id,action,actor);
  }
  return new Response(null,{status:303,headers:{...headers,location:sellerUrl(m,{thread:c.id})+'#seller-drafts'}});
}

// Only mounted after the dashboard session, CSRF and rate-limit gates.
// Do not forward arbitrary operations, recipients, bearer tokens or provider responses.
export async function dashboardSeller(env,request,user,spaces) {
  if (!user?.id) return new Response(null,{status:401,headers});
  const post=request.method==='POST';
  if (!post && request.method!=='GET') return new Response(null,{status:405,headers});
  const url=new URL(request.url), q=url.searchParams;
  if (post && (request.headers.get('origin')!==url.origin ||
      !request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')))
    return new Response(null,{status:403,headers});
  const owned=spaces.filter(w=>w.role==='owner');
  const workspace=owned.find(w=>w.id===q.get('workspace_id')) || (!q.has('workspace_id') && owned[0]);
  const m={user,spaces:owned,workspace,shops:[],status:shopeeSellerStatus(env),
    tab:['products','orders','chat'].includes(q.get('tab'))?q.get('tab'):'shops'};
  let status=200;
  try {
    check(workspace,'Pilih workspace milikmu untuk mengelola toko.');
    await ensureShopeeSellerSchema(env);
    const {results}=await env.DB.prepare(`SELECT id,shop_id,shop_name,region,status,workspace_id
      FROM shopee_seller_shops WHERE user_id=? AND (workspace_id=? OR (workspace_id IS NULL AND ?=1))
      ORDER BY created_at,id`).bind(user.id,workspace.id,Number(!!workspace.is_default)).all();
    m.shops=results;
    m.shop=results.find(x=>x.id===q.get('shop')) || (!q.has('shop') && !post && results[0]);
    m.ready=m.status.configured && m.status.token_storage_ready;
    if (post) check(m.tab==='chat' && m.ready && m.status.chat.ready,'Aksi chat tidak tersedia.');
    if (q.has('shop') || post) check(m.shop,'Toko tidak ditemukan di workspace ini.');
    if (m.ready && m.shop && m.tab!=='shops') {
      const row=await getShopeeSellerShop(env,user.id,m.shop.id,owned,post?'inbox:send':'accounts:read');
      check(row && row.id===m.shop.id && row.user_id===user.id && row.workspace_id===m.shop.workspace_id,
        'Koneksi toko berubah. Pilih kembali toko.');
      if (m.tab==='chat') {
        if (m.status.chat.ready) {
          const redirect=await chat(env,row,request,m,q);
          if (redirect) return redirect;
        }
      } else await catalog(env,row,q,m);
    }
  } catch (error) {
    status=error instanceof Invalid?400:error.status===429?429:502;
    m.error=error instanceof Invalid?error.message:errors.get(error.code) ||
      (m.approving?'Hasil pengiriman belum pasti. Periksa chat di Shopee sebelum membalas lagi.':
        'Data belum dapat dimuat. Periksa koneksi dan izin toko lalu coba lagi.');
    if (post) m.thread=null;
  }
  return new Response(sellerPage(m),{status,headers});
}
