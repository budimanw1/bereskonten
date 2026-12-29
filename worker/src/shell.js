// Shell bersama BeresKonten: SATU sidebar utama untuk dashboard dan
// pengaturan. Pengaturan adalah submenu di dalam shell yang sama,
// bukan sidebar kedua yang berbeda.
import { A11Y_CSS } from './a11y-css.js';

const esc = (v) => String(v ?? '').replace(/[&<>\"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const SHELL_CSS = `
*{box-sizing:border-box}body{margin:0;background:#f5f7fb;color:#1C2C50;font:16px/1.6 system-ui,sans-serif}
.layout{display:grid;grid-template-columns:260px 1fr;min-height:100dvh}
aside{background:#fff;border-right:1px solid #d7dfea;padding:20px 16px;display:flex;flex-direction:column;gap:2px}
.logo{font-size:23px;font-weight:800;letter-spacing:-.6px;margin-bottom:14px}.logo span{color:#EC4380}
aside h2{margin:16px 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#47566e}
aside a{color:#273650;text-decoration:none;padding:7px 10px;border-radius:10px;display:flex;align-items:center;min-height:44px}
aside a:hover{background:#fff0f6;color:#bc215b}
aside a.active{background:#fff0f6;color:#a81c52;font-weight:800;box-shadow:inset 4px 0 #b81c58}
aside a.active::before{content:"▸";margin-right:6px;font-weight:800}
aside ul{list-style:none;margin:0;padding:0}aside li{padding:5px 10px;font-size:14px}
.submenu{margin:2px 0 6px 14px;border-left:2px solid #e1e6ef;padding-left:8px}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#0b5c3a;margin-right:8px}
.plus{float:right;background:#b81c58;color:#fff;border-radius:8px;padding:0 9px;font-weight:800;min-height:44px;display:inline-flex;align-items:center}
.sidefoot{margin-top:auto;border-top:1px solid #e1e6ef;padding-top:12px}
main{padding:24px 22px 90px;max-width:1100px;width:100%;margin:auto}
h1{font-size:28px;letter-spacing:-.6px;margin:0 0 4px}h2{font-size:19px;margin:28px 0 12px}h3{margin:0 0 8px;font-size:16px}
.muted{color:#47566e}.card{background:#fff;border:1px solid #d7dfea;border-radius:18px;padding:18px}
.btn{display:inline-flex;align-items:center;background:#b81c58;color:#fff;border:0;border-radius:12px;padding:10px 16px;font-weight:700;text-decoration:none;cursor:pointer;min-height:44px}
.btn.ghost{background:#fff0f6;color:#bc215b}
label{display:block;margin:10px 0}input,textarea,select{width:100%;padding:11px 12px;border:1px solid #8fa0b8;border-radius:12px;font:inherit;min-height:44px}
input[type=radio],input[type=checkbox]{width:24px;height:24px;min-height:24px}
button{min-height:44px;font:inherit;cursor:pointer}
@media(max-width:820px){.layout{grid-template-columns:1fr}aside{border-right:0;border-bottom:1px solid #d7dfea}}
${A11Y_CSS}`;

const SETTINGS_KEYS = ['settings', 'billing', 'api-key', 'security', 'delete-account', 'affiliate', 'integrations', 'mcp'];

export function sidebarHtml({ user = null, active = 'overview', destinations = [], counts = {}, platformsConnected = null } = {}) {
  const link = (key, href, label) =>
    `<a href="${href}"${active === key ? ' class="active" aria-current="page"' : ''}>${label}</a>`;
  const inSettings = SETTINGS_KEYS.includes(active);
  const accounts = destinations.length
    ? destinations.map((d) => `<li><span class="dot" aria-hidden="true"></span>${esc(d.name || d.username || d.platform)} <small>${esc(d.platform)}</small></li>`).join('')
    : '<li class="muted">Belum ada akun</li>';
  const pc = platformsConnected ?? new Set(destinations.map((d) => d.platform)).size;
  return `<aside aria-label="Navigasi utama">
<div class="logo">Beres<span>Konten</span></div>
<p class="muted" style="margin:0 0 6px"><b>Workspace utama</b> · <a href="/dashboard/workspaces" style="display:inline-flex;padding:0">Semua workspace</a></p>
<h2>Akun <a class="plus" href="/dashboard#akun" aria-label="Hubungkan akun">+</a></h2>
<ul>${accounts}</ul>
<p><a class="btn" href="/dashboard#buat-post" style="justify-content:center">+ Post baru</a></p>
<h2>Menu</h2>
${link('overview', '/dashboard', 'Overview')}
${link('posts', '/dashboard#post-terakhir', `Post ${counts.total ?? ''}`)}
${link('comments', '/dashboard/accounts', 'Komentar')}
${link('inbox', '/dashboard/accounts', 'Pesan masuk')}
<h2>Terbitkan</h2>
${link('calendar', '/dashboard#buat-post', 'Kalender & jadwal')}
${link('media', '/dashboard/accounts', 'Media & akun')}
<h2>Terlibat</h2>
${link('automations', '/dashboard/accounts', 'Otomasi')}
${link('analytics', '/dashboard#aktivitas', 'Analitik')}
<div class="sidefoot">
${link('mcp', '/dashboard/mcp', 'Hubungkan AI (MCP)')}
${link('affiliate', '/dashboard/affiliate', 'Ajak & dapatkan')}
<a href="/dashboard/settings"${inSettings ? ' class="active" aria-current="true"' : ''}>Pengaturan</a>
${inSettings ? `<div class="submenu" aria-label="Submenu pengaturan">
${link('settings', '/dashboard/settings', 'Profil')}
${link('billing', '/dashboard/billing', 'Paket & tagihan')}
${link('api-key', '/dashboard/api-key', 'API key')}
${link('security', '/dashboard/settings#keamanan', 'Keamanan')}
${link('delete-account', '/dashboard/settings#hapus-akun', 'Hapus akun')}
</div>` : ''}
<p class="card" style="padding:12px;margin:12px 0"><b>${pc}/10 platform terhubung</b></p>
${user ? `<p style="margin:12px 0 0"><b>${esc(user.name || user.email)}</b><br><small class="muted">${esc(user.email)}<br>${user.trial_active ? `Pro Trial · sisa ${user.trial_days_left} hari` : 'Pro Trial berakhir'}</small><br><a href="/auth/logout" style="padding:0;color:#bc215b;font-weight:700">Keluar</a></p>` : '<p><a href="/login">Masuk</a> · <a href="/register">Daftar</a></p>'}
</div>
</aside>`;
}

export function shellPage({ title, active, user, body, destinations = [], counts = {} }) {
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — BeresKonten</title>
<link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/bereskonten-app.png">
<style>${SHELL_CSS}</style></head>
<body><a class="skip" href="#konten">Lewati ke konten utama</a><div class="layout">
${sidebarHtml({ user, active, destinations, counts })}
<main id="konten"><h1>${esc(title)}</h1>${body}</main>
</div></body></html>`;
}
