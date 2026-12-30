import { connectButton } from './account-views.js';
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

const enterpriseSections = [
    ['Akun saya', [['settings','user','Profil dan preferensi'],['billing','card','Langganan'],['affiliate','gift','Afiliasi']]],
    ['Workspace', [['accounts','link','Akun sosial'],['workspaces','dash','Daftar workspace'],['members','members','Anggota']]],
    ['Integrasi', [['mcp','spark','Hubungkan AI'],['api-key','key','Kunci API']]],
  ];
const enterprisePages = new Set(enterpriseSections.flatMap(([, items]) => items.map(([key]) => key)));

function profileFooter(user) {
  const email = String(user?.email || '');
  const name = String(user?.name || '').trim() || email.split('@')[0] || 'Profil';
  const initials = name.split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase();
  return `<div class="profile-footer">
    <button id="profile-trigger" type="button" aria-expanded="false" aria-controls="profile-links" aria-label="Menu profil ${esc(name)}" title="${esc(name)}">
      <span class="profile-initials" aria-hidden="true">${esc(initials)}</span>
      <span class="profile-copy"><strong>${esc(name)}</strong><small>${esc(email)}</small></span>
      ${icon('down')}
    </button>
    <nav id="profile-links" aria-label="Menu profil" hidden>
      <a href="/dashboard/settings">${icon('user')}Profil dan preferensi</a>
      <a href="/docs">${icon('idea')}Panduan</a>
      <hr>
      <a href="/auth/logout">${icon('logout')}Keluar</a>
    </nav>
  </div>`;
}

function settingsMenu(active, user) {
  const enterprise = enterprisePages.has(active);
  const groups = enterprise ? enterpriseSections : sections;
  return `${nav('/dashboard/workspaces','coffee','Workspace')}
    <a href="/dashboard" class="nav back-dashboard" aria-label="Kembali ke dashboard" title="Kembali ke dashboard">
      ${icon('left')}<span>Kembali ke dashboard</span>
    </a>
    </div>
    <div class="side-menu">
      <nav class="settings-nav" aria-label="Pengaturan">
        ${groups.map(([label, items]) => `<div role="group" aria-label="${label}">
          <div class="group" aria-hidden="true">${label}</div>
          ${items.map(([key, glyph, text]) => nav('/dashboard/' + key, glyph, text, key === active)).join('')}
        </div>`).join('')}
      </nav>
    </div>
    ${profileFooter(user)}`;
}

function dashboardMenu(active, user, scheduled) {
  const groups = [
    ['Utama', [['overview','dash','Dasbor','/dashboard'],['queue','list','Antrean'],['calendar','calendar','Kalender'],['ideas','idea','Papan ide']]],
    ['Aktivitas', [['inbox','mail','Kotak masuk'],['stats','chart','Statistik']]],
    ['Peralatan', [['links','link','Tautan singkat']]]
  ];
  if (user?.mode === 'developer') groups.push(['Developer', [
    ['api-key','key','Kunci API'],['mcp','spark','MCP Server'],['docs','idea','Dokumentasi API','/docs/api']
  ]]);
  const item = ([key,glyph,label,href]) => {
    const link = nav(href || '/dashboard/'+key,glyph,label,key===active);
    return key==='queue' && Number.isInteger(scheduled) && scheduled>0
      ? link.replace('</a>', `<span class="nav-count">${scheduled}</span></a>`).replace('aria-label="Antrean"',`aria-label="Antrean, ${scheduled} terjadwal"`)
      : link;
  };
  return `${nav('/dashboard/workspaces','coffee','Workspace')}
    <a class="primary" title="Buat post" aria-label="Buat post" href="/dashboard/compose"${active==='compose'?' aria-current="page"':''}>${icon('plus')}<span>Buat post</span></a>
    </div>
    <div class="side-menu"><nav class="settings-nav" aria-label="Navigasi utama">
      ${groups.map(([label,items])=>`<div role="group" aria-label="${label}"><div class="group" aria-hidden="true">${label}</div>${items.map(item).join('')}</div>`).join('')}
    </nav></div>
    ${nav('/dashboard/settings','gear','Pengaturan')}
    ${profileFooter(user)}`;
}

function sidebar(total, active, user) {
  const home = active.startsWith('main-') || active === 'overview';
  return `<aside id="side" class="settings-side" aria-label="${home ? 'Navigasi utama' : 'Navigasi pengaturan'}">
    <button id="nav-close" type="button" aria-label="Tutup menu">${icon('x')}</button>
    <div class="settings-top">
    <div class="brand-row"><a href="/dashboard" class="brand" aria-label="BeresKonten"><img src="/bereskonten-app.png" alt=""><b>Beres<span>Konten</span></b></a>
    <button type="button" id="rail-toggle" aria-controls="side" aria-label="Ciutkan navigasi">${icon('panel')}</button></div>
    ${home ? dashboardMenu(active.replace(/^main-/, ''), user, total) : settingsMenu(active, user)}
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
${sidebar(total, active, user)}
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
  const railToggle = $('rail-toggle');
  if (railToggle) railToggle.onclick = () => menu(!expanded);
  const profileButton = $('profile-trigger');
  const profileLinks = $('profile-links');
  function closeProfile(restore = false) {
    if (!profileLinks || profileLinks.hidden) return;
    profileLinks.hidden = true;
    profileButton.setAttribute('aria-expanded', 'false');
    if (restore) profileButton.focus();
  }
  if (profileButton) {
    const footer = profileButton.parentElement;
    const links = [...profileLinks.querySelectorAll('a')];
    function openProfile(index) {
      profileLinks.hidden = false;
      profileButton.setAttribute('aria-expanded', 'true');
      links[index].focus({preventScroll:true});
    }
    profileButton.onclick = () => profileLinks.hidden ? openProfile(0) : closeProfile(true);
    footer.addEventListener('keydown', event => {
      const index = links.indexOf(event.target);
      if (event.key === 'Escape' && !profileLinks.hidden) {
        event.preventDefault();
        event.stopPropagation();
        closeProfile(true);
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const positions = {
        ArrowDown: (index + 1) % links.length,
        ArrowUp: index <= 0 ? links.length - 1 : index - 1,
        Home: 0, End: links.length - 1
      };
      if (Object.hasOwn(positions, event.key)) {
        event.preventDefault();
        openProfile(positions[event.key]);
      }
    });
    const dismiss = event => { if (!footer.contains(event.target)) closeProfile(); };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
  }
  let expanded = true;
  try { expanded = localStorage.getItem('bk.sidebar') !== 'compact'; } catch {}
  function menu(open) {
    if (!mobile.matches) {
      expanded = open;
      try { localStorage.setItem('bk.sidebar', open ? 'expanded' : 'compact'); } catch {}
    }
    toggle.setAttribute('aria-label',open ? 'Ciutkan navigasi' : 'Buka navigasi');
    if (railToggle) {
      railToggle.title = open ? 'Ciutkan navigasi' : 'Perluas navigasi';
      railToggle.setAttribute('aria-label',railToggle.title);
      railToggle.setAttribute('aria-expanded',String(open));
    }
    closeProfile();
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
  mobile.addEventListener('change', () => menu(!mobile.matches && expanded));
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
  menu(!mobile.matches && expanded);
  const current = side.querySelector('.settings-nav [aria-current="page"]');
  if (current) current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
`;

const settingsFrameStyles = `
body.settings-frame{--navy:#14213D;--mut:#4A5568;--border:#E2E6ED;--bk-action:#A3164F;--bk-field:8px;color:var(--navy);background:#F6F7FA}
.settings-frame :is(a,button):not(.skip){min-height:44px}
.settings-frame :focus-visible{outline:3px solid #245bcc!important;outline-offset:2px!important}
.settings-frame #side :focus-visible{outline-color:white!important;outline-offset:-3px!important}
.settings-frame #side *{border:0;box-shadow:none}
.settings-frame #side .nav{align-items:center;gap:8px;padding:8px;line-height:1.4;margin:0}
.settings-frame #side .nav.on,.settings-frame #side .nav:hover{background:#304361;color:white;box-shadow:none}

.settings-frame #side .settings-nav .group{margin:16px 8px 4px;color:#bdc9db}
.settings-frame #side .brand{height:72px;min-height:72px}
.settings-frame #side .back-dashboard{background:#233454;margin:4px 0}
.settings-frame #side .foot{padding:0;margin-top:24px}
.settings-frame #side .nav span{overflow-wrap:anywhere}
.settings-frame #view{max-width:1344px;padding:40px 32px;margin:auto;box-sizing:border-box}
.settings-frame .settings-title,.settings-frame .plan,.settings-frame .network-label{display:flex;align-items:center;gap:12px}
.settings-frame #toggle{display:none}
.settings-frame #view h1{font-size:var(--type-page)}
.settings-frame .settings-title{flex-wrap:wrap}
.settings-frame .settings-title .connect-trigger{margin-left:auto}.mode-badge{margin-left:auto;background:#EAF2FF;color:#14213D;border:1px solid #CBD1DE;border-radius:999px;padding:6px 12px;font-size:var(--type-note);font-weight:600}
@media(max-width:1050px){.settings-frame #view{padding:24px 32px}}
@media(max-width:639.98px){.settings-frame #view{padding:24px 16px}}
@media(max-width:1050px){.settings-frame #side #nav-close{min-width:44px;top:14px;right:4px}}
@media(max-width:1050px){.settings-frame #side .brand{font-size:var(--type-section);padding:0 4px;gap:4px}}
@media(max-width:1050px){.settings-frame #toggle{display:inline-flex;width:44px;background:white;border:1px solid var(--border);border-radius:8px;color:var(--navy)}}
.settings-frame #view .settings-title h1{margin:0;color:inherit;letter-spacing:normal}
`;
const socialStyles = `
.social #view h1,.social #view h2,.social #view h3,.social #view p{margin:0;color:inherit;letter-spacing:normal}
.social #view h2{font-size:var(--type-section);margin-bottom:16px}
.social #view h3{font-size:var(--type-section)}
.social #view .plan{flex-wrap:nowrap;gap:8px;color:var(--mut);font-size:var(--type-note);white-space:nowrap;overflow:hidden}
.social #view .plan span{overflow:hidden;text-overflow:ellipsis}
.social #view .plan a{flex:none}
.social-list{list-style:none;margin:0;padding:0;overflow:visible}
.social-account{position:relative;display:flex;align-items:center;gap:14px;padding:16px;min-width:0}
.social-account+.social-account{border-top:1px solid var(--border)}
.social-avatar{position:relative;flex:none;width:52px;height:52px;border-radius:50%;background:#14213D;color:white;display:grid;place-items:center;font-weight:700;font-size:20px}
.social-avatar>img{width:100%;height:100%;object-fit:cover;border-radius:50%}
.social-platform{position:absolute;right:-4px;bottom:-4px;width:24px;height:24px;border-radius:50%;background:white;border:2px solid white;display:grid;place-items:center}
.social-platform svg{width:20px;height:20px}
.social-main{flex:1;min-width:0;display:grid;gap:2px}
.social-main strong,.social-main small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.social-main small{color:var(--mut);font-size:var(--type-note)}
.social-menu{flex:none;position:relative}
.social-menu summary{list-style:none;cursor:pointer;width:44px;height:44px;display:grid;place-items:center;border-radius:8px;font-weight:700;color:var(--mut)}
.social-menu summary::-webkit-details-marker{display:none}
.social-menu summary:hover{background:#F6F7FA}
.social-menu form{position:absolute;right:0;top:48px;z-index:5;background:white;border:1px solid var(--border);border-radius:8px;box-shadow:0 8px 24px rgba(20,33,61,.14);padding:6px}
.social-menu button{background:none;border:0;color:#B42318;padding:10px 14px;min-height:44px;white-space:nowrap;cursor:pointer;border-radius:6px}
.social-menu button:hover{background:#FFF1F0}
@media(max-width:420px){.social-account{gap:10px;padding:14px 12px}.social-avatar{width:46px;height:46px}.social-account .state{padding-inline:6px}}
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
.social #view .connect-trigger{background:#A3164F;color:white;border:none;border-radius:8px;padding:8px 16px;min-height:var(--control);line-height:var(--line-body);font-weight:500}
.social .connect-trigger:hover{filter:brightness(.9)}
.social #view .empty p{color:var(--mut);font-size:var(--type-note);margin:0 0 16px}
html:has(#connect-dialog[open],#connect-link-dialog[open]){overflow:hidden}
#connect-dialog,#connect-link-dialog{position:fixed;inset:0;margin:auto;width:min(480px,calc(100% - 32px));max-height:90dvh;overflow-y:auto;overscroll-behavior:contain;border-radius:12px;color:var(--navy);background:white}
#connect-dialog::backdrop,#connect-link-dialog::backdrop{background:rgba(10,20,40,.56)}
.connect-inner{padding:20px 24px 24px}
.connect-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
.social #view #connect-title,.social #view #connect-link-title{margin:0;font-size:var(--type-section)}
#connect-close,#connect-link-close{width:44px;min-height:44px}
#connect-close:hover,#connect-link-close:hover{background:#F6F7FA}
.social #view #connect-dialog .connect-row{font:inherit;background:none;border:0;cursor:pointer;display:flex;width:100%;align-items:center;gap:12px;padding:12px 8px;min-height:64px;text-decoration:none;color:var(--navy);border-radius:8px;text-align:left}
.connect-row[href]:hover,button.connect-row:hover,#connect-dialog .connect-row:focus-visible{background:#F6F7FA}
.connect-row>svg:first-child{width:24px;height:24px}
.connect-row>span:first-of-type{flex:1;min-width:0;overflow-wrap:anywhere}
.connect-row strong,.connect-row small{display:block}
.connect-row strong{font-weight:600}
.connect-row small,.connect-row>svg:last-child,.connect-progress{color:var(--mut)}
.connect-row[aria-disabled=true]{cursor:not-allowed;background:#f6f7fa}
.connect-row[aria-disabled=true] svg{filter:grayscale(1)}
.connect-row[aria-busy=true]{cursor:progress}
.connect-progress:empty,.connect-progress:not(:empty)+svg{display:none}
.connect-progress{font-size:var(--type-note);max-width:40%;overflow-wrap:anywhere}
.social #view #connect-note{margin-top:16px;font-size:var(--type-note);line-height:var(--line-body);color:var(--mut)}
.social #view #connect-error,.social #view .quota{padding:12px;margin-bottom:12px;border-radius:8px;overflow-wrap:anywhere}
.social #view .quota{background:#f6f7fa}
@media(max-width:639.98px){
 #connect-dialog,#connect-link-dialog{inset:auto 0 0;width:100%;max-width:none;max-height:90dvh;margin:0;border-radius:16px 16px 0 0}
 .connect-inner{padding:12px 16px calc(20px + env(safe-area-inset-bottom))}
 .social #view #connect-dialog .connect-row{gap:8px}
 .social #view .connect-trigger{padding-inline:12px}
}
.social #view .connect-link-card{max-width:100%;box-sizing:border-box}
.social #view .connect-link-row{margin-top:12px;border-top:1px solid var(--border);border-radius:0 0 8px 8px}
.social #view .connect-link-row>svg:first-child{color:#A3164F}
.social #view .connect-link-card h2{display:flex;align-items:center;gap:8px}
.social #view .connect-link-card h2 svg{width:20px;height:20px;color:#A3164F}
.social #view .connect-link-card>p{color:var(--mut);font-size:var(--type-note);line-height:var(--line-body);max-width:72ch}
.social #view .connect-link-form{margin-top:20px}
.social #view .connect-link-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:end}
.social #view .connect-link-grid label{display:grid;gap:8px;min-width:0;font-weight:500}
.social #view .connect-link-grid :is(input,select){width:100%;min-width:0;box-sizing:border-box;min-height:44px;padding:8px 12px;border:1px solid var(--border);border-radius:6px;background:white;color:var(--navy);font:inherit}
.social #view .connect-link-grid fieldset{border:0;padding:0;margin:0;min-width:0}
.social #view .connect-link-grid legend{font-weight:500;margin-bottom:8px;padding:0}
.social #view .connect-link-grid .choices{display:flex;flex-wrap:wrap;gap:8px}
.social #view .connect-link-grid label.choice{display:flex;align-items:center;gap:8px;min-height:44px;padding:8px 12px;border:1px solid var(--border);border-radius:8px;background:white;cursor:pointer}
.social #view .connect-link-grid label.choice:has(input:checked){border-color:#A3164F;background:#fdf2f6}
.social #view .connect-link-grid .choice input{width:18px;height:18px;min-height:0;padding:0;accent-color:#A3164F}
.social #view .connect-link-grid .actions{display:flex}.social #view .connect-link-grid .primary{width:100%}
.social #view .connect-link-grid .primary{background:#A3164F;color:white;border:0;border-radius:8px;padding:10px 18px;min-height:44px;font:inherit;font-weight:600;cursor:pointer}
.social #view .connect-link-card h3{margin-top:24px}
.social #view .connect-link-card .account-list{list-style:none;padding:0;margin:8px 0 0}
.social #view .connect-link-card .account-list li{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 0;border-top:1px solid var(--border)}
.social #view .connect-link-card .account-list span{color:var(--mut);font-size:var(--type-note)}
.social #view .connect-link-card .account-list form{margin-left:auto}

.social .empty{padding:32px;text-align:center}
.social #view .feedback,.social #social-busy{padding:12px 16px;background:#e5f6ed;border-radius:8px;overflow-wrap:anywhere}
.social #view [role=alert]{background:#fff3ed;color:#873510}
.social #view #social-busy{background:white;color:var(--mut)}
@media(max-width:1050px){

 .social #view .plan{margin-top:8px}
}

`;

const settingsSidebarStyles = `
/* Keep the two fixed regions outside the only scrolling flex child. */
#side.settings-side{position:fixed;top:0;bottom:auto;height:100vh;height:100dvh;box-sizing:border-box;display:flex;flex-direction:column;overflow:visible;padding-bottom:max(8px,env(safe-area-inset-bottom))}
#side.settings-side>.settings-top,#side.settings-side>.profile-footer{flex:none;background:var(--rail)}
#side.settings-side .settings-top{padding-bottom:12px}
#side.settings-side .settings-top .brand{height:64px;min-height:64px}
#side.settings-side .side-menu{flex:1 1 0;min-height:0;overflow:hidden auto;overscroll-behavior:contain;scroll-padding:4px}
#side.settings-side .settings-nav{padding-bottom:8px}
#side.settings-side .settings-nav [role=group]{border:0;margin:0}
#side.settings-side .settings-nav [role=group]+[role=group]{margin-top:12px;border:0}
#side.settings-side .settings-nav .group{margin:0 8px 4px}
#side.settings-side .nav,#side.settings-side .settings-nav .nav{margin:0;min-height:var(--control);line-height:var(--line-body);padding:4px 8px;gap:8px;align-items:center;box-sizing:border-box}
#side.settings-side .back-dashboard{margin-top:4px}
#side.settings-side .profile-footer{position:relative;border-top:1px solid #ffffff30;padding-top:8px}
#profile-trigger{display:flex;align-items:center;gap:8px;padding:8px;width:100%;background:transparent;color:white;border:none;text-align:left;border-radius:8px}
#profile-trigger:hover,#profile-trigger[aria-expanded=true]{background:#304361}
.profile-initials{flex:none;display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:#E8EDFA;color:#14213D;font-size:var(--type-note);font-weight:600}
.profile-copy{min-width:0;flex:1}
.profile-copy>*{display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.profile-copy strong{font-size:var(--type-body);font-weight:600}
.profile-copy small{font-size:var(--type-badge);line-height:var(--line-badge);color:#cbd5e7}
#profile-trigger svg{transform:rotate(180deg);width:16px;height:16px}
.slim #profile-trigger :is(.profile-copy,svg){display:none}
#side #profile-links{position:absolute;bottom:100%;left:0;z-index:2;width:min(252px,calc(100vw - 32px));padding:6px;background:var(--rail);color:white;border:1px solid #445779;border-radius:8px;box-shadow:0 6px 24px #101a3424;max-height:calc(100dvh - 108px);overflow:auto}
#profile-links[hidden]{display:none}
#side #profile-links a{display:flex;align-items:center;min-height:var(--control);padding:4px 8px;gap:8px;color:inherit;text-decoration:none;line-height:var(--line-body);font-weight:500}
#side #profile-links a:hover,#side #profile-links a:focus-visible{background:var(--rail-active);outline-color:white!important}
#side #profile-links hr{margin:4px 8px;border:0;border-top:1px solid #445779}
@media(max-width:1050px){
  #side.settings-side .settings-top .brand{padding-right:40px}
  #side.settings-side #nav-close{top:10px}
  #side.settings-side #profile-links{width:100%}
}

@media(min-width:1051px){
  body.settings-frame{--side:248px}
  body.settings-frame.slim{--side:68px}
  .slim #side.settings-side{padding-inline:8px}
  .slim #side .settings-top .primary span{display:none}
  .slim #side.settings-side .nav{justify-content:center}
  .slim #side #profile-trigger{justify-content:center}
  .slim #side .settings-nav .group+.nav{margin-top:0}
}
#side.settings-side{
  --rail:#14213D;--rail-soft:#DCE3F1;--rail-active:#293B5E;--rail-accent:#EC4380;
  background:var(--rail);color:white;
}
#side.settings-side .brand-row{display:flex;align-items:center;justify-content:space-between}
#side.settings-side .brand{min-width:0;color:white}
#side.settings-side .brand img{width:32px;height:32px;border-radius:8px}
#side.settings-side .brand span{color:var(--rail-accent)}
#side.settings-side .nav{border-radius:8px;font-weight:400;color:white;background:transparent}
#side.settings-side .nav svg{color:var(--rail-soft);width:var(--menu-icon);height:var(--menu-icon)}
#side.settings-side .nav:hover,#side #profile-trigger:is(:hover,[aria-expanded=true]),#side #rail-toggle:hover{background:#233454;color:white}
#side.settings-side .nav.on{background:var(--rail-active);color:white;font-weight:600;box-shadow:inset 3px 0 var(--rail-accent)}
#side.settings-side .nav.on svg{color:var(--rail-accent)}
#side.settings-side .settings-nav .group,#side .profile-copy small{color:var(--rail-soft)}
#side.settings-side .profile-footer{margin-top:8px}
#side.settings-side>.nav{flex:none}
#side.settings-side .nav-count{margin-left:auto;padding:2px 8px;background:var(--rail-active);color:white;font-size:var(--type-badge);line-height:var(--line-badge);border-radius:8px}
#side.settings-side .settings-top .primary{width:100%;border-radius:8px;background:#A3164F;color:white}
#side.settings-side .settings-top .primary:hover{background:#82113F}
#side.settings-side .side-menu{scrollbar-width:thin;scrollbar-color:#70809F transparent}
#side #rail-toggle{display:none}
@media(min-width:1051px){
  #side #rail-toggle{display:grid;place-items:center;flex:none;width:var(--control);min-height:var(--control);background:transparent;color:var(--rail-soft);border-radius:8px;cursor:pointer;padding:0}
  #rail-toggle svg{width:18px;height:18px}
  .slim #side .brand-row{flex-direction:column}
  .slim #side .settings-top .primary{padding-inline:0}
  .slim #side .settings-top .brand{min-height:48px;height:48px}
}
#view .mode-badge{font-size:var(--type-badge);font-weight:500;color:#4A5568;background:white;border:1px solid #E2E6ED;border-radius:8px;padding:4px 8px}
.settings-frame #view .settings-title{flex-wrap:wrap}
`;

export function shellPage({ title, active, user, body, pageStyles = '', scheduled }) {
  const social = active === 'accounts';
  const main = active.startsWith('main-');
  const enterprise = enterprisePages.has(active) || main;
  const category = sections.find(([, items]) => items.some(([key]) => key === active))?.[0] || 'Other apps';
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · BeresKonten</title><link rel="icon" href="/favicon.ico">
<style>${shellBase}\n${accountStyles}${enterprise ? settingsFrameStyles : ''}${social ? socialStyles : ''}${pageStyles}${dashboardType}${settingsSidebarStyles}</style></head>
<body class="account-page${enterprise ? ' settings-frame' : ''}${social ? ' social' : ''}">
${enterprise ? `<a class="skip" href="#konten">Lewati ke konten utama</a>
<button id="shade" aria-label="Tutup navigasi" hidden></button>
${sidebar(scheduled, active, user)}
<main id="konten" tabindex="-1"><div id="view">
  <div class="settings-title"><button type="button" id="toggle" aria-controls="side" aria-label="Buka navigasi">${icon('panel')}</button><h1>${active === 'settings' ? 'Profil dan preferensi' : esc(title)}</h1>${main ? `<span class="mode-badge">${user?.mode==='developer'?'Developer':'Creator & Business'}</span>` : ''}${social ? connectButton : ''}</div>
  ${social ? body : '<div class="account-content">' + body + '</div>'}` : `${appFrame({ user, active })}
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
    if (event.defaultPrevented) return;
    const action = event.target.getAttribute('action') || '';
    pending(action.endsWith('/connect-link') ? 'Membuat tautan sambung…' :
      action.endsWith('/connect-link/revoke') ? 'Mencabut tautan…' : 'Memutuskan koneksi…');
  });
  const dialog = $('connect-dialog');
  const linkDialog = $('connect-link-dialog');
  const linkOpen = $('connect-link-open');
  // Tautan hasil buat tampil sekali: langsung buka modal tautan, bukan modal platform.
  if ($('connect-link') && linkDialog && !linkDialog.open) linkDialog.showModal();
  const triggers = [...document.querySelectorAll('.connect-trigger')];
  const errorBox = $('connect-error');
  let opener = triggers[0];
  let connecting = null;
  function displayError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
    dialog.scrollTop = 0;
  }
  function openConnect(button, message = '') {
    opener = button;
    if (!dialog.open) dialog.showModal();
    displayError(message);
    $('connect-close').focus({preventScroll:true});
  }
  function resetConnect() {
    if (connecting) {
      connecting.removeAttribute('aria-busy');
      connecting.querySelector('.connect-progress').textContent = '';
    }
    connecting = null;
    dialog.querySelectorAll('a.connect-row[href]').forEach(row => row.removeAttribute('aria-disabled'));
  }
  triggers.forEach(button => button.addEventListener('click', () => openConnect(button)));
  $('connect-close').onclick = () => dialog.close();
  if (linkDialog && linkOpen) {
    linkOpen.addEventListener('click', () => {
      if (!linkDialog.open) linkDialog.showModal();
      $('connect-link-close').focus({preventScroll:true});
    });
    $('connect-link-close').onclick = () => linkDialog.close();
    linkDialog.addEventListener('close', () => {
      if (dialog.open) linkOpen.focus({preventScroll:true});
    });
    linkDialog.addEventListener('click', event => {
      if (event.target !== linkDialog) return;
      const box = linkDialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) linkDialog.close();
    });
    linkDialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const stops = [...linkDialog.querySelectorAll('button,a[href],input,select,textarea')].filter(el => !el.disabled);
      const first = stops[0], last = stops[stops.length-1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
  }
  dialog.addEventListener('close', () => {
    resetConnect();
    opener.focus({preventScroll:true});
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
      return;
    }
    const row = event.target.closest('.connect-row');
    if (!row) return;
    if (connecting || !row.hasAttribute('href')) { event.preventDefault(); return; }
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (!navigator.onLine) {
      event.preventDefault();
      displayError('Koneksi internet terputus. Periksa jaringan dan coba lagi.');
      return;
    }
    errorBox.hidden = true;
    connecting = row;
    row.setAttribute('aria-busy','true');
    row.querySelector('.connect-progress').textContent = 'Memuat…';
    dialog.querySelectorAll('a.connect-row[href]').forEach(item => item.setAttribute('aria-disabled','true'));
    // Preserve the original link navigation. Mark only this browser history entry.
    try { history.replaceState({...history.state, bkConnectFrom:triggers.indexOf(opener)}, ''); } catch {}
  });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const stops = [...dialog.querySelectorAll('button,a[href]')];
    const first = stops[0], last = stops[stops.length-1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  $('view').addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || dialog.contains(link) || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    pending('Memuat…');
  });
  window.addEventListener('pageshow', () => {
    busy.hidden = true;
    const from = history.state?.bkConnectFrom;
    const params = new URLSearchParams(location.search);
    const oauthError = params.has('error_description') || params.get('error') === 'access_denied';
    if (!connecting && !Number.isInteger(from) && !oauthError) return;
    if (Number.isInteger(from)) {
      const state = {...history.state};
      delete state.bkConnectFrom;
      try { history.replaceState(state, ''); } catch {}
    }
    resetConnect();
    openConnect(triggers[from] || opener, oauthError ? 'Otorisasi gagal atau dibatalkan. Silakan coba lagi.' : 'Koneksi belum terkonfirmasi. Periksa daftar akun sebelum mencoba lagi.');
  });
  ` : ''}
})();</script></body></html>`;
}
