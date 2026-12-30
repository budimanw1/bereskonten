import { tokens, accessibility, publicBrand, wordmarkStyles, escapeUI as esc } from './ui-system.js';

export const readingStyles = `
${tokens}
${accessibility}
${wordmarkStyles}
*{box-sizing:border-box}
body{margin:0;background:var(--bk-page);font:1rem/1.65 var(--bk-font);color:var(--bk-ink)}
a{color:var(--bk-action);text-underline-offset:.2em}
a:hover{text-decoration-thickness:2px}
.skip{position:absolute;left:-100vw;top:.5rem;z-index:9;background:white;padding:.6rem 1rem}
.skip:focus{left:1rem}
.public-bar,footer{background:white;border-block:1px solid var(--bk-line)}
.inner,.reading,article,.doc-list,main{min-width:0}
.inner,.reading{width:min(76rem,100% - 2rem);margin-inline:auto}
.inner,.public-links,.next-links,.page-tools{display:flex;flex-wrap:wrap;gap:.5rem 1.15rem;align-items:center}
.inner{min-height:4.5rem;padding-block:.75rem}
.public-links{margin-left:auto;font-size:.925rem;font-weight:600}
.public-links a,footer a{color:var(--bk-navy);display:inline-flex;align-items:center;min-height:2.75rem;text-decoration:none}
.public-links a:hover,footer a:hover,.public-links a[aria-current]{color:var(--bk-action);text-decoration:underline}
a.cta,a.cta:hover{background:var(--bk-action);color:white;border-radius:var(--bk-field);padding:.55rem 1rem;text-decoration:none;font-weight:700}
a.cta:hover{background:var(--bk-hover)}
.reading{display:grid;grid-template-columns:minmax(15rem,18rem) minmax(0,1fr);gap:var(--bk-space);align-items:start;margin-block:clamp(1rem,3vw,2.25rem)}
.reading main,.doc-list,dialog{background:white;border:1px solid var(--bk-line);border-radius:var(--bk-radius);padding:clamp(1rem,3.5vw,2.75rem);box-shadow:var(--bk-shadow)}
.reading main{color:#2a3954}
.reading main p,.reading main section{max-width:72ch}
.reading h1,.reading h2{color:var(--bk-navy);line-height:1.22;letter-spacing:-.035em;text-wrap:balance}
.reading h1{font-size:clamp(1.7rem,4vw,2.4rem);margin:.35rem 0 1rem}
.reading h2{font-size:1.2rem;margin:0 0 .65rem}
.eyebrow,.effective,.doc-list h2{font-size:.875rem;color:var(--bk-muted);font-weight:650}
.reading p,.reading section ul,.reading section ol{margin:.65rem 0}
.reading section li+li{margin-top:.55rem}
.reading section{padding-block:1.4rem;border-top:1px solid var(--bk-line)}
.reading section:target h2{color:var(--bk-action)}
.reading .intro{margin:1rem 0 2rem;font-size:1.06rem}
.doc-list{padding:1rem;position:sticky;top:1rem;max-height:calc(100dvh - 2rem);overflow:auto;scroll-padding-block:1rem}
.doc-list ol{list-style:none;padding:0;margin:0}
.doc-list h2{margin:1rem .6rem .4rem;letter-spacing:0}
.doc-list a,.results a{display:block;min-height:2.55rem;padding:.5rem .65rem;line-height:1.5;font-size:.94rem;color:var(--bk-navy);border-radius:9px;text-decoration:none}
.doc-list a:hover,.results a:hover{background:var(--bk-page);text-decoration:underline}
.doc-list a[aria-current]{background:var(--bk-tint);box-shadow:inset 3px 0 var(--bk-action);color:var(--bk-action);font-weight:700}
summary{cursor:pointer;font-weight:700;padding:.5rem;min-height:44px}
.doc-list summary{display:none}
.next-links{align-items:stretch;margin-top:2rem;gap:.8rem}
.next-links a{flex:1 1 12rem;padding:.9rem 1rem;border:1px solid var(--bk-line);border-radius:12px;text-decoration:none;font-weight:650}
.next-links a:hover{background:var(--bk-tint)}
.next-links span{display:block;color:var(--bk-muted);font-weight:400;font-size:.875rem}
.page-tools{border-top:1px solid var(--bk-line);margin-top:2rem;padding-top:1rem;font-size:.91rem}
.page-tools a{min-height:2rem}
footer .inner{font-size:.875rem}
footer b{margin-right:auto}
button,input{padding:.6rem .8rem;border-radius:var(--bk-field);font:inherit;color:var(--bk-ink);border:1px solid var(--bk-control);min-height:44px;background:white;max-width:100%}
button{font-weight:600;cursor:pointer}
button:hover{background:var(--bk-page)}
#search-docs{display:flex;justify-content:space-between;align-items:center;width:100%;font-size:.9rem}
kbd{padding:1px 5px;font-size:.8rem;color:var(--bk-muted)}
dialog{width:min(92vw,34rem);padding:1.25rem;max-height:85dvh;color:var(--bk-ink);overflow:auto}
dialog::backdrop{background:#101b3780}
dialog input{display:block;width:100%;margin-block:.7rem}
dialog .dialog-title{display:flex;align-items:center;justify-content:space-between;gap:.5rem}
dialog h2{margin:0;font-size:1.2rem}
.results{margin-top:.5rem}
.results a:focus-visible{outline-offset:-3px;background:var(--bk-tint);color:var(--bk-action)}
.search-tip{color:var(--bk-muted);font-size:.86rem;margin:.15rem 0}
.reading section{scroll-margin-top:1rem}
.doc-list nav :focus-visible{outline-offset:-3px}
#found{font-size:.875rem;color:var(--bk-muted)}
code{font-size:.92em;background:var(--bk-page);padding:.12rem .35rem;border-radius:.35rem;overflow-wrap:anywhere}
@media(max-width:920px){
  .inner{justify-content:space-between}
  .public-links{margin:0;gap:.2rem 1rem}
  .reading{grid-template-columns:minmax(0,1fr);gap:.85rem}
  .doc-list{position:static;max-height:none;padding:.75rem}
  .doc-list summary{display:list-item}
  .doc-list details[open] nav{max-height:45dvh;overflow:auto;padding:.4rem}
  #search-docs{margin-bottom:.25rem}
}
@media(max-width:510px){
  .public-links{font-size:.875rem;gap:.25rem 1rem}
  .public-links a{min-height:2.25rem}
  .public-links .cta{min-height:44px}
  footer b{width:100%}
}
@media print{.public-bar,.doc-list,.page-tools,.next-links,footer,.skip{display:none}.reading{display:block;width:100%}.reading main{border:none;box-shadow:none}}
`;

export function publicHeader(category) {
  const links = [['panduan','/docs','Panduan'],['platform','/docs/tiktok','Platform'],['developer','/docs/api','Developer']];
  return `<a class="skip" href="#utama">Lewati navigasi</a>
    <header class="public-bar"><div class="inner">${publicBrand}
      <nav class="public-links" aria-label="Navigasi utama">
        ${category ? links.map(([id,path,name]) => `<a href="${path}"${id === category ? ' aria-current="true"' : ''}>${name}</a>`).join('') :
        '<a href="/docs">Panduan</a><a href="/login">Masuk</a><a href="/register">Daftar gratis</a>'}
        <a class="cta" href="/dashboard">Buka dasbor</a>
      </nav>
    </div></header>`;
}
export const publicFooter = `<footer><div class="inner"><b>BeresKonten</b><a href="/">Beranda</a>
  <a href="/docs/api-reference">Referensi API</a><a href="/docs/changelog">Changelog</a>
  <a href="/privacy">Privasi</a><a href="/terms">Syarat Layanan</a></div></footer>`;

// The page index stays in the Worker. Only render its existing titles and body text.
export function docsView({ slug, title, body, section, sections, pages }) {
  const path = id => '/docs' + (id ? '/' + id : '');
  const groups = sections[section];
  const topics = groups.flatMap(([,items]) => items);
  const index = topics.indexOf(slug);
  const link = (id, label) => id === undefined || !pages[id] ? '' :
    `<a href="${path(id)}"><span>${label}</span>${esc(pages[id][0])}</a>`;
  const nav = groups.map(([group, items]) =>
    `<h2>${esc(group)}</h2>` + items.filter(id => pages[id]).map(id =>
      `<a href="${path(id)}"${id === slug ? ' aria-current="page"' : ''}>${esc(pages[id][0])}</a>`).join('')).join('');
  const article = esc(body).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>').replace(/\n/g,'<br>');
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${esc(title)} · Panduan BeresKonten</title><link rel="icon" href="/favicon.ico"><style>${readingStyles}</style></head>
    <body>${publicHeader(section)}
    <div class="reading">
      <aside class="doc-list">
        <button id="search-docs" aria-haspopup="dialog">Cari panduan <kbd>Ctrl K</kbd></button>
        <details open><summary>Topik panduan</summary><nav aria-label="Topik panduan">${nav}</nav></details>
      </aside>
      <main id="utama" tabindex="-1">
        <div class="eyebrow">Panduan / ${esc(groups.find(([,items]) => items.includes(slug))?.[0] || 'Mulai')}</div>
        <h1>${esc(title)}</h1><p>${article}</p>
        <div class="page-tools"><a href="/dashboard">Buka dasbor</a><a href="/docs/checklist">Checklist fitur</a><a href="/docs/api-reference">Referensi API</a></div>
        <nav class="next-links" aria-label="Topik terkait">${link(topics[index-1],'Sebelumnya')}${link(topics[index+1],'Berikutnya')}</nav>
      </main>
    </div>${publicFooter}
    <dialog aria-labelledby="search-heading" id="finder">
      <div class="dialog-title"><h2 id="search-heading">Cari panduan</h2><form method="dialog"><button>Tutup</button></form></div>
      <input id="term" type="search" aria-describedby="search-tip" aria-label="Cari judul panduan" placeholder="Ketik judul atau topik" autofocus>
      <div id="found" role="status"></div>
      <p class="search-tip" id="search-tip">Gunakan tombol panah untuk memilih topik dan Enter untuk membukanya.</p>
      <nav aria-label="Hasil pencarian" class="results">${Object.entries(pages).map(([id,[text]]) =>
        `<a href="${path(id)}">${esc(text)}</a>`).join('')}</nav>
    </dialog>
    <script>
      ${readingClient}
      const dialog = document.getElementById('finder');
      const term = document.getElementById('term');
      const results = Array.from(dialog.querySelectorAll('a'));
      const update = () => {
        const query = term.value.trim().toLowerCase();
        let count = 0;
        for (const a of results) {
          a.hidden = !a.textContent.toLowerCase().includes(query);
          if (!a.hidden) count++;
        }
        document.getElementById('found').textContent = count ? count + ' topik ditemukan' : 'Tidak ada topik yang cocok.';
      };
      function openSearch() {
        update();
        if (!dialog.open) dialog.showModal();
        term.focus();
        term.select();
      }
      document.getElementById('search-docs').onclick = openSearch;
      term.oninput = update;
      dialog.addEventListener('keydown', e => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const items = results.filter(link => !link.hidden);
        if (e.target === term && e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          items[0]?.click();
          return;
        }
        if (!['ArrowDown','ArrowUp'].includes(e.key) || !items.length) return;
        e.preventDefault();
        const position = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') items[(position + 1) % items.length].focus();
        else if (position === 0) term.focus();
        else items[position < 0 ? items.length - 1 : position - 1].focus();
      });
      document.addEventListener('keydown', event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          openSearch();
        }
      });
    </script></body></html>`;
}

export const readingClient = `
  const compact = matchMedia('(max-width:920px)');
  const contents = document.querySelector('.doc-list details');
  function adjustContents(){ contents.open = !compact.matches; }
  adjustContents();
  compact.addEventListener('change', adjustContents);
  const chapters = Array.from(contents.querySelectorAll('a[href^="#"]'));
  if (chapters.length) {
    function markSection() {
      for (const link of chapters) {
        if (link.hash === location.hash) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }
    markSection();
    window.addEventListener('hashchange', markSection);
    contents.addEventListener('click', e => {
      const link = e.target.closest('a[href^="#"]');
      if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (compact.matches) contents.open = false;
      const part = document.getElementById(link.hash.slice(1));
      part?.focus({preventScroll:true});
    });
  }
`;

