import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { icon, platformIcon } from '../../../packages/ui/src/dashboard-icons.js';

const number = n => n == null || n === '' || !Number.isFinite(Number(n)) ? '—' : Number(n).toLocaleString('id-ID');
const link = (href, label) => `<a class="ov-link" href="${href}">${label}${icon('right')}</a>`;
const button = (href, label, primary = false) =>
  `<a class="bk-button${primary ? ' bk-button--primary' : ''}" href="${href}">${label}</a>`;
const panel = (title, action, body, id = '') => `<section class="bk-card ov-panel"${id ? ` id="${id}" tabindex="-1" aria-label="${esc(title)}"` : ''}>
  <div class="ov-head"><h2 class="bk-heading">${title}</h2>${action}</div>${body}</section>`;
const note = message => `<p class="bk-help">${message}</p>`;
const platform = key => ({instagram:'Instagram',facebook:'Facebook',youtube:'YouTube',threads:'Threads',
  tiktok:'TikTok',linkedin:'LinkedIn',telegram:'Telegram',pinterest:'Pinterest',x:'X'})[key] || key || 'Akun sosial';

function metrics(counts, accounts, dev) {
  const items = dev ? [
    ['Kunci API',counts.apiKeys,'key'],['Akun sosial',accounts,'user'],
    ['Terjadwal',counts.scheduled,'clock'],['Gagal',counts.failed,'alert']
  ] : [
    ['Terjadwal',counts.scheduled,'clock'],['Tayang',counts.published,'check'],
    ['Draf',counts.draft,'edit'],['Gagal',counts.failed,'alert']
  ];
  return `<dl class="ov-metrics" aria-label="Ringkasan">
    ${items.map(([label,value,glyph])=>`<div class="bk-card ov-metric${glyph==='alert' && value>0?' ov-failed':''}">
      <dt>${icon(glyph)}${label}</dt><dd>${number(value)}</dd></div>`).join('')}
  </dl>`;
}

function accounts(destinations) {
  const rows = destinations.slice(0,5).map(d => {
    const username = String(d.username || '').replace(/^@/,'');
    const name = d.name || (username && '@'+username) || platform(d.platform);
    return `<li><span class="ov-platform" aria-hidden="true">${platformIcon(d.platform)}</span>
      <div><b>${esc(name)}</b>${note(esc(platform(d.platform))+(username && d.name?' · @'+esc(username):''))}</div></li>`;
  }).join('');
  return panel('Akun sosial · '+number(destinations.length),link('/dashboard/accounts','Kelola'),
    rows ? `<ul>${rows}</ul>` + (destinations.length>5 ? link('/dashboard/accounts','Lihat semua akun') : '') :
      note('Hubungkan akun sosial untuk mulai menjadwalkan post.')+button('/dashboard/accounts','Hubungkan akun'));
}

function schedule(posts, counts, time) {
  const upcoming = posts.filter(p=>p.status==='scheduled' && Number.isFinite(Date.parse(p.scheduled_at)))
    .sort((a,b)=>Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at)).slice(0,4);
  const rows = upcoming.map(p=>`<li><div>
    <time datetime="${esc(p.scheduled_at)}">${esc(time(p.scheduled_at))} WIB</time>
    <p class="ov-copy">${esc(p.text || 'Post tanpa caption')}</p></div></li>`).join('');
  const limited = counts.total > posts.length;
  // Both legacy onboarding choices land here. Keep both destinations in this panel.
  return panel('Jadwal tayang',link('/dashboard/calendar','Buka kalender'),
    (limited ? note('Jadwal dari '+number(posts.length)+' post terbaru. Buka kalender untuk jadwal lengkap.') : '') +
    (rows ? `<ol>${rows}</ol>` : note(counts.scheduled ? 'Lihat jadwal lainnya di kalender.' : 'Belum ada post terjadwal.')) +
    `<div class="bk-row">${button('/dashboard/compose','Buat post',true)}${button('/dashboard/queue','Lihat antrean')}</div>`, 'buat-post');
}

function activityChart(activity) {
  if (activity.some(item=>item.count==null || !Number.isFinite(Number(item.count)))) {
    return panel('Aktivitas 30 hari',link('/dashboard/stats','Statistik'),note('Sebagian data aktivitas belum tersedia. Periksa Statistik.'));
  }
  const total = activity.reduce((sum,item)=>sum+Number(item.count),0);
  const peak = Math.max(1,...activity.map(item=>Number(item.count)));
  const bars = activity.map(({day,count})=>`<span title="${esc(day)} · ${number(count)} post">
    <i style="height:${100*Number(count)/peak}%"></i></span>`).join('');
  const dayLabel = day => new Date(day+'T00:00:00Z').toLocaleDateString('id-ID',{day:'numeric',month:'short',timeZone:'UTC'});
  return panel('Aktivitas 30 hari',link('/dashboard/stats','Statistik'),
    total ? `<p><b>${number(total)} post</b> dibuat</p>
      <div role="img" aria-label="Jumlah post dibuat per hari, tertinggi ${number(peak)} post. Buka rincian harian di bawah grafik.">
        <div class="ov-bars">${bars}</div>
        <div class="ov-range"><span>${dayLabel(activity[0].day)}</span><span>${dayLabel(activity[activity.length-1].day)}</span></div>
      </div>
      <details><summary>Rincian harian</summary><ul tabindex="0" aria-label="Jumlah post per hari">${activity.map(row=>`<li><time datetime="${esc(row.day)}">${esc(dayLabel(row.day))}</time><span>${number(row.count)} post</span></li>`).join('')}</ul></details>` : note('Belum ada post yang dibuat dalam 30 hari terakhir.'));
}

function tools(counts) {
  return panel('Integrasi developer',link('/docs/api','Dokumentasi API'),
    note(counts.apiKeys ? 'Kelola kunci API dan koneksi asisten AI.' : 'Buat kunci API untuk menghubungkan aplikasi. Integrasi AI tersedia melalui MCP.')+
    `<div class="bk-row">${button('/dashboard/api-key','Kelola kunci API',true)}${button('/dashboard/mcp','MCP Server')}
    ${link('/docs/mcp','Panduan MCP')}${link('/docs/api/webhook','Panduan webhook')}</div>`);
}

export function overview({user,counts={},destinations=[],posts=[],activity=[]}, statuses, time) {
  const dev = user?.mode === 'developer';
  const recent = posts.slice(0,5).map(p=>`<li><div><p class="ov-copy">${esc(p.text || 'Post tanpa caption')}</p>
    ${note('Dibuat '+esc(time(p.created_at))+' WIB')}</div>
    <span class="ov-status${p.status==='failed'?' bk-error':p.status==='published'?' bk-success':''}">${esc(statuses[p.status] || p.status || '—')}</span></li>`).join('');
  const history = panel('Post terbaru',link('/dashboard/queue?view=history','Riwayat'),
    recent ? `<ul>${recent}</ul>` : note('Post yang kamu buat akan muncul di sini.'));
  return `${metrics(counts,destinations.length,dev)}
    ${counts.failed ? `<div class="ov-warning">${icon('alert')}<span>${number(counts.failed)} post gagal tayang.</span>${link('/dashboard/queue?view=history','Periksa riwayat')}</div>` : ''}
    <div class="ov-grid">
      <div class="bk-stack">${dev ? tools(counts) : ''}${schedule(posts,counts,time)}${history}</div>
      <div class="bk-stack">${accounts(destinations)}${activityChart(activity)}
        ${panel('Ringkasan konten','',`<p>${number(counts.total)} post · ${number(counts.published)} tayang · ${number(counts.draft)} draf</p>`)}
      </div>
    </div>`;
}
