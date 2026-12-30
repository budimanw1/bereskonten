import { dashboardType } from './dashboard-type.js';
// Dashboard and settings share a shell and drawer, with separate navigation.
import { A11Y_CSS } from './a11y-css.js';
import { dashboardStyles } from './dashboard-styles.js';
import { icon } from './dashboard-icons.js';
import { escapeUI as esc } from './ui-system.js';
import { accountStyles, accountClient } from './account-styles.js';

const sections = [
  ['Akun Saya', [
    ['settings', 'user', 'Profil dan preferensi'],
    ['billing', 'card', 'Subscription'],
    ['affiliate', 'gift', 'Affiliate'],
  ]],
  ['Workspace', [
    ['accounts', 'link', 'Accounts'],
    ['workspaces', 'dash', 'Workspaces'],
    ['members', 'members', 'Members'],
  ]],
  ['Other apps', [
    ['mcp', 'spark', 'Connect AI'],
    ['api-key', 'key', 'API keys'],
  ]],
];

function nav(href, glyph, text, current = false) {
  return `<a class="nav${current ? ' on' : ''}" href="${href}"${current ? ' aria-current="page"' : ''} title="${text}" aria-label="${text}">${icon(glyph)}<span>${text}</span></a>`;
}

function settingsMenu(active, user) {
  const social = active === 'accounts';
  const groups = social ? [
    ['Akun saya', [['settings','user','Profil dan preferensi'],['billing','card','Langganan'],['affiliate','gift','Afiliasi']]],
    ['Workspace', [['accounts','link','Akun sosial'],['workspaces','dash','Daftar workspace'],['members','members','Anggota']]],
    ['Integrasi', [['mcp','spark','Hubungkan AI'],['api-key','key','Kunci API']]],
  ] : sections;
  return `${social ? nav('/dashboard/workspaces','coffee','Workspace') : ''}
    <a href="/dashboard" class="nav back-dashboard" aria-label="Kembali ke dashboard" title="Kembali ke dashboard">
      ${icon('left')}<span>Kembali ke dashboard</span>
    </a>
    <div class="side-menu">
      <nav class="settings-nav" aria-label="Pengaturan">
        ${groups.map(([label, items]) => `<div role="group" aria-label="${label}">
          <div class="group" aria-hidden="true">${label}</div>
          ${items.map(([key, glyph, text]) => nav('/dashboard/' + key, glyph, text, key === active)).join('')}
        </div>`).join('')}
      </nav>
      <div class="foot">${social ? nav('/docs','idea','Panduan') + nav('/dashboard/settings','user',esc(user?.name || user?.email || 'Profil')) : ''}
        ${nav('/auth/logout', 'logout', 'Keluar')}</div>
    </div>`;
}

function dashboardMenu(total) {
  return `<a class="primary" href="#buat-post" aria-label="Buat post">${icon('plus')}<span>Buat post</span></a>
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
        ${nav('/dashboard/settings','gear','Pengaturan')}
        ${nav('#panduan','user','Panduan & akses')}
      </div>
      <div class="side-info">${Number(total)} akun terhubung</div>
    </div>`;
}

function sidebar(total, active, user) {
  const home = active === 'overview';
  return `<aside id="side" aria-label="${home ? 'Navigasi utama' : 'Navigasi pengaturan'}">
    <button id="nav-close" type="button" aria-label="Tutup menu">${icon('x')}</button>
    <a href="/dashboard" class="brand" aria-label="BeresKonten"><img src="/bereskonten-app.png" alt=""><b>Beres<span>Konten</span></b></a>
    ${home ? dashboardMenu(total) : settingsMenu(active, user)}
  </aside>`;
}

const shellBase = `
${A11Y_CSS}
${dashboardStyles}
/* Keep the brand, primary action and close button outside the scroll area. */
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
#side a:focus-visible{outline-offset:-3px}
#nav-close{display:none}
#side a{border-radius:var(--bk-field)}
#side .back-dashboard{
  flex:none;gap:.5rem;min-height:44px;padding:.65rem .55rem;margin:3px 0 6px;
  color:#fff;background:#ffffff0d;box-shadow:inset 0 0 0 1px #ffffff38;
  font-size:var(--type-body);font-weight:600;line-height:1.35;
}
#side .back-dashboard:hover{background:#32456d}
#side .settings-nav .group{font-size:var(--type-badge);letter-spacing:.08em;margin:1.25rem .7rem .35rem}
#side .settings-nav .nav{gap:.6rem;padding:.625rem .7rem;min-height:44px;font-size:var(--type-body);line-height:1.4}
#side .settings-nav .nav span,#side .back-dashboard span{overflow-wrap:anywhere}
#side .settings-nav [role="group"]+[role="group"]{border-top:1px solid #ffffff26;margin-top:1rem}
.slim #side .settings-nav [role="group"]+[role="group"]{margin-top:.55rem}
.slim #side .settings-nav .group+.nav{margin-top:.55rem}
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
  #side .brand{font-size:var(--type-section)}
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
  #view .stat .row{font-size:var(--type-body);flex-wrap:wrap}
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

export const shellStyles = shellBase + dashboardType;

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
    <a class="plain with" href="${home ? '#profil' : '/dashboard/settings'}" aria-label="Buka profil"><span class="profile">${esc(name.slice(0,2).toUpperCase())}</span><span class="cut labelname">${esc(name.split(/[ @]/)[0])}</span>${icon('down')}</a>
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
      const items = [...side.querySelectorAll('a,button')].filter(el => el.getClientRects().length);
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  menu(!mobile.matches);
  const current = side.querySelector('.settings-nav [aria-current="page"]');
  if (current) current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
`;

const socialStyles = `body.social{--navy:#14213D;--mut:#4A5568;--border:#E2E6ED;--bk-action:#A3164F;--bk-field:8px;color:var(--navy);background:#F6F7FA}
.social :is(a,button):not(.skip){min-height:44px}
.social :focus-visible{outline:3px solid #245bcc!important;outline-offset:2px!important}
.social #side :focus-visible{outline-color:white!important;outline-offset:-3px!important}
.social #side *{border:0;box-shadow:none}
.social #side .nav{align-items:center;gap:8px;padding:8px;line-height:1.4;margin:0}
.social #side .nav.on,.social #side .nav:hover{background:#304361;color:white;box-shadow:none}
.social #side .nav.on svg,.social #side .brand span{color:white}
.social #side .settings-nav .group{margin:16px 8px 4px;color:#bdc9db}
.social #side .brand{height:72px;min-height:72px}
.social #side .back-dashboard{background:#233454;margin:4px 0}
.social #side .foot{padding:0;margin-top:24px}
.social #side .nav span{overflow-wrap:anywhere}
.social #view{max-width:1008px;padding:40px 24px;margin:auto}
.social .social-title,.social .plan,.social .network-label{display:flex;align-items:center;gap:12px}
.social #toggle{display:none}
.social #view h1,.social #view h2,.social #view h3,.social #view p{margin:0;color:inherit;letter-spacing:normal}
.social #view h1{font-size:var(--type-page)}
.social #view h2{font-size:var(--type-section);margin-bottom:16px}
.social #view h3{font-size:var(--type-section)}
.social #view .plan{flex-wrap:wrap;gap:0 16px;color:var(--mut);font-size:var(--type-note)}
.social #view a{display:inline-flex;align-items:center;color:#A3164F;font-weight:600;text-decoration:underline;text-underline-offset:3px}
.social #view section{margin-top:32px}
.social .surface{background:white;border:1px solid var(--border);border-radius:8px}
.social .scroll{overflow-x:auto}
.social #view table{display:table;min-width:744px;overflow:visible;color:var(--navy);font-size:var(--type-body)}
.social #view thead{display:table-header-group;position:static;clip-path:none;width:auto;height:auto;overflow:visible}
.social #view tbody{display:table-row-group}
.social #view tr{display:table-row;border:none}
.social #view :is(td,th){display:table-cell;text-align:left;vertical-align:middle;padding:8px 16px;border:0;white-space:nowrap;color:inherit;font-size:inherit}
.social #view th{padding-block:12px;color:var(--mut);background:#f9fafc;text-transform:none;letter-spacing:normal}
.social #view td{border-top:1px solid var(--border)}
.social #view :is(td,th):last-child{text-align:right}
.social #view td small{display:block;color:var(--mut);font-size:var(--type-note)}
.social #view form{display:block;margin:0}
.social #view td button{background:none;color:var(--mut);border:0;padding:0 4px;font-size:var(--type-body)}
.social #view td button:hover{text-decoration:underline;background:#F6F7FA}
.social .state{display:inline-block;font-size:var(--type-badge);font-weight:600;padding:4px 8px;color:#814408;background:#fff2da;border-radius:6px}
.social .state.active{color:#14643d;background:#e5f6ed}
.social .platforms{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,248px),1fr));gap:16px}
.social .platforms article{padding:20px;display:flex;flex-direction:column}
.social #view article p,.social #view .empty p{color:var(--mut);font-size:var(--type-note);margin-top:8px}
.social #view article a{justify-content:center;margin-top:20px;border:1px solid currentColor;border-radius:6px;font-size:var(--type-body);text-decoration:none}
.social #view article a:hover{background:#fff4f8}
.social .empty{padding:32px;text-align:center}
.social #view .feedback,.social #social-busy{padding:12px 16px;background:#e5f6ed;border-radius:8px;overflow-wrap:anywhere}
.social #view [role=alert]{background:#fff3ed;color:#873510}
.social #view #social-busy{background:white;color:var(--mut)}
@media(max-width:1050px){
 .social #side #nav-close{min-width:44px;top:14px;right:4px}
 .social #side .brand{font-size:var(--type-section);padding:0 4px;gap:4px}
 .social #toggle{display:inline-flex;width:44px;background:white;border:1px solid var(--border);border-radius:8px;color:var(--navy)}
 .social #view{padding:24px 16px}
 .social #view .plan{margin-top:8px}
}
@media(max-width:420px){.social #view .plan span{width:100%}.social #view .plan{row-gap:4px}}`;

export function shellPage({ title, active, user, body }) {
  const social = active === 'accounts';
  const category = sections.find(([, items]) => items.some(([key]) => key === active))?.[0] || 'Other apps';
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · BeresKonten</title><link rel="icon" href="/favicon.ico">
<style>${shellBase}\n${accountStyles}${social ? socialStyles : ''}${dashboardType}</style></head>
<body class="account-page${social ? ' social' : ''}">
${social ? `<a class="skip" href="#konten">Lewati ke konten utama</a>
<button id="shade" aria-label="Tutup navigasi" hidden></button>
${sidebar(undefined, active, user)}
<main id="konten" tabindex="-1"><div id="view">
  <div class="social-title"><button type="button" id="toggle" aria-controls="side" aria-label="Buka navigasi">${icon('panel')}</button><h1>${esc(title)}</h1></div>
  ${body}` : `${appFrame({ user, active })}
<div id="view">
  <div class="heading"><p class="crumb"><a href="/dashboard/settings">Pengaturan</a> / ${esc(category)}</p><h1>${active === 'settings' ? 'Profil dan preferensi' : esc(title)}</h1></div>
  <div class="account-content">${body}</div>
`}
</div></main>
<script>(() => {
  const $ = id => document.getElementById(id);
  ${shellClient}
  ${accountClient}
  ${social ? `
  const busy = $('social-busy');
  function pending(text) {
    busy.textContent = text;
    busy.hidden = false;
  }
  $('view').addEventListener('submit', event => {
    if (!event.defaultPrevented) pending('Memutuskan koneksi…');
  });
  $('view').addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    pending(link.pathname.startsWith('/auth/') ? 'Membuka halaman otorisasi…' : 'Memuat…');
  });
  window.addEventListener('pageshow', () => { busy.hidden = true; });
  ` : ''}
})();</script></body></html>`;
}
