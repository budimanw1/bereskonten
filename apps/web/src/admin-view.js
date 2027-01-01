import { publicBoot, publicTheme } from '../../../packages/ui/src/public-theme.js';
import { tokens, publicPalette } from '../../../packages/ui/src/ui-system.js';
import { interactionStyles, interactionClient } from '../../../packages/ui/src/interaction.js';
import { shellTheme } from '../../../packages/ui/src/shell-theme.generated.js';
import { icon } from '../../../packages/ui/src/dashboard-icons.js';
import { QRIS_PLAN_PRICES_IDR, QRIS_PERIOD_DISCOUNTS } from '../../api/src/qris-payments.js';
import { PLAN_ACCOUNT_LIMITS } from '../../api/src/accounts.js';
import { adminStyles } from './admin-styles.js';
import { adminClient } from './admin-client.js';
import { adminUserClient } from './admin-user.js';

const groups = [
  ['Operasional',[['summary','Ringkasan','dash'],['users','Pengguna','members'],['workspace','Workspace','coffee']]],
  ['Bisnis',[['revenue','Revenue','chart'],['voucher','Voucher','gift'],['plans','Pengaturan paket','card']]],
  ['Pemantauan',[['operations','Layanan dan antrean','list'],['errors','Error','alert'],['platform','Platform','link'],['audit','Audit log','list']]]
];
const rupiah = n => 'Rp'+n.toLocaleString('id-ID');

export function adminView() {
  return `<!doctype html><html lang="id"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
    <title>Super admin · BeresKonten</title><link rel="icon" href="/favicon.ico">
    <script>${publicBoot}</script>
    <style>${tokens}${publicPalette}${publicTheme}${shellTheme}${adminStyles}${interactionStyles}</style></head>
    <body class="bk-ui">
    <a href="#content" class="skip">Lewati navigasi</a>
    <aside class="bk-sidebar" id="sidebar">
      <header><div class="brand"><img src="/bereskonten-app.png" width="32" height="32" alt="">BeresKonten</div>
        <button class="bk-nav" id="toggle" aria-expanded="false" aria-controls="menu">${icon('panel')} Menu admin</button></header>
      <nav id="menu" aria-label="Super admin">
        ${groups.map(([name,items])=>`<div class="bk-group">${name}</div>
          ${items.map(([id,title,glyph])=>`<a class="bk-nav" href="#${id}">${icon(glyph)}${title}</a>`).join('')}`).join('')}
      </nav>
      <footer><a class="bk-nav" href="/dashboard">${icon('left')}Kembali ke dasbor</a></footer>
    </aside>
    <main id="content" tabindex="-1">
      <div class="between"><div><p class="bk-help">Super admin</p><h1 id="title" class="bk-title" tabindex="-1">Ringkasan</h1></div>
        <button id="reload" class="bk-button">Muat ulang</button></div>
      <noscript>Aktifkan JavaScript untuk memuat data admin.</noscript>
      <p role="status" id="notice" aria-atomic="true"></p>
      <div id="filters"></div><div id="output" class="stack" role="region" aria-labelledby="title" tabindex="-1"></div>
    </main>
    <template id="prices">
      <section class="bk-card stack"><h2 class="bk-heading">Harga dan batas akun</h2>
        <p>Harga per bulan. Untuk mengubah paket seseorang, buka detail pengguna.</p>
        <div class="metrics">${Object.entries(QRIS_PLAN_PRICES_IDR).map(([id,n])=>`
          <div class="inset"><strong>${id[0].toUpperCase()+id.slice(1)}</strong><b>${rupiah(n)}</b>
            <p>${PLAN_ACCOUNT_LIMITS[id]} akun</p></div>`).join('')}</div>
        <p>Diskon periode · ${Object.entries(QRIS_PERIOD_DISCOUNTS).map(([m,d])=>m+' bulan ('+d+'%)').join(' · ')}</p>
        <a class="bk-button" href="#users">Kelola paket pengguna</a>
      </section>
    </template>
    <dialog class="bk-card" id="detail" aria-labelledby="dialog-title">
      <div class="between"><h2 id="dialog-title" class="bk-heading" tabindex="-1">Detail pengguna</h2>
      <button class="bk-button" id="close">Tutup</button></div>
      <div id="panel" class="stack"></div>
    </dialog>
    <script>(()=>{${adminClient}
    ${adminUserClient}
    ${interactionClient}
    navigate();
    })();</script></body></html>`;
}
