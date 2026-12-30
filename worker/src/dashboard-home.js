import { shellPage } from './shell.js';
import { escapeUI as esc } from './ui-system.js';
import { pageStyles } from './dashboard-page-styles.js';

const titles = {overview:'Dasbor',compose:'Buat post',queue:'Antrean',calendar:'Kalender',ideas:'Papan ide',links:'Tautan',inbox:'Kotak masuk',stats:'Statistik'};
const statuses = {scheduled:'Terjadwal',published:'Tayang',draft:'Draf',failed:'Gagal',publishing:'Diproses',action_required:'Perlu tindakan',retry_wait:'Menunggu coba lagi',pending:'Menunggu',cancelled:'Dibatalkan'};
const card = (title,body) => `<section class="db-card"><h2>${title}</h2>${body}</section>`;
const action = (url,label) => `<a class="db-action" href="${esc(url)}">${label}</a>`;
const empty = label => `<p class="db-muted">${label}</p>`;
const hidden = (key,value) => `<input type="hidden" name="${key}" value="${esc(value || '')}">`;
const field = (name,label,type='text',attrs='required') => `<label>${label}<input name="${name}" type="${type}" ${attrs}></label>`;
const form = (key,body,label,ws,id) => `<form method="post" class="db-row">${hidden('action',key)}${hidden('workspace_id',ws)}${hidden('id',id)}${body}<button>${label}</button></form>`;
const time = value => value ? new Date(value).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}) : '—';
const table = (heads,rows) => `<div class="db-scroll" tabindex="0" role="region" aria-label="Tabel ${heads[0]}"><table><thead><tr>${heads.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

function overview({user,counts,destinations,posts=[],activity=[]}) {
  const dev = user?.mode === 'developer';
  const recent = posts.slice(0,5).map(p=>`<article><small>${time(p.scheduled_at||p.published_at||p.created_at)} · ${esc(statuses[p.status]||p.status)}</small><p>${esc(p.text||'—')}</p></article>`).join('') || empty('Belum ada aktivitas.');
  const accounts = destinations.slice(0,6).map(d=>`<article><p><b>${esc(d.name||d.username||d.id)}</b></p><small>${esc(d.platform)}${d.username?' · '+esc(d.username):''}</small></article>`).join('') || empty('Belum ada akun tersambung.');
  if (dev) return `<div class="db-two">
    ${card('Kunci API',`<strong>${counts.apiKeys}</strong><p class="db-muted">Kunci API milikmu</p>${action('/dashboard/api-key','Kelola kunci API')}`)}
    ${card('MCP Server',`<p>Hubungkan asisten AI untuk mengelola konten dari percakapan.</p><div class="db-row">${action('/dashboard/mcp','Hubungkan AI')}${action('/docs/mcp','Panduan MCP')}</div>`)}
    ${card('Integrasi',`<p>${destinations.length} akun sosial terhubung</p><div class="db-row">${action('/dashboard/accounts','Kelola akun sosial')}${action('/docs/api','Dokumentasi API')}${action('/docs/api/webhook','Panduan webhook')}</div>`)}
    ${card('Status publikasi',`<p>${counts.scheduled} terjadwal · ${counts.published} tayang · ${counts.failed} gagal</p>${action('/dashboard/queue','Lihat antrean')}`)}
    </div>${card('Aktivitas konten terbaru',recent)}`;
  return `<div class="db-grid db-stats">${['scheduled','published','draft','failed'].map(k=>card(statuses[k],`<strong>${counts[k]}</strong>`)).join('')}</div>
    <div class="db-two">${card('Ringkasan konten',`<p>${counts.total} post · ${destinations.length} akun sosial</p><div class="db-row">${action('/dashboard/compose','Buat post')}${action('/dashboard/calendar','Kalender')}${action('/dashboard/queue','Lihat antrean')}</div>`)}
    ${card('Post dibuat dalam 30 hari terakhir',activity.length?series(activity,'count','Post'):empty('Belum ada data performa.'))}</div>
    <div class="db-two">${card('Jadwal & aktivitas terakhir',recent)}${card('Akun sosial',accounts+action('/dashboard/accounts','Kelola akun sosial'))}</div>`;
}

function compose({destinations}) {
  if (!destinations.length) return card('Akun tujuan',empty('Hubungkan akun sosial untuk mulai menjadwalkan konten.')+action('/dashboard/accounts','Hubungkan akun'));
  return `<form class="db-card" method="post" action="/dashboard/schedule">
    <label>Akun tujuan<select required name="destination_id"><option value="">Pilih akun</option>${destinations.map(d=>`<option value="${esc(d.id)}">${esc(d.name||d.username||d.id)} · ${esc(d.platform)}</option>`).join('')}</select></label>
    <label>Caption<textarea required name="caption" rows="7" maxlength="2200"></textarea></label>
    ${field('media_url','URL media (opsional)','url','placeholder="https://"')}
    ${field('scheduled_at','Jadwal tayang (WIB) · Kosongkan untuk tayang sekarang','datetime-local','step="60"')}
    <div><button>Jadwalkan</button></div></form>`;
}

function queue({posts,number=1,pages=1,queueView='scheduled',queueCounts={scheduled:0,history:0}}) {
  const tab = (view,label) => `<a class="db-action${queueView===view?' db-switch-on':''}" href="?view=${view}"${queueView===view?' aria-current="page"':''}>${label} · ${queueCounts[view]}</a>`;
  const switcher = `<nav class="db-row" aria-label="Jenis antrean">${tab('scheduled','Terjadwal')}${tab('history','Riwayat')}</nav>`;
  const title = (queueView==='history'?'Riwayat':'Terjadwal')+' · '+queueCounts[queueView];
  return card(title,switcher+(posts.length ? table(['Konten','Akun','Platform','Jadwal (WIB)','Status'],posts.map(p=>{const t=p.targets||[];return [esc(p.text||'—'),t.map(x=>esc(x.name+(x.username&&x.name!==x.username?' ('+x.username+')':''))).join('<br>')||'—',t.map(x=>esc(x.platform)).join('<br>')||'—',time(p.scheduled_at||p.published_at),esc(statuses[p.status]||p.status)]}))+
    `<nav class="db-row" aria-label="Halaman antrean">${number>1?action('?view='+queueView+'&page='+(number-1),'Sebelumnya'):''}<span>Halaman ${number} dari ${pages}</span>${number<pages?action('?view='+queueView+'&page='+(number+1),'Berikutnya'):''}</nav>` : empty(queueView==='history'?'Belum ada riwayat post.':'Belum ada post terjadwal.')+action('/dashboard/compose','Buat post')));
}

function ideas({board}) {
  const {columns,workspace_id:ws} = board;
  const picker = current => `<label>Kolom<select name="column_id" required>${columns.map(c=>`<option value="${esc(c.id)}" ${current===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>`;
  return card('Kelola papan',form('column',field('name','Nama kolom'),'Tambah kolom',ws)+(columns.length?form('add',field('text','Ide baru')+picker(),'Tambah ide',ws):''))+
    `<div class="db-board">${columns.map(c=>card(esc(c.name)+' · '+c.ideas.length,c.ideas.map(i=>`<article><p>${esc(i.text)}</p>${columns.length>1?form('move',picker(c.id),'Pindahkan',ws,i.id):''}</article>`).join('')||empty('Belum ada ide.'))).join('')}</div>`;
}

function series(rows,key,label) {
  const max = Math.max(1,...rows.map(r=>r[key]));
  return `<div class="db-series">${rows.map(r=>`<div><span>${esc(r.day)}</span><meter aria-label="${label} ${esc(r.day)}" min="0" max="${max}" value="${Number(r[key])}"></meter><b>${Number(r[key])}</b></div>`).join('')}</div>`;
}

function links({links,detail}) {
  const ws = links.workspace_id;
  return card('Buat tautan singkat',form('create',field('url','URL tujuan','url')+field('slug','Slug (opsional)','text',''),'Buat tautan',ws))+
    (detail?card(esc(detail.link.short_url),`<p>${detail.total_clicks} klik keseluruhan · Grafik 30 hari terakhir</p>${series(detail.daily,'clicks','Klik')}`):'')+
    card('Daftar tautan',links.data.length?table(['Tautan','Tujuan','Klik','Rincian'],links.data.map(l=>[action(l.short_url,esc(l.short_url)),esc(l.url),Number(l.clicks||0),action('?workspace_id='+encodeURIComponent(ws)+'&link='+encodeURIComponent(l.id),'Statistik')])):empty('Belum ada tautan.'));
}

function inbox({rules}) {
  const ws = rules.workspace_id;
  return card('Automasi komentar',empty('Kirim pesan otomatis saat komentar memuat kata kunci.')+
    form('create',`<label>Platform<select name="platform"><option value="instagram">Instagram</option><option value="facebook">Facebook</option></select></label>${field('keyword','Kata kunci')}<label>Pesan balasan<textarea required name="reply" rows="2"></textarea></label>`,'Aktifkan',ws))+
    card('Daftar automasi',rules.data.length?table(['Platform','Kata kunci','Balasan','Status','Aksi'],rules.data.map(a=>[esc(a.platform),esc(a.keyword),esc(a.reply),a.enabled?'Aktif':'Nonaktif',form('toggle',hidden('enabled',a.enabled?'0':'1'),a.enabled?'Nonaktifkan':'Aktifkan',ws,a.id)])):empty('Belum ada automasi.'));
}

function calendar({month,calendar,destinations,report}) {
  const first = new Date(month+'-01T00:00:00Z');
  const offset = n => new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+n,1)).toISOString().slice(0,7);
  const length = new Date(Date.parse(offset(1)+'-01')-86400000).getUTCDate();
  const title = first.toLocaleDateString('id-ID',{month:'long',year:'numeric',timeZone:'UTC'});
  const cells = Array.from({length},(_,i)=>{
    const day = month+'-'+String(i+1).padStart(2,'0');
    const events = calendar.days[day] || [];
    return `<div class="db-day" ${i===0?'style="grid-column-start:'+((first.getUTCDay()+6)%7+1)+'"':''}><b>${i+1}</b>${events.map(e=>`<article><small>${time(e.scheduled_at||e.created_at)} · ${esc(statuses[e.status]||e.status)}</small><p>${esc(e.text)}</p></article>`).join('')}</div>`;
  }).join('');
  return card(title,`<div class="db-row">${action('?month='+offset(-1),'Bulan lalu')}${action('?month='+offset(1),'Bulan depan')}<span>${calendar.total} post · WIB</span></div>
    <div class="db-scroll" tabindex="0" role="region" aria-label="Kalender bulanan"><div class="db-month">${['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(d=>'<b>'+d+'</b>').join('')}${cells}</div></div>`)+
    card('Impor CSV',`${report?`<p role="status">${report.created} berhasil, ${report.failed} gagal. ${report.rows?'Periksa baris '+esc(report.rows):''}</p>`:''}
    <p>Header CSV <code>text,scheduled_at,destination_ids,media_url</code>. URL media opsional. Pisahkan ID tujuan dengan titik koma.</p>
    <details><summary>ID akun tujuan</summary>${destinations.map(d=>`<p>${esc(d.name||d.username)} · ${esc(d.platform)} · <code>${esc(d.id)}</code></p>`).join('')||empty('Belum ada akun.')}</details>
    <form class="db-row" method="post" enctype="multipart/form-data">${hidden('action','import')}${field('csv','Berkas CSV','file','accept=".csv,text/csv" required')}<button>Impor jadwal</button></form>`);
}

const panels = {overview,compose,queue,ideas,calendar,links,inbox,
  stats: ({activity}) => card('Post dibuat dalam 30 hari terakhir',series(activity,'count','Post'))};

export function dashboardHomeHtml(model) {
  const {user,error,ok} = model;
  const page = panels[model.page] ? model.page : 'overview';
  const notice = error ? `<p role="alert">${esc(error)}</p>${action('/dashboard/'+page,'Kembali')}` :
    ok && page !== 'calendar' ? `<p role="status">${page==='overview'?'Konten terjadwal.':'Perubahan tersimpan.'}</p>` : '';
  return shellPage({scheduled:model.counts?.scheduled,title:page==='overview' && user?.mode==='developer'?'Dasbor developer':titles[page],active:'main-'+page,user,pageStyles,
    body:`<div class="db">${notice}${error?'':panels[page](model)}</div>`});
}
