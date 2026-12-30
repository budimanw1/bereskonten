import { calendar } from './dashboard-calendar.js';
import { calendarStyles } from './dashboard-calendar-styles.js';
import { queue } from './dashboard-queue.js';
import { queueStyles } from './dashboard-queue-styles.js';
import { overview } from './dashboard-overview.js';
import { overviewStyles } from './dashboard-overview-styles.js';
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

function compose({destinations}) {
  if (!destinations.length) return card('Akun tujuan',empty('Hubungkan akun sosial untuk mulai menjadwalkan konten.')+action('/dashboard/accounts','Hubungkan akun'));
  return `<form class="db-card" method="post" action="/dashboard/schedule">
    <label>Akun tujuan<select required name="destination_id"><option value="">Pilih akun</option>${destinations.map(d=>`<option value="${esc(d.id)}">${esc(d.name||d.username||d.id)} · ${esc(d.platform)}</option>`).join('')}</select></label>
    <label>Caption<textarea required name="caption" rows="7" maxlength="2200"></textarea></label>
    ${field('media_url','URL media (opsional)','url','placeholder="https://"')}
    ${field('scheduled_at','Jadwal tayang (WIB) · Kosongkan untuk tayang sekarang','datetime-local','step="60"')}
    <div><button>Jadwalkan</button></div></form>`;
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

const panels = {overview,compose,queue,ideas,calendar,links,inbox,
  stats: ({activity}) => card('Post dibuat dalam 30 hari terakhir',series(activity,'count','Post'))};

export function dashboardHomeHtml(model) {
  const {user,error,ok} = model;
  const page = panels[model.page] ? model.page : 'overview';
  if (page === 'calendar') {
    return shellPage({
      title: titles.calendar, active: 'main-calendar', user, scheduled: model.counts?.scheduled,
      pageStyles: calendarStyles, body: calendar(model, statuses)
    });
  }
  if (page === 'queue') {
    return shellPage({
      title: titles.queue, active: 'main-queue', user, scheduled: model.counts?.scheduled,
      pageStyles: queueStyles, body: queue(model, statuses, time)
    });
  }
  if (page === 'overview') {
    const message = error ? `<p role="alert">${esc(error)}</p>` :
      ok ? '<p role="status">Konten terjadwal.</p>' : '';
    return shellPage({
      scheduled: model.counts?.scheduled,
      title: user?.mode === 'developer' ? 'Dasbor developer' : titles.overview,
      active: 'main-overview', user, pageStyles: overviewStyles,
      body: `<div class="bk-ui bk-stack bk-overview">${message}${error ? '' : overview(model, statuses, time)}</div>`
    });
  }
  const notice = error ? `<p role="alert">${esc(error)}</p>${action('/dashboard/'+page,'Kembali')}` :
    ok && page !== 'calendar' ? `<p role="status">${page==='overview'?'Konten terjadwal.':'Perubahan tersimpan.'}</p>` : '';
  return shellPage({scheduled:model.counts?.scheduled,title:page==='overview' && user?.mode==='developer'?'Dasbor developer':titles[page],active:'main-'+page,user,pageStyles,
    body:`<div class="db">${notice}${error?'':panels[page](model)}</div>`});
}
