import { recoveryClient, editorRecovery } from './form-recovery.js';
import { interactionStyles, interactionClient } from './interaction.js';
import { settingsThemeScript, settingsThemeStyles } from './settings-theme.js';
import { socialStyles } from './social-accounts-styles.js';
import { shellTheme } from './shell-theme.generated.js';
import { connectButton } from './connect-button.js';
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
  return `<a class="bk-nav nav${current ? ' on' : ''}" href="${href}"${current ? ' aria-current="page"' : ''} title="${text}" aria-label="${text}">${icon(glyph)}<span>${text}</span></a>`;
}

const enterpriseSections = [
    ['Akun saya', [['settings','user','Profil dan preferensi'],['billing','card','Langganan'],['affiliate','gift','Afiliasi']]],
    ['Workspace', [['accounts','link','Akun sosial'],['workspaces','dash','Daftar workspace'],['members','members','Anggota']]],
    ['Integrasi', [['mcp','spark','Hubungkan AI'],['api-key','key','Kunci API'],['integrations','link','Agency Connect dan webhook']]],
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
    <a href="/dashboard" class="bk-nav nav back-dashboard" aria-label="Kembali ke dashboard" title="Kembali ke dashboard">
      ${icon('left')}<span>Kembali ke dashboard</span>
    </a>
    </div>
    <div class="side-menu">
      <nav class="settings-nav" aria-label="Pengaturan">
        ${groups.map(([label, items]) => `<div role="group" aria-label="${label}">
          <div class="bk-group group" aria-hidden="true">${label}</div>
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
    ['Peralatan', [['media','photo','Media'],['links','link','Tautan singkat'],['shopee-seller','shop','Shopee Seller']]]
  ];
  if (user?.mode === 'developer') groups.push(['Developer', [
    ['integrations','link','Integrasi'],['api-key','key','Kunci API'],['mcp','spark','MCP Server'],['docs','idea','Dokumentasi API','/docs/api']
  ]]);
  const item = ([key,glyph,label,href]) => {
    const link = nav(href || '/dashboard/'+key,glyph,label,key===active);
    return key==='queue' && Number.isInteger(scheduled) && scheduled>0
      ? link.replace('</a>', `<span class="nav-count">${scheduled}</span></a>`).replace('aria-label="Antrean"',`aria-label="Antrean, ${scheduled} terjadwal"`)
      : link;
  };
  return `${nav('/dashboard/workspaces','coffee','Workspace')}
    <a class="primary bk-button bk-button--primary" title="Buat post" aria-label="Buat post" href="/dashboard/compose"${active==='compose'?' aria-current="page"':''}>${icon('plus')}<span>Buat post</span></a>
    </div>
    <div class="side-menu"><nav class="settings-nav" aria-label="Navigasi utama">
      ${groups.map(([label,items])=>`<div role="group" aria-label="${label}"><div class="bk-group group" aria-hidden="true">${label}</div>${items.map(item).join('')}</div>`).join('')}
    </nav></div>
    ${nav('/dashboard/settings','gear','Pengaturan')}
    ${profileFooter(user)}`;
}

function sidebar(total, active, user) {
  const home = active.startsWith('main-') || active === 'overview';
  return `<aside id="side" class="settings-side bk-ui bk-sidebar" aria-label="${home ? 'Navigasi utama' : 'Navigasi pengaturan'}">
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
#view{--bk-selection-bg:var(--bk-tint);--bk-selection-ink:var(--bk-action)}
#view .bk-button{text-decoration:none}
#view .bk-button--primary:not(:disabled){
  color:white;background:var(--color-bk-action);border-color:transparent
}
#view .bk-button--primary:not(:disabled):hover{background:var(--color-bk-hover)}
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
#side .primary{background:var(--bk-action);box-shadow:inset 0 0 0 1px var(--color-bk-accent)}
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
<button id="shade" tabindex="-1" aria-label="Tutup navigasi" hidden></button>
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
    const skip = document.querySelector('.skip');
    if (skip) skip.inert = modal;
    if (modal) {
      side.setAttribute('role', 'dialog');
      side.setAttribute('aria-modal', 'true');
    } else {
      side.removeAttribute('role');
      side.removeAttribute('aria-modal');
    }
    side.inert = drawer && !open;
    $('shade').hidden = !modal;
    toggle.setAttribute('aria-expanded', String(open));
    if (modal) {
      $('nav-close').focus();
      side.querySelector('.side-menu [aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
    }
    else if (drawer && hadFocus) toggle.focus();
  }
  toggle.onclick = () => menu(toggle.getAttribute('aria-expanded') !== 'true');
  $('shade').onclick = $('nav-close').onclick = () => { menu(false); toggle.focus(); };
  mobile.addEventListener('change', () => menu(!mobile.matches && expanded));
  document.addEventListener('keydown', e => {
    if (!document.body.classList.contains('open')) return;
    if (e.key === 'Escape') { menu(false); toggle.focus(); }
    if (e.key === 'Tab') {
      const items = [...side.querySelectorAll('a[href],button:not(:disabled),select:not(:disabled)')].filter(el => el.getClientRects().length);
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  menu(!mobile.matches && expanded);
  const current = side.querySelector('.side-menu [aria-current="page"]');
  if (current && !mobile.matches) current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
`;

const settingsFrameStyles = `
body.settings-frame{--navy:#14213D;--mut:#4A5568;--border:#E2E6ED;--bk-action:var(--color-bk-action);--bk-field:8px;color:var(--navy);background:#F6F7FA}
.settings-frame :is(a,button):not(.skip){min-height:44px}
.settings-frame :focus-visible{outline:3px solid var(--bk-focus)!important;outline-offset:2px!important}
.settings-frame #side :focus-visible{outline-color:white!important;outline-offset:-3px!important}
.settings-frame #side *{border:0;box-shadow:none}
.settings-frame #side .nav{align-items:center;gap:8px;padding:8px;line-height:1.4;margin:0}





.settings-frame #side .foot{padding:0;margin-top:24px}
.settings-frame #side .nav span{overflow-wrap:anywhere}
.settings-frame:has(#bi){--content-width:60rem}
.settings-frame:has(.bk-stats){--content-width:66rem}
.settings-frame:has(:is(#bi,.bk-stats)) #konten .bk-shellbar{padding-inline:max(2rem,(100% - var(--content-width))/2)}
@media(max-width:40rem){.settings-frame:has(:is(#bi,.bk-stats)) #konten .bk-shellbar{padding-inline:1rem}}
.settings-frame #view{max-width:calc(var(--content-width,80rem) + 4rem);padding:40px 32px;margin:auto;box-sizing:border-box}
.settings-frame .settings-title,.settings-frame .plan,.settings-frame .network-label{display:flex;align-items:center;gap:12px}
.settings-frame #toggle{display:none}
.settings-frame #view h1{font-size:var(--type-page)}
.settings-frame .settings-title{flex-wrap:wrap}
.settings-frame .settings-title .connect-trigger{margin-left:auto}
@media(max-width:1050px){.settings-frame #view{padding:24px 32px}}
@media(max-width:639.98px){.settings-frame #view{padding:24px 16px}}
@media(max-width:1050px){.settings-frame #side #nav-close{min-width:44px;top:14px;right:4px}}
@media(max-width:1050px){.settings-frame #side .brand{font-size:var(--type-section);padding:0 4px;gap:4px}}
@media(max-width:1050px){.settings-frame #toggle{display:inline-flex;width:44px;background:white;border:1px solid var(--border);border-radius:8px;color:var(--navy)}}
.settings-frame #view .settings-title h1{margin:0;color:inherit;letter-spacing:normal}
`;


function shellTopbar(active, user, title) {
  const main = active.startsWith('main-');
  const root = active === 'main-overview';
  const group = enterpriseSections.find(([, items]) => items.some(([key]) => key === active));
  const current = group?.[1].find(([key]) => key === active)?.[2] || title;
  const trail = [];
  if (!root) trail.push('<a href="/dashboard">Dasbor</a>');
  if (!main && active !== 'settings') trail.push('<a href="/dashboard/settings">Pengaturan</a>');
  trail.push(`<span aria-current="page">${esc(root ? 'Dasbor' : current)}</span>`);
  return `<div class="bk-ui bk-topbar bk-shellbar">
    <button type="button" id="toggle" aria-controls="side" aria-label="Buka navigasi">${icon('panel')}</button>
    <nav aria-label="Jejak navigasi"><ol>${trail.map(item => `<li>${item}</li>`).join('')}</ol></nav>
    <span class="bk-mode">${user?.mode === 'developer' ? 'Developer' : 'Creator & Business'}</span>
  </div>`;
}

export function shellPage({ title, active, user, body, pageStyles = '', scheduled }) {
  const social = active === 'accounts';
  const main = active.startsWith('main-');
  const enterprise = enterprisePages.has(active) || main;
  const category = sections.find(([, items]) => items.some(([key]) => key === active))?.[0] || 'Other apps';
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · BeresKonten</title><link rel="icon" href="/favicon.ico">
<style>${shellBase}\n${accountStyles}${enterprise ? settingsFrameStyles : ''}${social ? socialStyles : ''}${pageStyles}${dashboardType}${enterprise ? shellTheme : ''}${enterprise ? interactionStyles + settingsThemeStyles : ''}</style>
${enterprise ? `<script data-user="${esc(user?.id || '')}">${settingsThemeScript}</script>` : ''}</head>
<body class="account-page${enterprise ? ' settings-frame' : ''}${social ? ' social' : ''}">
${enterprise ? `<a class="skip" href="#konten">Lewati ke konten utama</a>
<button id="shade" tabindex="-1" aria-label="Tutup navigasi" hidden></button>
${sidebar(scheduled, active, user)}
<main id="konten" tabindex="-1">
  ${shellTopbar(active, user, title)}
  <div id="view">
  <div class="settings-title"><h1 class="bk-title">${active === 'settings' ? 'Profil dan preferensi' : esc(title)}</h1>${social ? connectButton : ''}</div>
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
  ${interactionClient}
  ${recoveryClient}
  ${editorRecovery}
  ${social ? `
  for (const link of document.querySelectorAll('[data-account-page]')) {
    const url = new URL(link.href);
    const filters = new URLSearchParams(location.search);
    for (const key of ['platform','limit','search','status']) {
      if (filters.has(key)) url.searchParams.set(key, filters.get(key));
    }
    link.href = url.href;
  }
  const busy = $('social-busy');
  function pending(text) {
    busy.textContent = text;
    busy.hidden = false;
  }
  const dialog = $('connect-dialog');
  const linkDialog = $('connect-link-dialog');
  const linkOpen = $('connect-link-open');
  // Tautan hasil buat tampil sekali: langsung buka modal tautan, bukan modal platform.
  if ($('connect-link') && !linkDialog.open) {
    linkDialog.showModal();
    $('connect-link').focus();
  }
  const triggers = [...document.querySelectorAll('.connect-trigger')];
  const errorBox = $('connect-error');
  let opener = triggers[0];
  let connecting = null;
  let connectTimer;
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
    clearTimeout(connectTimer);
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
      if (connecting || linkDialog.open) return;
      linkDialog.showModal();
      linkDialog.scrollTop = 0;
      $('connect-link-close').focus({preventScroll:true});
    });
    $('connect-link-close').onclick = () => linkDialog.close();
    linkDialog.addEventListener('close', () => {
      (dialog.open ? linkOpen : opener).focus({preventScroll:true});
    });
    linkDialog.addEventListener('click', event => {
      if (event.target !== linkDialog) return;
      const box = linkDialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) linkDialog.close();
    });
    linkDialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const stops = [...linkDialog.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea')].filter(el => !el.disabled && el.getClientRects().length);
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
    connectTimer = setTimeout(()=>{
      resetConnect();
      displayError('Belum ada respons. Periksa koneksi dan daftar akun sebelum mencoba lagi.');
    },20000);
    row.setAttribute('aria-busy','true');
    row.querySelector('.connect-progress').textContent = 'Memuat…';
    dialog.querySelectorAll('a.connect-row[href]').forEach(item => item.setAttribute('aria-disabled','true'));
    // Preserve the original link navigation. Mark only this browser history entry.
    try { history.replaceState({...history.state, bkConnectFrom:triggers.indexOf(opener)}, ''); } catch {}
  });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const stops = [...dialog.querySelectorAll('button:not(:disabled),a[href]')].filter(el=>el.getClientRects().length);
    if (!stops.length) return;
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
