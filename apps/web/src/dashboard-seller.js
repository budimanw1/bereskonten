import { shellPage } from '../../../packages/ui/src/shell.js';
import { escapeUI as e } from '../../../packages/ui/src/ui-system.js';
import { sellerStyles } from './dashboard-seller-styles.js';

const route='/dashboard/shopee-seller';
const tabs={ shops:'Toko',products:'Produk',orders:'Pesanan',chat:'Chat seller' };
export function sellerUrl(m,extra={}) {
  const params=new URLSearchParams();
  for (const [key,value] of Object.entries({workspace_id:m.workspace?.id,shop:m.shop?.id,tab:m.tab,...extra}))
    if (value!=null) params.set(key,String(value));
  return route+'?'+params;
}
const href=(m,args)=>e(sellerUrl(m,args));
const name=s=>s.shop_name || 'Toko '+s.shop_id;
const buyer=c=>c.buyer_name || (c.buyer_id?'Pembeli '+c.buyer_id:'Identitas belum tersedia');
const date=value=>{
  const d=new Date(value);
  return value && Number.isFinite(+d)?e(d.toLocaleString('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'}))+' WIB':'';
};
const note=text=>`<p class="ss-note">${e(text)}</p>`;

function partner(m) {
  const {configured,environment,chat}=m.status;
  const title=!configured?'Belum dikonfigurasi':!m.ready?'Penyimpanan belum siap':'Dikonfigurasi';
  const detail=!configured?'Profil partner BeresKonten masih dalam peninjauan Shopee. Toko bisa disambungkan setelah persetujuan dan konfigurasi Partner App selesai.':
    !m.ready?'Administrator perlu menyiapkan penyimpanan token yang aman sebelum toko dapat disambungkan.':
    'Sambungkan toko lewat halaman resmi Shopee. Akses data mengikuti izin yang diberikan untuk toko ini.';
  return `<section class="bk-card ss-hero" aria-labelledby="partner-title">
    <div><span class="ss-label">Partner App${configured?' · '+e(environment):''}</span>
    <h2 id="partner-title">${title}</h2>${note(detail)}</div>
    ${m.ready && m.workspace?`<a class="bk-button bk-button--primary" href="/auth/shopee-seller/start?workspace_id=${encodeURIComponent(m.workspace.id)}">Sambungkan toko</a>`:''}
    <div class="ss-strip"><span>Workspace <strong>${e(m.workspace?.name || 'Belum dipilih')}</strong></span>
    <span>Chat seller <strong>${chat.ready?'Dikonfigurasi':configured?'Menunggu izin':'Belum tersedia'}</strong></span></div>
  </section>`;
}

function shops(m) {
  if (!m.shops.length) return `<h2>Toko terhubung</h2>${note(m.ready?'Belum ada toko di workspace ini. Pilih Sambungkan toko untuk memulai.':'Belum ada toko terhubung. Produk, pesanan, dan chat akan tersedia sesuai izin toko.')}`;
  return `<h2>Toko terhubung · ${m.shops.length}</h2><ul>${m.shops.map(s=>`<li class="ss-row">
    <div><strong>${e(name(s))}</strong>${note(['ID '+s.shop_id,s.region,s.status].filter(Boolean).join(' · '))}</div>
    ${m.ready?`<a class="bk-button" href="${href(m,{shop:s.id,tab:'products'})}" aria-label="Buka toko ${e(name(s))}">Buka toko</a>`:''}
  </li>`).join('')}</ul>`;
}

function catalog(m) {
  const products=m.tab==='products';
  return `<h2>${products?'Produk aktif':'Pesanan 7 hari terakhir'}</h2>
    ${m.partial?note(m.partial):''}
    ${m.items?.length?`<ul>${m.items.map(x=>`<li class="ss-row">
      <div><strong>${e(x.name || (products?'ID produk ':'Pesanan ')+(x.id??'tidak tersedia'))}</strong>
      ${x.name?note('ID '+x.id):''}</div><span class="ss-badge">${e(x.status || 'Status tidak tersedia')}</span>
    </li>`).join('')}</ul>`:note(products?'Tidak ada produk aktif pada halaman ini.':'Tidak ada pesanan pada halaman ini.')}
    <div class="ss-row">${m.previous?`<a class="bk-button" href="${href(m,m.previous)}">${products?'Sebelumnya':'Pesanan terbaru'}</a>`:''}
    ${m.next?`<a class="bk-button" href="${href(m,m.next)}">Selanjutnya</a>`:''}</div>`;
}

function draft(m,d) {
  const labels={pending_approval:'Menunggu persetujuan',sent:'Terkirim',rejected:'Ditolak',sending:'Sedang dikirim',unknown:'Hasil belum pasti. Periksa chat Shopee sebelum membalas lagi.'};
  return `<li><strong>${e(labels[d.status] || 'Periksa status di Shopee')}</strong>
    <p class="ss-text">${e(d.content?.text)}</p>${note(date(d.created_at))}
    ${d.status==='pending_approval' && m.replyAllowed?`<details><summary>Tinjau draf</summary>
    <form method="post" action="${href(m,{thread:m.thread.id})}">
      <input type="hidden" name="draft" value="${e(d.id)}"><input type="hidden" name="recipient" value="${e(d.to_id)}">
      <label class="ss-confirm"><input type="checkbox" name="confirm" value="human" required>
      Saya menyetujui pengiriman balasan di atas kepada ${e(buyer(m.thread))} (ID ${e(d.to_id)}) dari ${e(name(m.shop))}.</label>
      <div class="ss-row"><button class="bk-button" type="submit" name="action" value="reject" formnovalidate>Tolak draf</button>
      <button class="bk-button bk-button--primary" type="submit" name="action" value="approve">Setujui dan kirim</button></div>
    </form></details>`:''}</li>`;
}

function chat(m) {
  if (!m.status.chat.ready) return `<h2>Chat seller</h2>${note('Izin Chat API belum aktif. Percakapan dan balasan memerlukan akses resmi dari Shopee.')}`;
  const c=m.thread;
  return `<h2>Chat seller</h2>${note('Balasan disimpan sebagai draf. Hanya persetujuan manual yang mengirim pesan ke pembeli.')}
  <div class="ss-chat"><section><h3 id="seller-inbox">Percakapan terbaru</h3>
    ${m.conversations.length?`<ul tabindex="0" aria-labelledby="seller-inbox">${m.conversations.map(t=>`<li><a href="${href(m,{thread:t.id})}#seller-thread" ${c?.id===t.id?'aria-current="page"':''}>
      <strong>${e(buyer(t))}</strong>${t.unread_count?` · ${e(t.unread_count)} belum dibaca`:''}
      ${note(t.last_message || date(t.last_message_at))}</a></li>`).join('')}</ul>`:note('Belum ada percakapan yang tersinkronisasi.')}
  </section>
  ${c?`<section id="seller-thread" tabindex="-1"><h3>${e(buyer(c))}</h3>
    ${m.messages.length?`<ol>${[...m.messages].reverse().map(x=>`<li>
    <strong>${x.direction==='outbound'?'Toko':x.direction==='inbound'?'Pembeli':'Pesan'}</strong>
    <p class="ss-text">${e(x.content?.text || ('Pesan '+(x.message_type || 'nonteks')))}</p>${note(date(x.sent_at))}</li>`).join('')}</ol>`:note('Belum ada pesan tersinkronisasi.')}
    ${m.replyAllowed?`<form method="post" autocomplete="off" action="${href(m,{thread:c.id})}">
      <input type="hidden" name="recipient" value="${e(c.buyer_id)}">
      <label for="seller-reply">Draf balasan</label><textarea class="bk-input" id="seller-reply" name="reply" rows="4" maxlength="5000" required aria-describedby="reply-hint"></textarea>
      <small id="reply-hint">Maksimal 5.000 karakter. Menyimpan tidak mengirim pesan.</small>
      <button class="bk-button bk-button--primary" name="action" value="draft">Simpan draf</button>
    </form>`:note('Identitas penerima belum cukup untuk membuat draf.')}
    <h3 id="seller-drafts" tabindex="-1">Draf dan keputusan terbaru</h3>
    ${m.drafts.length?`<p role="status">${m.drafts.filter(d=>d.status==='pending_approval').length} draf menunggu persetujuan dalam daftar ini.</p>`:''}
    ${m.drafts.length?`<ul>${m.drafts.map(d=>draft(m,d)).join('')}</ul>`:note('Belum ada draf teks untuk percakapan ini.')}
  </section>`:m.conversations.length?note('Pilih percakapan untuk melihat pesan dan meninjau draf.'):''}
  </div>`;
}

export function sellerPage(m) {
  const enabled=m.ready && m.shop;
  const body=`<div class="bk-ui ss">
    ${partner(m)}
    ${m.spaces.length>1 || m.shops.length>1?`<div class="ss-row">
      ${m.spaces.length>1?`<form method="get" action="${route}"><label>Workspace<select class="bk-input" name="workspace_id">
      ${m.spaces.map(w=>`<option value="${e(w.id)}" ${m.workspace?.id===w.id?'selected':''}>${e(w.name)}</option>`).join('')}</select></label>
      <button class="bk-button">Ganti workspace</button></form>`:''}
      ${m.shops.length>1 && m.tab!=='shops'?`<form method="get" action="${route}"><input type="hidden" name="workspace_id" value="${e(m.workspace.id)}">
      <input type="hidden" name="tab" value="${e(m.tab)}"><label>Toko<select class="bk-input" name="shop">
      ${m.shops.map(s=>`<option value="${e(s.id)}" ${m.shop?.id===s.id?'selected':''}>${e(name(s))}</option>`).join('')}</select></label>
      <button class="bk-button">Ganti toko</button></form>`:''}</div>`:''}
    <section class="bk-card">
      ${enabled?`<nav aria-label="Bagian Shopee Seller">${Object.entries(tabs).map(([key,title])=>`<a href="${href(m,{tab:key})}" ${key===m.tab?'aria-current="page"':''}>${title}</a>`).join('')}</nav>`:''}
      ${enabled && m.tab!=='shops'?note(name(m.shop)+' · ID '+m.shop.shop_id):''}
      ${m.error?`<p role="alert">${e(m.error)}</p><div class="ss-row"><a class="bk-button" href="${route}">Kembali ke toko</a>
      ${enabled?`<a class="bk-button" href="${href(m)}">Muat ulang</a>`:''}</div>`:
        !enabled || m.tab==='shops'?shops(m):m.tab==='chat'?chat(m):catalog(m)}
    </section>
    ${!enabled && !m.error?`<section class="bk-card ss-access" aria-labelledby="seller-access">
      <h2 id="seller-access">Akses toko</h2>
      <ul>${[['Produk','Daftar produk aktif dan statusnya'],['Pesanan','Pesanan yang dibuat dalam tujuh hari terakhir'],['Chat seller','Percakapan dan draf dengan persetujuan manual']].map(([title,description])=>
        `<li class="ss-row"><div><strong>${title}</strong>${note(description)}</div><span class="ss-badge">${!m.ready?'Menunggu konfigurasi':title==='Chat seller' && !m.status.chat.ready?'Menunggu izin':'Perlu toko'}</span></li>`).join('')}</ul>
    </section>`:''}
  </div>`;
  return shellPage({title:'Shopee Seller',active:'main-shopee-seller',user:m.user,pageStyles:sellerStyles,body});
}
