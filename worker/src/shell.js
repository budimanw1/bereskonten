// One navigation tree and mobile drawer for the dashboard and all account pages.
import { A11Y_CSS } from './a11y-css.js';
import { dashboardStyles } from './dashboard-styles.js';
import { icon } from './dashboard-icons.js';
import { escapeUI as esc } from './ui-system.js';
import { accountStyles, accountClient } from './account-styles.js';

const sections = [
  ['Akun saya', [['settings','Profil & preferensi'], ['billing','Langganan'], ['affiliate','Afiliasi']]],
  ['Ruang kerja', [ ['workspaces','Workspace'], ['members','Anggota']]],
  ['Developer', [['api-key','API key'], ['integrations','Integrasi'], ['mcp','MCP']]],
];

function settingsMenu(active) {
  return `<details class="settings-nav"${active === 'overview' ? '' : ' open'}>
    <summary class="nav" aria-label="Pengaturan">${icon('gear')}<span>Pengaturan</span>${icon('down')}</summary>
    <nav aria-label="Pengaturan">${sections.map(([label, items]) => `
      <div class="group">${label}</div>
      ${items.map(([key, text]) => `<a class="nav${active === key ? ' on' : ''}" ${active === key ? 'aria-current="page"' : ''} href="/dashboard/${key}">${text}</a>`).join('')}`).join('')}
    </nav>
  </details>`;
}

function sidebar(total, active) {
  const home = active === 'overview';
  const target = href => !home && href.startsWith('#') ? '/dashboard' + href : href;
  const nav = (href, glyph, text) =>
    `<a class="nav${active === 'accounts' && href === '/dashboard/accounts' ? ' on' : ''}" href="${target(href)}" ${active === 'accounts' && href === '/dashboard/accounts' ? 'aria-current="page"' : ''} title="${text}" aria-label="${text}">${icon(glyph)}<span>${text}</span></a>`;
  return `<aside id="side" aria-label="Navigasi utama">
    <button id="nav-close" type="button" aria-label="Tutup menu">${icon('x')}</button>
    <a href="/dashboard" class="brand" aria-label="BeresKonten"><img src="/bereskonten-app.png" alt=""><b>Beres<span>Konten</span></b></a>
    <a class="primary" href="${target('#buat-post')}" aria-label="Buat post">${icon('plus')}<span>Buat post</span></a>
    <div class="side-menu">
      <nav>
        <div class="group">Ruang kerja</div>
        ${nav('#dasbor','dash','Dasbor')}
        ${nav('#post-terakhir','list','Antrean')}
        ${nav('#kalender','calendar','Kalender')}
        ${nav('#ide','idea','Papan ide')}
        ${nav('#media','photo','Pustaka media')}
        ${nav('#tautan','link','Tautan singkat')}
        <div class="group">Aktivitas</div>
        ${nav('/dashboard/accounts','user','Akun sosial')}
        ${nav('#linimasa','feed','Linimasa')}
        ${nav('#aktivitas','chart','Statistik')}
      </nav>
      <div class="foot">
        ${nav('#akun','link','Koneksi akun')}
        ${settingsMenu(active)}
        ${nav('#panduan','user','Panduan & akses')}
      </div>
      ${home ? `<div class="side-info">${Number(total)} akun terhubung</div>` : nav('/auth/logout','user','Keluar')}
    </div>
  </aside>`;
}


export const shellStyles = `
${A11Y_CSS}
${dashboardStyles}
/* Keep the brand, composer and drawer close button outside the scroll area. */
#side{overflow:hidden;overflow:clip}
#side .side-menu{
  display:flex;flex-direction:column;flex:1 1 auto;min-height:0;
  overflow-y:auto;overflow-x:hidden;overscroll-behavior-y:contain;
  scroll-padding-block:1rem;scrollbar-width:thin;
  margin-inline-end:-10px;padding-inline-end:10px;
}
#side .side-menu>*{flex:none}
#side .side-menu>nav{flex:1 0 auto}
#side .brand{min-height:4.5rem}
#side a:focus-visible,#side summary:focus-visible{outline-offset:-3px}
#nav-close{display:none}
.settings-nav summary{cursor:pointer;list-style:none}
.settings-nav summary::-webkit-details-marker{display:none}
.settings-nav summary svg:last-child{margin-left:auto}
.settings-nav[open] summary svg:last-child{transform:rotate(180deg)}
.settings-nav .group{font-size:.75rem;letter-spacing:.06em;margin:1rem .75rem .25rem}
.settings-nav a.nav{padding:.47rem .85rem;font-size:.875rem;min-height:2.5rem}
.settings-nav a.on{box-shadow:inset 3px 0 var(--bk-pink)}
.slim .settings-nav :is(nav,summary svg:last-child){display:none}
#side a,#side summary{border-radius:var(--bk-field)}
#side .primary{background:var(--bk-action);box-shadow:inset 0 0 0 1px #f374a4}
#side .primary:hover{background:var(--bk-hover)}
#side .nav.on{box-shadow:inset 3px 0 #ff77ae}
#side .brand img{flex:none}
main#konten:focus{outline:0!important;box-shadow:none!important}
#view button:focus-visible,#view .stat:focus-visible,dialog button:focus-visible{outline-offset:-3px}
#view :is(.tiny,.date-link,.paging button,.ico){min-height:2rem}
#view button.plain, #view a.plain{min-height:1.6rem}
#view .cal .day:focus-visible{outline-offset:0}
#view .cal .day[aria-pressed=true]{text-decoration:underline;text-underline-offset:.16em}
#view .cal .dots i{outline:1px solid currentColor}
#view td .title{text-decoration:underline;text-decoration-color:transparent}
#view td .title:hover{text-decoration-color:currentColor}
#view .title:focus-visible{outline-offset:-2px}
#view .stat.active{box-shadow:inset 0 -3px var(--accent)}
#view .stat strong{max-width:100%;position:relative;z-index:1;width:max-content;background:white}
#view :is(.stat,.box){border-radius:var(--bk-radius)}
#view .day.mark{background:var(--bk-action)}
#view .cal{min-width:0}
#view .week{grid-template-columns:repeat(7,minmax(0,1fr))}
#view .day{width:min(100%,2rem);min-width:24px}
#view .row,.channels .between{min-width:0}
#view .tablewrap{padding:2px}
#view .network{line-height:1.45}
#view .tag{line-height:1.45}
#view .plain.rose{text-decoration:underline;text-underline-offset:3px}
#view .boxt{flex-wrap:wrap}
#popup{scroll-padding-block:1rem}
#popup #close{z-index:1}
@media(max-width:1050px){
  #nav-close{display:grid;place-items:center;position:absolute;top:1.45rem;right:.6rem;background:#32456d;color:white;border:none;padding:.4rem;min-width:36px;min-height:36px}
  #side .brand{font-size:1.12rem}
  #side .brand img{width:32px;height:32px}
  body.open .float{display:none}
  .float{bottom:max(.65rem,env(safe-area-inset-bottom))}
  body:has(#view :focus-visible) .float{position:static;margin:0 1rem 1rem}
}
@media(max-width:420px){
  header{gap:4px;padding:0 10px}
  header .workspace{gap:4px}
  header .workspace .coffee{display:none}
  #view .stat{padding:10px}
  #view .stat .row{font-size:.875rem;flex-wrap:wrap}
  #view .stamp{width:25px;height:25px}
  .channels .between,.calfooter{flex-wrap:wrap}
  #view .stat .spark{width:40%}
  td .tag{white-space:normal;max-width:7rem;text-align:left}
  #view .tablewrap tr{grid-template-columns:minmax(0,1fr) minmax(0,6.6rem) 32px}
  #view td:nth-child(2){white-space:normal}
  #view .thumb{display:none}
  #view .network svg:not(:first-child){display:none}
}
`;

export function appFrame({ user, total, active = 'overview', counts = {} }) {
  const home = active === 'overview';
  const name = user?.name || user?.email || 'Profil';
  return `<a class="skip" href="#konten">Lewati ke konten utama</a>
<button id="shade" aria-label="Tutup navigasi" hidden></button>
${sidebar(total, active)}
<main id="konten" tabindex="-1">
  <header>
    <button class="ico" id="toggle" aria-controls="side" aria-label="Buka atau tutup navigasi">${icon('panel')}</button>
    <a class="plain with workspace" href="/dashboard/workspaces"><span class="coffee">${icon('coffee')}</span><span class="cut">Workspace</span>${icon('down')}</a>
    <div class="grow"></div>
    ${home ? `<button class="search" id="find" aria-label="Cari konten">${icon('search')}<span class="desk">Cari konten…</span><kbd>Ctrl K</kbd></button>
    <a class="ico ${counts.failed ? 'bell' : ''}" href="#post-terakhir" data-filter="failed" aria-label="${Number(counts.failed)||0} post gagal">${icon('bell')}</a>` : `<a class="plain rose with" href="/docs">${icon('idea')}Panduan</a>`}
    <div class="separator"></div>
    <a class="plain with" href="${home ? '#profil' : '/dashboard#profil'}" aria-label="Buka profil"><span class="profile">${esc(name.slice(0,2).toUpperCase())}</span><span class="cut labelname">${esc(name.split(/[ @]/)[0])}</span>${icon('down')}</a>
  </header>
`;
}

// Kept inside each page's closure so the drawer and dashboard can share menu().
export const shellClient = String.raw`
  const mobile = matchMedia('(max-width:1050px)');
  const side = $('side');
  const toggle = $('toggle');
  function menu(open) {
    const drawer = mobile.matches;
    const modal = drawer && open;
    const hadFocus = side.contains(document.activeElement);
    document.body.classList.toggle('open', modal);
    document.body.classList.toggle('slim', !drawer && !open);
    $('konten').inert = modal;
    side.inert = drawer && !open;
    $('shade').hidden = !modal;
    toggle.setAttribute('aria-expanded', String(open));
    if (modal) $('nav-close').focus();
    else if (drawer && hadFocus) toggle.focus();
  }
  toggle.onclick = () => menu(toggle.getAttribute('aria-expanded') !== 'true');
  $('shade').onclick = $('nav-close').onclick = () => { menu(false); toggle.focus(); };
  mobile.addEventListener('change', () => menu(!mobile.matches));
  document.addEventListener('keydown', e => {
    if (!document.body.classList.contains('open')) return;
    if (e.key === 'Escape') { menu(false); toggle.focus(); }
    if (e.key === 'Tab') {
      const items = [...side.querySelectorAll('a,summary,button')].filter(el => el.getClientRects().length);
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  menu(!mobile.matches);
  const settings = side.querySelector('details');
  if (settings) {
    settings.querySelector('summary').addEventListener('click', event => {
      if (document.body.classList.contains('slim')) {
        event.preventDefault();
        menu(true);
        settings.open = true;
      }
    });
    const current = side.querySelector('[aria-current]');
    if (current && !mobile.matches) side.scrollTop = Math.max(0, current.offsetTop - side.clientHeight * .68);
    settings.addEventListener('toggle', () => {
      if (settings.open) settings.querySelector('nav')?.scrollIntoView({block:'nearest'});
    });
  }
`;

export function shellPage({ title, active, user, body }) {
  const category = active === 'accounts' ? 'Ruang kerja' : sections.find(([,items]) => items.some(([key]) => key === active))?.[0];
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · BeresKonten</title><link rel="icon" href="/favicon.ico">
<style>${shellStyles}\n${accountStyles}</style></head>
<body class="account-page">
${appFrame({ user, active })}
<div id="view">
  <div class="heading"><p class="crumb"><a href="/dashboard">Dasbor</a> / ${esc(category)}</p><h1>${esc(title)}</h1></div>
  <div class="account-content">${body}</div>
</div></main>
<script>(() => {
  const $ = id => document.getElementById(id);
  ${shellClient}
  ${accountClient}
})();</script></body></html>`;
}
