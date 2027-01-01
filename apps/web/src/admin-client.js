import { operationsClient } from './admin-operations.js';
export const adminClient = String.raw`
const $ = id=>document.getElementById(id);
const out = $('output'), filters = $('filters'), notice = $('notice');
notice.setAttribute('role','status');
notice.setAttribute('aria-atomic','true');
const links = [...$('menu').querySelectorAll('a')];
const plans = {free:'Gratis',pro_trial:'Pro Trial',starter:'Starter',basic:'Basic',pro:'Pro',agency:'Agency'};
const actions = {
  'admin.user.extend_trial':'Perpanjang trial','admin.user.change_plan':'Ubah paket',
  'admin.user.disable':'Nonaktifkan akun','admin.user.enable':'Aktifkan akun',
  'admin.users.list':'Daftar pengguna','admin.user.view':'Detail pengguna',
  'admin.audit.list':'Baca audit log','admin.summary.view':'Baca ringkasan','admin.operations.view':'Baca layanan dan antrean','admin.operations.quarantine':'Karantina proses','admin.operations.reconcile':'Tinjau hasil karantina'
};
const labels = {active:'Aktif',disabled:'Nonaktif',published:'Tayang',scheduled:'Terjadwal',draft:'Draf',
  failed:'Gagal',pending:'Menunggu',action_required:'Perlu tindakan',cancelled:'Dibatalkan',
  retry_wait:'Menunggu ulang',publishing:'Diproses',needs_reauth:'Hubungkan ulang',unknown:'Tidak diketahui'};
const lookup = (map,key)=>Object.hasOwn(map,key)?map[key]:'—';
const amount = n=>Number.isFinite(n)?n.toLocaleString('id-ID'):'—';
const money = n=>Number.isFinite(n)?'Rp'+amount(n):'—';
const date = t=>Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('id-ID',{
  dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'
})+' WIB':'—';
const sensitive = /(?:bearer\s|(?:secret|password|token|api[_ -]?key)\s*[:=]|\bbk_[\w-]{8,}|https?:\/\/|eyJ[\w-]+\.)/i;
const safe = t=>!t?'—':sensitive.test(t)?'Disembunyikan':String(t).slice(0,120);
function el(tag,cls,...children) {
  const node = document.createElement(tag);
  node.className = cls;
  node.append(...children);
  return node;
}
const help = text=>el('p','bk-help',text);
const box = (title,...body)=>el('section','bk-card stack',el('h2','bk-heading',title),...body);
function button(label,fn,primary=false) {
  const b = el('button','bk-button'+(primary?' bk-button--primary':''),label);
  b.type = 'button';
  b.onclick = fn;
  return b;
}
function badge(key) {
  return el('span','pill '+(key==='active'?'good':key==='disabled'?'bad':''),lookup(labels,key));
}
function stats(items) {
  return el('div','metrics',...items.map(([k,v])=>el('div','bk-card',help(k),el('b','',typeof v==='number'?amount(v):v??'—'))));
}
function table(headers,rows,empty='Belum ada data.') {
  if (!rows.length) return help(empty);
  const tr = el('tr','',...headers.map(label=>el('th','',label)));
  for(const cell of tr.cells) cell.scope='col';
  const region = el('div','scroll',el('table','bk-table',el('thead','',tr),el('tbody','',...rows.map(row=>
    el('tr','',...row.map((value,i)=>{
      const cell = el('td','',value??'—');
      cell.dataset.label = headers[i];
      return cell;
    }))))));
  region.tabIndex=0;
  region.setAttribute('role','region');
  region.setAttribute('aria-label','Tabel '+headers.join(', '));
  return region;
}
function bars(title,source,map={}) {
  const entries = Object.entries(source || {}).filter(([,v])=>Number.isFinite(v)).sort((a,b)=>b[1]-a[1]);
  if (!source) return box(title,help('Rincian belum tersedia. Coba muat ulang.'));
  if (!entries.length) return box(title,help('Belum ada data.'));
  return box(title,...entries.map(([key,value])=>{
    const name = Object.hasOwn(map,key)?map[key]:(/^[a-z0-9_.-]{1,48}$/i.test(key)?safe(key):'Disembunyikan');
    const bar = el('progress','');
    bar.max = entries[0][1] || 1;
    bar.value = value;
    bar.setAttribute('aria-hidden','true');
    return el('div','bar',el('div','between',name,el('strong','',amount(value))),bar);
  }));
}
${operationsClient}
function summary(data) {
  const {users:u,workspaces:w,accounts:a,posts:p,deliveries:d,revenue:r,vouchers:v,errors:e} = data;
  notice.textContent = 'Diperbarui '+date(data.generated_at);
  const platforms = ()=>bars('Akun per platform',a.by_platform);
  const packages = ()=>bars('Pengguna per paket',u.by_plan,plans);
  const counts = ()=>stats([['Workspace',w.total],['Keanggotaan',w.members],['Akun sosial',a.total],['Post',p.total]]);
  const find = el('a','bk-button','Buka pengguna');
  find.href = '#users';
  switch(page) {
    case 'workspace':
      return [counts(),box('Workspace pengguna',help('Cari pengguna lalu buka detail untuk melihat nama workspace, peran, dan jumlah anggota.'),find)];
    case 'revenue':
      return [stats([['Lunas · total',money(r.paid_total_idr)],['Lunas · 30 hari',money(r.paid_30d_idr)],
        ['Invoice lunas',r.paid_count],['Lunas · 30 hari (invoice)',r.paid_30d_count]]),
        box('Pembayaran per paket',table(['Paket','Invoice lunas','Pendapatan'],r.by_plan.map(item=>[
          lookup(plans,item.plan),amount(item.count),money(item.total_idr)]),'Belum ada pembayaran lunas.')),
        box('Menunggu pembayaran',help(amount(r.pending_count)+' invoice · '+money(r.pending_total_idr)+' belum termasuk pendapatan.'))];
    case 'voucher':
      return [stats([['Total voucher',v.total],['Voucher aktif',v.active],['Penukaran',v.redeemed]]),
        box('Pemakaian voucher',help('Penukaran dihitung setelah pembayaran terkonfirmasi. Ringkasan ini tidak memuat kode voucher.'))];
    case 'errors':
      return [stats([['Error · 24 jam',e.last_24h],['Error · 7 hari',e.last_7d]]),
        bars('Kode error terbanyak · 7 hari',e.by_code_7d)];
    case 'platform':
      return [stats([['Akun sosial',a.total],['Post',p.total],['Pengiriman',d.total]]),
        el('div','split',platforms(),bars('Status pengiriman',d.by_status,labels)),bars('Status post',p.by_status,labels)];
    case 'plans':
      return [$('prices').content.cloneNode(true),packages()];
    default:
      return [stats([['Pengguna',u.total],['Berbayar aktif',u.paid_active],['Pendapatan · 30 hari',money(r.paid_30d_idr)],['Error · 24 jam',e.last_24h]]),
        box('Aktivitas pengguna',stats([['Baru · 7 hari',u.new_7d],['Baru · 30 hari',u.new_30d],
          ['Trial aktif',u.trial_active],['Trial berakhir dalam 7 hari',u.trial_ending_7d]]),find),
        el('div','split',packages(),platforms()),counts()];
  }
}

class AdminError extends Error { constructor(message,status){super(message);this.status=status;} }
async function api(path,body,method='GET') {
  const res = await fetch('/v1/admin/'+path,{method,credentials:'same-origin',mode:'same-origin',
    cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000),
    headers:body?{'Content-Type':'application/json',...(path.startsWith('operations/')?{'X-BK-Action':path.slice(11)}:{})}:{},body:body?JSON.stringify(body):undefined});
  if (!res.ok) {
    const messages = {400:'Periksa format dan batas nilai yang dimasukkan.',401:'Sesi berakhir. Masuk kembali.',
      403:'Akses ditolak. Periksa izin super admin.',404:'Data tidak ditemukan.',429:'Terlalu banyak permintaan. Coba lagi nanti.'};
    if (res.status===403) {
      const denied=await res.json().catch(()=>null);
      if (denied?.error?.code==='cannot_disable_self') throw new AdminError('Kamu tidak dapat menonaktifkan akun sendiri.',res.status);
    }
    if (res.status===409 && path.startsWith('operations/')) throw new AdminError('Status sudah berubah. Muat ulang sebelum melanjutkan.',res.status);
    if (messages[res.status]) throw new AdminError(messages[res.status],res.status);
    throw new Error();
  }
  return res.json();
}
function field(label,node) {
  return el('label','bk-field',label,node);
}
function select(name,options) {
  const node = el('select','bk-input');
  node.name=name;
  for (const [key,text] of Object.entries(options)) node.add(new Option(text,key));
  return node;
}
function input(name,maxLength=128) {
  return Object.assign(el('input','bk-input'),{name,maxLength,autocomplete:'off'});
}
const query = {users:{page:1,limit:20},audit:{page:1,limit:20}};
let page, revision = 0;
function resetFilters() {
  query[page]={page:1,limit:20};
  setup();
  loadPage(true);
}
function setup() {
  filters.replaceChildren();
  if (!query[page]) return;
  const users = page==='users';
  const form = el('form','bk-card filters');
  const fields = users?[
    ['Nama atau email',input('search',100)],['Paket',select('plan',{'':'Semua paket',...plans})],
    ['Status',select('status',{'':'Semua status',active:'Aktif',disabled:'Nonaktif'})],
    ['Urutkan',select('sort',{created_at:'Pendaftaran',name:'Nama',email:'Email',plan:'Paket',status:'Status',
      trial_ends_at:'Akhir trial',plan_expires_at:'Akhir paket',workspaces:'Workspace',accounts:'Akun',posts:'Post'})],
    ['Urutan',select('order',{desc:'Menurun',asc:'Menaik'})]
  ]:[
    ['Tindakan',select('action',{'':'Semua tindakan',...actions})],['ID target',input('target_id')],
    ['ID pelaku',input('actor_user_id')],['Jenis target',input('target_type')]
  ];
  fields.push(['Baris per halaman',select('limit',{10:'10',20:'20',50:'50',100:'100'})]);
  fields.forEach(([label,node])=>{
    if (query[page][node.name]!=null) node.value=query[page][node.name];
    form.append(field(label,node));
  });
  const apply = button('Terapkan',null,true);
  apply.type='submit';
  form.setAttribute('aria-label',users?'Filter pengguna':'Filter audit log');
  form.autocomplete='off';
  form.append(el('div','bk-row',apply,button('Atur ulang',resetFilters)));
  form.onsubmit = e=>{
    e.preventDefault();
    query[page]={...Object.fromEntries(new FormData(form)),page:1};
    loadPage(true);
  };
  filters.append(form);
}
function list(result) {
  const {data,total,page:index,total_pages:pages} = result;
  const users = page==='users';
  if (!Array.isArray(data)) throw new Error();
  if (!data.length) {
    const filtered = Object.entries(query[page]).some(([key,value])=>
      !['limit','page','sort','order'].includes(key) && String(value).trim());
    const heading = users?'Daftar pengguna':'Aktivitas terbaru';
    if (!filtered) return box(heading,help(users?'Belum ada pengguna.':'Belum ada aktivitas tercatat.'));
    return box(heading,help('Tidak ada hasil yang cocok. Ubah pencarian atau atur ulang filter.'),
      button('Atur ulang filter',resetFilters));
  }
  const move = delta=>{query[page].page=index+delta;loadPage(true);};
  const prev=button('Sebelumnya',()=>move(-1)), next=button('Berikutnya',()=>move(1));
  prev.disabled=index<=1;
  next.disabled=index>=pages;
  return box(users?'Daftar pengguna':'Aktivitas terbaru',
    users?usersTable(data):auditTable(data),
    el('div','between',help(amount(total)+' hasil · Halaman '+index+' dari '+pages),el('div','bk-row',prev,next)));
}
async function loadPage(focus=false) {
  const seq=++revision;
  const params=query[page];
  out.replaceChildren();
  notice.textContent='Memuat '+$('title').textContent.toLowerCase()+'…';
  out.setAttribute('aria-busy','true');
  $('reload').disabled=true;
  const apply = filters.querySelector('[type=submit]');
  if (apply) apply.disabled=true;
  try {
    const result=await api(page==='operations'?'summary?view=operations':params?(page==='users'?'users':'audit-logs')+'?'+new URLSearchParams(params):'summary');
    if (seq!==revision) return;
    notice.textContent='';
    if (params && result.total_pages>0 && result.page>result.total_pages && params.page!==result.total_pages) {
      params.page=result.total_pages;
      return loadPage(focus);
    }
    out.replaceChildren(...(page==='operations'?operationsView(result.data):params?[list(result)]:summary(result.data)));
    if (params) notice.textContent=amount(result.total)+' hasil'+(page==='audit'?' · Urutan terbaru · Isi alasan dan data mentah disembunyikan.':'');
  } catch(err) {
    if (seq!==revision) return;
    notice.textContent=err instanceof AdminError?err.message:'Data belum dapat dimuat. Coba lagi.';
    out.replaceChildren(button('Coba lagi',()=>loadPage(true)));
  } finally {
    if (seq===revision) {
      out.removeAttribute('aria-busy');
      $('reload').disabled=false;
      if (apply) apply.disabled=false;
      if(focus && !$('detail').open && !filters.contains(document.activeElement)) out.focus();
    }
  }
}
function menu(show) {
  $('toggle').setAttribute('aria-expanded',String(show));
  $('sidebar').classList.toggle('open',show);
}
$('toggle').onclick=()=>menu(!$('sidebar').classList.contains('open'));
$('sidebar').addEventListener('keydown',e=>{if(e.key==='Escape' && $('sidebar').classList.contains('open')){menu(false);$('toggle').focus();}});
$('reload').onclick=()=>loadPage(true);
document.addEventListener('focusin',event=>{
  if (!$('sidebar').contains(event.target)) menu(false);
});
document.addEventListener('pointerdown',event=>{
  if (!$('sidebar').contains(event.target)) menu(false);
});
function navigate() {
  const link = links.find(item=>item.hash===location.hash) || links[0];
  links.forEach(item=>item.removeAttribute('aria-current'));
  link.setAttribute('aria-current','page');
  menu(false);
  page=link.hash.slice(1);
  $('title').textContent=link.textContent;
  document.title=link.textContent+' · Admin BeresKonten';
  setup();
  if (location.hash && !$('detail').open) $('title').focus();
  window.scrollTo(0,0);
  loadPage();
}
window.addEventListener('hashchange',navigate);
links.forEach(link=>link.onclick=()=>{if(location.hash===link.hash){menu(false);$('title').focus();}});
`;
