import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { platformIcon } from '../../../packages/ui/src/dashboard-icons.js';
import { statsClient } from './dashboard-stats-client.js';

const names = { instagram:'Instagram', facebook:'Facebook', threads:'Threads', youtube:'YouTube',
  linkedin:'LinkedIn', tiktok:'TikTok', pinterest:'Pinterest', telegram:'Telegram', x:'X' };
const network = key => Object.hasOwn(names,key) ? names[key] : key || 'Platform tidak tersedia';
const label = a => (a.name || a.username || 'Tanpa nama')+' · '+network(a.platform);
const num = value => Number(value).toLocaleString('id-ID');
const selected = (a,b) => a===b?' selected':'';
const fmt = date => new Date(date+'T00:00:00Z').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const count = (list,status) => list.filter(item=>item.status===status).length;
const card = (title,body) => `<section class="bk-card st-section"><h2 class="bk-heading">${title}</h2>${body}</section>`;
const help = message => `<p class="bk-help">${message}</p>`;
const metric = (title,value) => `<div class="bk-card"><dt>${title}</dt><dd>${value}</dd></div>`;

function filters(accounts,f,reset) {
  const platforms=[...new Set(accounts.map(a=>a.platform))];
  return `<form class="bk-card st-filters" aria-label="Filter statistik" method="get" action="/dashboard/stats">
    ${f.ws?`<input type="hidden" name="workspace_id" value="${esc(f.ws)}">`:''}
    <label class="bk-field">Platform<select class="bk-input" name="platform"><option value="">Semua platform</option>
      ${platforms.map(p=>`<option value="${esc(p)}"${selected(f.platform,p)}>${esc(network(p))}</option>`).join('')}</select></label>
    <label class="bk-field">Akun<select class="bk-input" name="account"><option value="">Semua akun</option>
      ${accounts.map(a=>`<option value="${esc(a.id)}" data-network="${esc(a.platform)}"${selected(f.account,a.id)}>${esc(label(a))}</option>`).join('')}</select></label>
    <label class="bk-field">Periode<select class="bk-input" name="days">
      ${[7,14,30,90].map(d=>`<option value="${d}"${selected(f.days,d)}>${d} hari terakhir</option>`).join('')}</select></label>
    <div class="st-actions">
      <button type="submit" class="bk-button bk-button--primary">Terapkan</button>
      <a class="bk-button" href="${reset}">Atur ulang</a>
    </div>
  </form>`;
}

function result(rows) {
  if (!rows.length) return help('Belum ada data pengiriman.');
  const sent=count(rows,'published'), failed=count(rows,'failed'), processing=rows.length-sent-failed;
  return `<div class="st-result"><span>${num(sent)} tayang</span><span>${num(failed)} gagal</span>
    ${processing?`<span>${num(processing)} status lain</span>`:''}</div>
    <div class="st-bar" aria-hidden="true"><i style="width:${100*sent/rows.length}%"></i><b style="width:${100*failed/rows.length}%"></b></div>`;
}

function nativePanel(f,account) {
  const supported=account && ['facebook','instagram','threads','youtube','linkedin'].includes(account.platform);
  const summary=!f.account && !f.platform && !f.ws;
  const hint=summary?'Ringkasan API mencakup seluruh periode dan akun yang dapat diakses oleh kunci. Pilih satu akun untuk melihat metrik platform.':
    !account?'Pilih satu akun lalu terapkan filter untuk melihat metrik platform.':
    !supported?'Insights belum tersedia untuk platform ini.':
    'Metrik berasal dari '+network(account.platform)+'. Rentang yang tersedia bergantung pada platform.';
  return card(summary?'Ringkasan API · Semua periode':'Insights platform',help(hint)+
    (supported || summary ? `<details class="st-native" data-platform="${esc(account?.platform || '')}" data-account="${esc(account?.id || '')}"
      data-from="${f.start}" data-to="${f.today}">
      <summary>Muat data insights</summary>
      <p class="bk-help">Gunakan kunci API BeresKonten dengan izin baca. Kunci hanya digunakan untuk permintaan ini. <a href="/dashboard/api-key">Kelola kunci API</a></p>
      <div class="bk-row"><label class="bk-field">Kunci API<input type="password" autocomplete="off" class="bk-input" spellcheck="false"></label>
        <button type="button" class="bk-button">Muat insights</button></div>
      <div role="status" class="st-response"></div>
    </details>`:''));
}

export function stats({statsFilter:f,statsPosts,destinations=[],error},statuses,time) {
  const reset='/dashboard/stats'+(f?.ws?'?workspace_id='+encodeURIComponent(f.ws):'');
  if(error || !f || !Array.isArray(statsPosts)) return `<div class="bk-ui bk-card bk-stack bk-stats" role="alert">
    <p>Statistik belum dapat dimuat. Periksa akses akun atau coba lagi.</p><a class="bk-button" href="${reset}">Muat ulang</a></div>`;
  const accounts=destinations.filter(a=>(!f.platform || a.platform===f.platform) && (!f.account || a.id===f.account));
  const visible=new Map(accounts.map(a=>[a.id,a]));
  const scoped=Boolean(f.platform || f.account);
  const rowsByAccount=new Map(accounts.map(a=>[a.id,[]]));
  const posts=[], rows=[];
  let incomplete=false;
  for(const post of statsPosts) {
    if (!post) { incomplete=true; continue; }
    if (!Array.isArray(post.deliveries) || !Array.isArray(post.destination_ids)) incomplete=true;
    const targets=(Array.isArray(post.deliveries)?post.deliveries:[]).filter(d=>d && visible.has(d.destination_id) && d.platform);
    const ids=[...new Set([...(Array.isArray(post.destination_ids)?post.destination_ids:[]),...targets.map(d=>d.destination_id)])].filter(id=>visible.has(id));
    if(scoped && !ids.length) continue;
    for(const d of targets) {
      rowsByAccount.get(d.destination_id).push(d);
      rows.push(d);
    }
    posts.push({post,targets,ids});
  }
  const intro=`<div class="bk-ui bk-stack bk-stats">
    ${filters(destinations,f,reset)}
    ${incomplete?'<p role="status">Sebagian data tujuan atau pengiriman belum tersedia. Ringkasan hanya mencakup catatan yang diterima.</p>':''}
    <div class="st-context"><strong>${fmt(f.start)} – ${fmt(f.today)} · WIB</strong>
      ${help('Berdasarkan tanggal jadwal atau tanggal dibuat jika tidak dijadwalkan. Satu post dapat memiliki beberapa pengiriman.')}</div>
    <script>${statsClient}</script>`;
  const native=nativePanel(f,f.account?visible.get(f.account):null);
  if(scoped && !accounts.length) return intro+card('Akun atau platform tidak tersedia',
    help('Periksa pilihan akun dan platform untuk workspace ini.')+'<a class="bk-button" href="'+reset+'">Atur ulang filter</a>')+'</div>';
  if(!posts.length) {
    const missing=!destinations.length;
    const title=missing?'Belum ada data akun atau post':scoped?'Tidak ada post yang cocok':'Belum ada post pada periode ini';
    const message=missing?'Periksa akun sosial yang terhubung untuk mulai memantau publikasi.':'Ubah periode atau pilih akun lain untuk melihat aktivitas yang tersedia.';
    return intro+'<div class="st-comparison">'+card(title,help(message)+`<div class="bk-row">
      <a class="bk-button" href="${missing?'/dashboard/accounts':reset}">${missing?'Periksa akun sosial':'Atur ulang filter'}</a>
      ${!missing?'<a class="bk-button bk-button--primary" href="/dashboard/compose">Buat post</a>':''}</div>`)+native+'</div></div>';
  }
  const deliveryCount = status => rows.length ? num(count(rows,status)) : '—';
  const metrics=`<dl class="st-grid" aria-label="Ringkasan publikasi">
    ${metric('Post unik',num(posts.length))}${metric('Pengiriman tercatat',rows.length?num(rows.length):'—')}
    ${metric('Tayang',deliveryCount('published'))}${metric('Gagal',deliveryCount('failed'))}</dl>`;
  const detailUrl = id => '/dashboard/stats?'+esc(new URLSearchParams({
    account:id, days:String(f.days), platform:f.platform, ...(f.ws?{workspace_id:f.ws}:{})
  }).toString());
  const accountRows=accounts.map(a=>`<li>
    <div class="st-account">${platformIcon(a.platform)}<div><a href="${detailUrl(a.id)}">${esc(a.name || a.username || 'Tanpa nama')}</a>
      ${help(esc(network(a.platform)+(a.name && a.username && a.username!==a.name?' · '+a.username:'')))}</div></div>
    <div>${result(rowsByAccount.get(a.id))}</div></li>`).join('');
  const items=posts.reverse().map(({post,targets,ids})=>`<li>
    <div><p class="st-caption">${esc(post.text || 'Post tanpa caption')}</p>
      ${help((post.scheduled_at?'Jadwal':'Dibuat')+' · '+esc(time(post.scheduled_at||post.created_at))+' WIB')}
      ${!scoped?help('Status post · '+esc(statuses[post.status]||post.status||'Tidak tersedia')):''}</div>
    <div>${ids.length?ids.map(id=>{
      const deliveries=targets.filter(d=>d.destination_id===id);
      return `<p class="st-delivery">${esc(label(visible.get(id)))} <b>${deliveries.length?esc(deliveries.map(d=>statuses[d.status] || d.status || 'Tidak tersedia').join(', ')):'Belum ada data pengiriman'}</b></p>`;
    }).join(''):help('Akun tujuan belum tersedia.')}</div></li>`);
  return intro+metrics+
    (!rows.length?help('Tanda — berarti belum ada catatan pengiriman untuk akun yang terlihat.'):help('Angka pengiriman hanya mencakup akun yang dapat ditampilkan.'))+
    '<div class="st-comparison">'+card('Performa akun',accountRows?`<ul>${accountRows}</ul>`:help('Belum ada akun yang dapat ditampilkan.'))+
    card('Performa postingan',`<ol>${items.slice(0,10).join('')}</ol>${items.length>10?`<details><summary>Lihat ${num(items.length-10)} post lainnya</summary><ol>${items.slice(10).join('')}</ol></details>`:''}`)+'</div>'+native+'</div>';
}
