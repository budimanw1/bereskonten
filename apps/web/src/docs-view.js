import { referenceMarkup, referenceStyles } from './api-reference.js';
import { referenceClient } from './api-reference-client.js';
import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { guide } from './docs-content.js';
import { catalog } from './docs-tools.js';
import { docsStyles, docsClient } from './docs-interactions.js';

const groups = [
  ['panduan','Mulai di sini',['','mulai','akun','paket']],
  ['panduan','Konten dan jadwal',['ide','buat-post','antrean','kalender','media','kualitas-video','link']],
  ['panduan','Interaksi',['komentar','feed','inbox','otomasi','statistik']],
  ['panduan','Tim dan akun',['workspace','anggota','pengaturan']],
  ['panduan','Asisten AI',['ai','contoh-prompt','agent','n8n']],
  ['panduan','Bantuan',['checklist','batasan','keamanan','bantuan']],
  ['platform','Platform',['instagram','facebook','threads','tiktok','youtube','linkedin','pinterest','telegram','x','discord']],
  ['developer','REST API',['api','api-reference','api/posts','api/ideas','api/media','api/feed','api/inbox','api/profile','api/connect-links','api/komentar-statistik','api/webhook','api/atribusi','api/error','api/rate-limit']],
  ['developer','MCP dan versi',['mcp','changelog']]
];
const topics = groups.flatMap(([,group,ids])=>ids.map(id=>({id,group})));
const aliases = {
  'api/ide':'api/ideas','api/connect_link':'api/connect-links','api/tautan-sambung':'api/connect-links','api/feeds':'api/feed','api/profiles':'api/profile','api/inbox-dm':'api/inbox','agents':'agent','panduan-agent':'agent','ai/prompts':'contoh-prompt','api/profil':'api/profile','api/connect-link':'api/connect-links',
  'api/idea':'api/ideas','connect-link':'api/connect-links',prompt:'contoh-prompt',prompts:'contoh-prompt',
  'ai/prompt':'contoh-prompt','ai/agent':'agent','video-quality':'kualitas-video','api/agent':'agent',
  'api/mentions':'api/feed','mcp/tools':'mcp','ai-agent':'agent','panduan':''
};
const url = id => '/docs'+(id?'/'+id:'');
const routes = {
  mulai:'/dashboard/compose', akun:'/dashboard/accounts',paket:'/dashboard/billing',ide:'/dashboard/ideas',
  'buat-post':'/dashboard/compose',antrean:'/dashboard/queue',kalender:'/dashboard/calendar',link:'/dashboard/links',
  inbox:'/dashboard/inbox',otomasi:'/dashboard/inbox',statistik:'/dashboard/stats',pengaturan:'/dashboard/settings',
  workspace:'/dashboard/workspaces',anggota:'/dashboard/members',ai:'/dashboard/mcp',mcp:'/dashboard/mcp',api:'/dashboard/api-key'
};
const related = {
  '':['mulai','contoh-prompt','kualitas-video','api-reference'], ide:['api/ideas'], feed:['api/feed'],
  inbox:['api/inbox','otomasi'], akun:['api/connect-links'],pengaturan:['api/profile'],youtube:['kualitas-video'],
  ai:['contoh-prompt','agent','mcp'],agent:['mcp','api/posts'],mcp:['ai','contoh-prompt','agent'],
  'api-reference':groups.find(([,group])=>group==='REST API')[2].filter(id=>id!=='api-reference'),
  'api':['api-reference','mcp'], 'buat-post':['kualitas-video','api/posts']
};
function cards(ids) {
  return `<div class="doc-cards">${ids.map(id=>`<a href="${url(id)}"><strong>${esc(guide[id][0])} <span aria-hidden="true">→</span></strong>
    <small>${esc(guide[id][1])}</small></a>`).join('')}</div>`;
}
function snippet(code,prompt) {
  const label = prompt?'Prompt':code.startsWith('{')?'JSON-RPC':'Contoh';
  return `<div class="sample"><div><span>${label}</span><button type="button" data-copy>Salin</button></div>
    <pre tabindex="0" aria-label="Contoh yang dapat disalin"><code>${esc(code)}</code></pre><span role="status"></span></div>`;
}
function tools() {
  return `<section id="tools"><h2>${catalog.length} tool MCP</h2>
    <label for="tool-query">Cari nama atau fungsi tool</label>
    <input type="search" id="tool-query" placeholder="Misalnya list_ideas atau komentar">
    <p role="status" id="tool-count"></p>
    <dl>${catalog.map(([name,description])=>`<div id="tool-${name}" tabindex="-1">
      <dt><code>${esc(name)}</code></dt><dd>${esc(description)}</dd></div>`).join('')}</dl>
  </section>`;
}
function searchResults() {
  return topics.map(({id,group})=>{
    const [title,lead,...parts]=guide[id];
    const key = [id,lead,...parts.flat(),...Object.keys(aliases).filter(alias=>aliases[alias]===id)].join(' ');
    return `<a data-terms="${esc(key)}" href="${url(id)}">${esc(title)}<small>${esc(group)}</small></a>`;
  }).join('')+catalog.map(([name,description])=>`<a data-tool data-terms="${esc(description)}" href="/docs/mcp#tool-${name}">${esc(name)}<small>MCP</small></a>`).join('');
}
export function renderDocs(slug, {readingStyles,readingClient,publicHeader,publicFooter}) {
  const raw = slug.replace(/\/+$/,'');
  const id = Object.hasOwn(aliases,raw)?aliases[raw]:raw;
  const index = topics.findIndex(item=>item.id===id);
  const [title,lead,...parts] = index<0?['Topik tidak ditemukan','Cari judul, nama tool, atau endpoint. Kamu juga bisa melanjutkan dari topik berikut.']:guide[id];
  const tabTitle = id === '' ? title : `${title} · ${guide[''][0]}`;
  const [section,group] = groups.find(([, ,ids])=>ids.includes(id)) || ['panduan','Pencarian'];
  const nav = groups.filter(([cat])=>cat===section).map(([,heading,ids])=>`<h2>${esc(heading)}</h2>${ids.map(key=>
    `<a href="${url(key)}"${id===key?' aria-current="page"':''}>${esc(guide[key][0])}</a>`).join('')}`).join('');
  const pager = (topic,label,rel)=>!topic?'':`<a rel="${rel}" href="${url(topic.id)}"><span>${label}</span>${esc(guide[topic.id][0])}</a>`;
  const reference=id==='api-reference';
  const links = index<0 ? related[''] : related[id];
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${esc(tabTitle)}</title><meta name="description" content="${esc(lead)}">
    ${index<0?'<meta name="robots" content="noindex">':''}
    <link rel="icon" href="/favicon.ico"><style>${readingStyles}${docsStyles}${reference?referenceStyles:''}</style></head>
    <body>${publicHeader(section)}
      <div class="reading">
        <aside class="doc-list">
          <button id="search-docs" aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k">Cari panduan <kbd>Ctrl K</kbd></button>
          <details open><summary>Topik panduan</summary><nav aria-label="Topik panduan">${nav}</nav></details>
        </aside>
        <main id="utama" tabindex="-1">
          <div class="eyebrow"><a href="/docs">Panduan</a> / ${esc(group)}</div>
          <h1>${esc(title)}</h1><p class="intro">${esc(lead)}</p>
          ${reference?referenceMarkup:''}
          ${parts.map(([heading,text,code])=>`<section><h2>${esc(heading)}</h2><p>${esc(text)}</p>
            ${code?snippet(code,id==='contoh-prompt'):''}</section>`).join('')}
          ${reference?'<h2>Panduan terkait</h2>':''}
          ${links?cards(links):''}
          ${id==='mcp'?tools():''}
          <div class="page-tools"><a class="cta" href="${routes[id] || '/dashboard'}">${routes[id]?'Buka fitur di dasbor':'Buka dasbor'}</a>
          ${reference?'<a href="/docs/changelog">Catatan perubahan</a>':'<a href="/docs/api-reference">Referensi API</a>'}<a href="/docs/bantuan">Bantuan</a></div>
          ${index<0?'':`<nav class="next-links" aria-label="Urutan panduan">${pager(topics[index-1],'← Sebelumnya','prev')}${pager(topics[index+1],'Berikutnya →','next')}</nav>`}
        </main>
      </div>${publicFooter}
      <dialog id="finder" aria-labelledby="search-heading">
        <div class="dialog-title"><h2 id="search-heading">Cari panduan</h2><form method="dialog"><button>Tutup</button></form></div>
        <input type="search" id="term" aria-describedby="found" aria-label="Cari topik, endpoint, atau tool MCP" placeholder="Cari topik, endpoint, atau tool MCP" autofocus>
        <div class="search-meta"><span id="found" role="status"></span><button id="clear-search" type="button" hidden>Hapus pencarian</button></div>
        <nav class="results" aria-label="Hasil pencarian">${searchResults()}</nav>
      </dialog>
      <script>${readingClient}
      ${docsClient}</script>${reference?`<script>${referenceClient}</script>`:''}
    </body></html>`;
}
