import { renderDocs } from './docs-view.js';
import { publicPalette, tokens, accessibility, publicBrand, wordmarkStyles, escapeUI as esc } from '../../../packages/ui/src/ui-system.js';

export const readingStyles = `
${tokens}
${publicPalette}
${accessibility}
${wordmarkStyles}
*{box-sizing:border-box}
body{margin:0;background:var(--bk-page);font:1rem/1.65 var(--bk-font);color:var(--bk-ink)}
a{color:var(--bk-link);text-underline-offset:.2em}
a:hover{text-decoration-thickness:2px}
.skip{position:absolute;left:-100vw;top:.5rem;z-index:9;background:var(--bk-paper);padding:.6rem 1rem}
.skip:focus{left:1rem}
.public-bar,footer{background:var(--bk-paper);border-block:1px solid var(--bk-line)}
.inner,.reading,article,.doc-list,main{min-width:0}
.inner,.reading{width:min(76rem,100% - 2rem);margin-inline:auto}
.inner,.public-links,.next-links,.page-tools{display:flex;flex-wrap:wrap;gap:.5rem 1.15rem;align-items:center}
.inner{min-height:4.5rem;padding-block:.75rem}
.public-links{margin-left:auto;font-size:.925rem;font-weight:600}
.public-links a,footer a{color:var(--bk-ink);display:inline-flex;align-items:center;min-height:2.75rem;text-decoration:none}
.public-links a:hover,footer a:hover,.public-links a[aria-current]{color:var(--bk-link);text-decoration:underline}
a.cta,a.cta:hover{min-height:2.75rem;display:inline-flex;align-items:center;background:var(--bk-action);color:white;border-radius:var(--bk-field);padding:.55rem 1rem;text-decoration:none;font-weight:700}
a.cta:hover{background:var(--bk-hover)}
.reading{display:grid;grid-template-columns:minmax(15rem,18rem) minmax(0,1fr);gap:var(--bk-space);align-items:start;margin-block:clamp(1rem,3vw,2.25rem)}
.reading main,.doc-list,dialog{background:var(--bk-paper);border:1px solid var(--bk-line);border-radius:var(--bk-radius);padding:clamp(1rem,3.5vw,2.75rem);box-shadow:var(--bk-shadow)}
.reading main{color:var(--bk-ink);overflow-wrap:anywhere}
.doc-list nav a:focus-visible{outline-offset:-2px}
.reading main section:target{border-top-color:var(--bk-link)}
.next-links a{min-width:0;overflow-wrap:anywhere}
.reading main p,.reading main section{max-width:72ch}
.reading h1,.reading h2{color:var(--bk-ink);line-height:1.22;letter-spacing:-.035em;text-wrap:balance}
.reading h1{font-size:clamp(1.7rem,4vw,2.4rem);margin:.35rem 0 1rem}
.reading h2{font-size:1.2rem;margin:0 0 .65rem}
.eyebrow,.effective,.doc-list h2{font-size:.875rem;color:var(--bk-muted);font-weight:650}
.reading p,.reading section ul,.reading section ol{margin:.65rem 0}
.reading section li+li{margin-top:.55rem}
.reading section{padding-block:1.4rem;border-top:1px solid var(--bk-line)}
.reading section:target h2{color:var(--bk-link)}
.reading .intro{margin:1rem 0 2rem;font-size:1.06rem}
.doc-list{padding:1rem;position:sticky;top:1rem;max-height:calc(100dvh - 2rem);overflow:auto;scroll-padding-block:1rem}
.doc-list ol{list-style:none;padding:0;margin:0}
.doc-list h2{margin:1rem .6rem .4rem;letter-spacing:0}
.doc-list a,.results a{display:block;min-height:2.75rem;padding:.5rem .65rem;line-height:1.5;font-size:.94rem;color:var(--bk-ink);border-radius:9px;text-decoration:none}
.doc-list a:hover,.results a:hover{background:var(--bk-page);text-decoration:underline}
.doc-list a[aria-current]{background:var(--bk-tint);box-shadow:inset 3px 0 var(--bk-action);color:var(--bk-link);font-weight:700}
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
button,input{padding:.6rem .8rem;border-radius:var(--bk-field);font:inherit;color:var(--bk-ink);border:1px solid var(--bk-control);min-height:44px;background:var(--bk-paper);max-width:100%}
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
  .public-links a{min-height:2.75rem}
  .public-links .cta{min-height:44px}
  .public-links{width:100%;gap:.25rem .75rem}
  .reading main{padding:1rem}
  .reading main section{scroll-margin-top:1rem}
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
export const publicFooter = `<footer><div class="inner"><b>BeresKonten dikelola oleh NAIKIN IMPERA DIGITAL</b><a href="/">Beranda</a>
  <a href="/docs/api-reference">Referensi API</a><a href="/docs/changelog">Changelog</a>
  <a href="/privacy">Privasi</a><a href="/terms">Syarat Layanan</a></div></footer>`;

export function docsView({ slug }) {
  return renderDocs(slug, { readingStyles, readingClient, publicHeader, publicFooter });
}

export const readingClient = `
  const compact = matchMedia('(max-width:920px)');
  const contents = document.querySelector('.doc-list details');
  function adjustContents(){ contents.open = !compact.matches; }
  adjustContents();
  contents.querySelector('nav').addEventListener('click',event=>{
    const link=event.target.closest('a');
    if (!link || !compact.matches || !link.getAttribute('href').startsWith('#')) return;
    const target=document.getElementById(link.hash.slice(1));
    if (target) { contents.open=false; target.focus(); }
  });
  compact.addEventListener('change', adjustContents);
`;

