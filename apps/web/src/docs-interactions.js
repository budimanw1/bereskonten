export const docsStyles = `
.reading{width:min(72rem,100% - 2rem)}
.reading main{overflow-wrap:anywhere}
.reading h1,.reading h2{letter-spacing:-.018em}
.reading h1{font-size:clamp(1.75rem,4vw,2.125rem)}
.reading main :is(.intro,section p){max-width:66ch}
.reading main section{max-width:none}
.eyebrow a,.page-tools a,.doc-list a,.results a,.public-links a{min-height:2.75rem}
.eyebrow a,.page-tools a{display:inline-flex;align-items:center}
.doc-list a,.next-links a,.results a{border-radius:6px}
.doc-list a[aria-current]{border-radius:4px}
.doc-list h2{letter-spacing:0}
#search-docs{position:sticky;top:0;z-index:1}
.next-links a[rel=next]{text-align:end}
.doc-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:.75rem}
.doc-cards a{color:var(--bk-ink);border:1px solid var(--bk-line);border-radius:8px;padding:1rem;text-decoration:none}
.doc-cards a:hover{border-color:var(--bk-link)}
.doc-cards strong{display:flex;justify-content:space-between;gap:.75rem;color:var(--bk-link)}
.doc-cards small,.results small{display:block;color:var(--bk-muted);margin-top:.25rem;font-size:.875rem}
.sample{background:var(--bk-page);border:1px solid var(--bk-line);border-radius:8px;padding:.75rem 1rem;margin-top:1rem}
.sample>div{display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap}
.sample>div span,.sample [role=status],#tool-count{color:var(--bk-muted);font-size:.875rem}
.sample button{padding:.375rem .875rem;font-size:.875rem}
pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:.75rem 0;font-size:.9375rem;line-height:1.65}
pre code{padding:0}
#tools input{display:block;width:100%;margin-top:.5rem}
#tools dl>div{border-top:1px solid var(--bk-line);padding:.875rem .25rem;scroll-margin:1rem}
#tools dl>div:target{background:var(--bk-tint)}
#tools dt{font-weight:600}
#tools dd{margin:.25rem 0 0;font-size:.9375rem}
#finder{overflow:auto;overscroll-behavior:contain}
#finder .search-meta{display:flex;align-items:center;flex-wrap:wrap;gap:.25rem;justify-content:space-between}
#finder .results{min-height:min(8rem,32dvh)}
#finder input{min-width:0}
#finder button{font-size:.875rem}
#tools dl{overflow-wrap:anywhere}
.doc-list{scroll-padding-top:4.75rem}
.doc-list a:focus-visible{outline-offset:-2px}
#finder[open]{display:grid;grid-template-rows:auto auto auto minmax(min(8rem,32dvh),1fr);max-height:85dvh}
#finder .results{overflow:auto;scroll-padding:.5rem;overflow-wrap:anywhere;padding:.375rem}
#finder .results a:focus-visible{outline-offset:-3px}
html:has(#finder[open]){overflow:hidden}
@media(max-width:920px){
  #search-docs{position:static}
  .doc-list details[open] nav{scroll-padding:1rem}
  .reading main{padding:1.25rem}
}
@media(max-width:34rem){
  .public-links{width:100%;gap:.25rem .75rem}
  .public-links .cta{padding-inline:.65rem}
  .next-links a{flex-basis:100%}
  .sample{padding:.75rem}
  #finder{padding:1rem}
}
@media(max-height:30rem){#finder[open]{max-height:97dvh;padding:.5rem}#term{margin:.25rem 0}}
@media print{.sample button,#tool-query,#tools label,#tool-count{display:none}}
`;

export const docsClient = String.raw`
const dialog = document.getElementById('finder');
const searchButton = document.getElementById('search-docs');
const term = document.getElementById('term');
const results = Array.from(dialog.querySelectorAll('a'));
const tools = document.getElementById('tool-query');
const normalize = value=>value.toLowerCase().replace(/[_/.-]+/g,' ').trim();
const words = value=>normalize(value).split(/\s+/).filter(Boolean);
const index = results.map(link=>({
  link, text:normalize(link.firstChild.textContent+' '+link.lastElementChild.textContent+' '+link.dataset.terms), title:normalize(link.firstChild.textContent)
}));
function search(){
  const parts = words(term.value);
  document.getElementById('clear-search').hidden=!term.value;
  let total = 0;
  const order = [];
  for (const item of index) {
    const {link,text,title} = item;
    link.hidden = (!parts.length && link.hasAttribute('data-tool')) || !parts.every(part=>text.includes(part));
    if (!link.hidden) {
      total++;
      order.push({link,rank:!parts.length?0:title===parts.join(' ')?0:parts.every(part=>title.includes(part))?1:2});
    }
  }
  const area = dialog.querySelector('.results');
  for (const item of order.sort((a,b)=>a.rank-b.rank)) area.append(item.link);
  area.scrollTop=0;
  document.getElementById('found').textContent = total?total+' hasil':'Tidak ada hasil. Coba nama fitur atau tool lain.';
}
function openSearch(){
  search();
  if(!dialog.open) dialog.showModal();
  term.focus();
  term.select();
}
searchButton.onclick=openSearch;
term.oninput=search;
document.getElementById('clear-search').onclick=()=>{term.value='';search();term.focus();};
dialog.addEventListener('click',event=>{
  if(event.target!==dialog) return;
  const r=dialog.getBoundingClientRect();
  if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) dialog.close();
});
term.onkeydown=e=>{
  if ((e.key==='Enter'||e.key==='ArrowDown')&&!e.isComposing) {
    e.preventDefault();
    const first=dialog.querySelector('a:not([hidden])');
    if (e.key==='Enter') first?.click();
    else first?.focus();
  }
};
dialog.addEventListener('keydown',event=>{
  if (!event.target.matches('a') || !['ArrowUp','ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  const visible=[...dialog.querySelectorAll('a:not([hidden])')];
  const i=visible.indexOf(event.target)+(event.key==='ArrowUp'?-1:1);
  (i<0?term:visible[i])?.focus();
});
dialog.addEventListener('click',e=>{
  const link=e.target.closest('a');
  if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  dialog.close();
  if (tools && link.hash.startsWith('#tool-')) {
    e.preventDefault();
    tools.value='';
    filterTools();
    location.hash=link.hash;
    const target=document.getElementById(link.hash.slice(1));
    target?.focus();
    target?.scrollIntoView({block:'center'});
  }
});
document.addEventListener('keydown',event=>{
  if ((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k') {
    event.preventDefault();
    openSearch();
  }
});
function filterTools(){
  document.getElementById('clear-tools').hidden=!tools.value;
  const parts=words(tools.value);
  let count=0;
  document.querySelectorAll('#tools dl > div').forEach(row=>{
    const text=normalize(row.firstElementChild.textContent+' '+row.lastElementChild.textContent);
    row.hidden=!parts.every(part=>text.includes(part));
    if(!row.hidden) count++;
  });
  document.getElementById('tool-count').textContent=count?count+' tool ditampilkan':'Tidak ada tool yang cocok.';
}
if(tools) {
  tools.oninput=filterTools;
  document.getElementById('clear-tools').onclick=()=>{tools.value='';filterTools();tools.focus();};
  filterTools();
}
// Includes samples created after the public OpenAPI document arrives.
document.addEventListener('click',async event=>{
    const button=event.target.closest?.('.sample button[data-copy]');
    if (!button) return;
    if (button.hasAttribute('aria-busy')) return;
    button.setAttribute('aria-busy','true');
    const box=button.closest('.sample');
    const source=box.querySelector('code');
    const status=box.querySelector('[role=status]');
    try {
      await navigator.clipboard.writeText(source.textContent);
      status.textContent='Tersalin.';
    } catch {
      const range=document.createRange();
      range.selectNodeContents(source);
      const selection=window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent='Teks dipilih. Gunakan perintah Salin di perangkatmu.';
    } finally { button.removeAttribute('aria-busy'); }
});
function reveal(){
  const active=contents.querySelector('[aria-current="page"]');
  if(!active || !contents.open) return;
  const list=compact.matches?contents.querySelector('nav'):contents.parentElement;
  const offset=active.getBoundingClientRect().top-list.getBoundingClientRect().top;
  if(offset<65 || offset>list.clientHeight-54) list.scrollTop+=offset-list.clientHeight/2;
}
contents.addEventListener('toggle',reveal);
reveal();
`;
