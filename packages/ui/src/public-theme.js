// Public documents only need the last display choice, never the account identifier.
export const publicBoot = `(() => {
  function sync() {
    try {
      const theme=localStorage.getItem('bk.public.theme');
      document.documentElement.dataset.publicTheme=['light','dark'].includes(theme)?theme:'system';
    } catch {}
  }
  sync();
  window.addEventListener('pageshow',sync);
  window.addEventListener('storage',e=>{if(!e.key||e.key==='bk.public.theme') sync();});
})();`;
export const publicTheme = `
:root{--bk-link:var(--bk-action);color-scheme:light}
:root[data-public-theme=dark]{color-scheme:dark;--bk-ink:#f3f6fc;--bk-muted:#c1cde0;--bk-line:#435572;--bk-control:#91a5c2;
  --bk-page:#10192a;--bk-paper:#19263b;--bk-link:#ffadcd;--bk-focus:#95caff;
  --bk-tint:#44243a;--bk-danger:#ffadbb;--bk-success:#8ee6c4}
@media(prefers-color-scheme:dark){:root:not([data-public-theme=light]){color-scheme:dark;--bk-ink:#f3f6fc;--bk-muted:#c1cde0;--bk-line:#435572;--bk-control:#91a5c2;
  --bk-page:#10192a;--bk-paper:#19263b;--bk-link:#ffadcd;--bk-focus:#95caff;
  --bk-tint:#44243a;--bk-danger:#ffadbb;--bk-success:#8ee6c4}}
html body :is(input,textarea)::placeholder{color:var(--bk-muted);opacity:1}
html body :focus-visible{outline:3px solid var(--bk-focus)!important;outline-offset:3px;box-shadow:0 0 0 3px var(--bk-paper)!important}
@media(forced-colors:active){html body :focus-visible{outline-color:Highlight!important}}
`;

// Shared by connectPage and the OAuth result panels.
export const connectionClient = `
document.addEventListener('DOMContentLoaded',()=>{
  const panel=document.querySelector('.page > main.panel');
  if (!panel?.querySelector('a.button')) return;
  const start=panel.querySelector('a[href^="/connect/"]');
  if(start){
    const consent=document.createElement('p');
    consent.id='connection-scope';
    consent.textContent='Lanjutkan hanya jika kamu mengenali workspace ini dan ingin pengelolanya mengakses akun yang dipilih.';
    start.parentElement.before(consent);
    start.setAttribute('aria-describedby',consent.id);
  }
  const note=document.createElement('p');
  note.setAttribute('role','status');
  note.className='connection-note';
  panel.querySelector('h1')?.after(note);
  let pending,timer;
  function reset(message) {
    clearTimeout(timer);
    pending?.removeAttribute('aria-busy');
    pending?.removeAttribute('aria-disabled');
    pending=null;
    note.textContent=navigator.onLine===false?'Perangkat offline. Sambungkan ke internet lalu coba lagi.':message;
  }
  panel.addEventListener('click',event=>{
    const link=event.target.closest('a.button');
    if(!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if(navigator.onLine===false || pending){
      event.preventDefault();
      if(navigator.onLine===false) reset('');
      note.scrollIntoView({block:'nearest'});
      return;
    }
    pending=link;
    link.setAttribute('aria-busy','true');
    link.setAttribute('aria-disabled','true');
    note.textContent='Membuka halaman lanjutan…';
    timer=setTimeout(()=>reset('Belum ada respons. Periksa koneksi dan status akun sebelum mencoba lagi.'),15000);
  });
  window.addEventListener('offline',()=>reset(''));
  window.addEventListener('online',()=>reset('Koneksi pulih. Silakan lanjutkan.'));
  window.addEventListener('pageshow',()=>reset(''));
  reset('');
});
`;
