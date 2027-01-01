import { displayAccount } from '../../../packages/ui/src/account-label.js';
import { compose } from './dashboard-compose.js';
import { composeStyles } from './dashboard-compose-styles.js';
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
const statuses = {scheduled:'Terjadwal',published:'Tayang',draft:'Draf',failed:'Gagal',publishing:'Diproses',action_required:'Perlu tindakan',retry_wait:'Menunggu coba lagi',pending:'Menunggu',cancelled:'Dibatalkan',partially_published:'Sebagian tayang',unknown:'Hasil belum pasti'};
const action = (url,label) => `<a class="db-action" href="${esc(url)}">${label}</a>`;
const time = value => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}) : '—';


const panels = {overview,compose,queue,ideas,calendar,links,inbox,stats};

export function dashboardHomeHtml(model) {
  model = { ...model };
  for (const key of ['destinations', 'automationAccounts']) {
    if (Array.isArray(model[key])) model[key] = model[key].map(displayAccount);
  }
  for (const key of ['posts', 'statsPosts']) {
    if (Array.isArray(model[key])) model[key] = model[key].map(post =>
      Array.isArray(post.targets) ? { ...post, targets: post.targets.map(displayAccount) } : post);
  }
  const {user,error,ok} = model;
  const page = panels[model.page] ? model.page : 'overview';
  if (page === 'compose') {
    return shellPage({title:titles.compose, active:'main-compose', user, scheduled:model.counts?.scheduled,
      pageStyles:composeStyles, body:compose(model)});
  }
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
    const message = error ? `<div class="bk-card bk-stack" role="alert"><p>${esc(error)}</p><a class="bk-button" href="/dashboard">Muat ulang dasbor</a></div>` :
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
