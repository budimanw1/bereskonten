import { stats } from './dashboard-stats.js';
import { statsStyles } from './dashboard-stats-styles.js';
import { links } from './dashboard-links.js';
import { linksStyles } from './dashboard-links-styles.js';
import { ideas } from './dashboard-ideas.js';
import { ideasStyles } from './dashboard-ideas-styles.js';
import { inbox } from './dashboard-inbox.js';
import { inboxStyles } from './dashboard-inbox-styles.js';
import { calendar } from './dashboard-calendar.js';
import { calendarStyles } from './dashboard-calendar-styles.js';
import { queue } from './dashboard-queue.js';
import { queueStyles } from './dashboard-queue-styles.js';
import { overview } from './dashboard-overview.js';
import { overviewStyles } from './dashboard-overview-styles.js';
import { shellPage } from '../../../packages/ui/src/shell.js';
import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { pageStyles } from '../../../packages/ui/src/dashboard-page-styles.js';

const titles = {overview:'Dasbor',compose:'Buat post',queue:'Antrean',calendar:'Kalender',ideas:'Papan ide',links:'Tautan',inbox:'Kotak masuk',stats:'Statistik'};
const statuses = {scheduled:'Terjadwal',published:'Tayang',draft:'Draf',failed:'Gagal',publishing:'Diproses',action_required:'Perlu tindakan',retry_wait:'Menunggu coba lagi',pending:'Menunggu',cancelled:'Dibatalkan'};
const card = (title,body) => `<section class="db-card"><h2>${title}</h2>${body}</section>`;
const action = (url,label) => `<a class="db-action" href="${esc(url)}">${label}</a>`;
const empty = label => `<p class="db-muted">${label}</p>`;
const field = (name,label,type='text',attrs='required') => `<label>${label}<input name="${name}" type="${type}" ${attrs}></label>`;
const time = value => value ? new Date(value).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}) : '—';

function compose({destinations}) {
  if (!destinations.length) return card('Akun tujuan',empty('Hubungkan akun sosial untuk mulai menjadwalkan konten.')+action('/dashboard/accounts','Hubungkan akun'));
  return `<form class="db-card" method="post" action="/dashboard/schedule">
    <label>Akun tujuan<select required name="destination_id"><option value="">Pilih akun</option>${destinations.map(d=>`<option value="${esc(d.id)}">${esc(d.name||d.username||d.id)} · ${esc(d.platform)}</option>`).join('')}</select></label>
    <label>Caption<textarea required name="caption" rows="7" maxlength="2200"></textarea></label>
    ${field('media_url','URL media (opsional)','url','placeholder="https://"')}
    ${field('scheduled_at','Jadwal tayang (WIB) · Kosongkan untuk tayang sekarang','datetime-local','step="60"')}
    <div><button>Jadwalkan</button></div></form>`;
}

const panels = {overview,compose,queue,ideas,calendar,links,inbox,stats};

export function dashboardHomeHtml(model) {
  const {user,error,ok} = model;
  const page = panels[model.page] ? model.page : 'overview';
  if (page === 'stats') {
    return shellPage({title:titles.stats, active:'main-stats', user, scheduled:model.counts?.scheduled,
      pageStyles:statsStyles, body:stats(model,statuses,time)});
  }
  if (page === 'links') {
    return shellPage({
      title:'Tautan singkat', active:'main-links', user, scheduled:model.counts?.scheduled,
      pageStyles:linksStyles, body:links(model)
    });
  }
  if (page === 'ideas') {
    return shellPage({
      title: titles.ideas, active: 'main-ideas', user, scheduled: model.counts?.scheduled,
      pageStyles: ideasStyles, body: ideas(model)
    });
  }
  if (page === 'inbox') {
    return shellPage({
      title: titles.inbox, active: 'main-inbox', user, scheduled: model.counts?.scheduled,
      pageStyles: inboxStyles, body: inbox(model, time)
    });
  }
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
