// Shared by the dashboard shell and the admin view, outside the generated CSS.
export const interactionStyles = `
body:has(dialog[open]),body.open:has(#side){overflow:hidden}
#view .bk-ui :where(.bk-row,.bk-stack,.bk-card)>*{min-width:0}
#view .bk-ui .bk-input:focus-visible{outline-offset:2px}
#view .bk-ui details>summary{cursor:pointer;min-height:var(--control);padding-block:.5rem}
#view .bk-field-error{color:var(--color-bk-danger)}
#view .bk-ui :where(.bk-card,.bk-modal) :is([role=status],[role=alert]):empty{margin-block:0}
#view .bk-ui .bk-button:disabled{color:var(--color-bk-muted);background:var(--color-bk-page);opacity:1;border-color:var(--color-bk-line)}
#view .bk-ui :is(.bk-input,.bk-button){border-radius:var(--radius-bk-control)}
:is(#konten,#content) :where(fieldset,form,.bk-card,.bk-field,.bk-row,.bk-stack,.bk-shellbar nav,.bk-shellbar li){
  min-width:0;max-width:100%;overflow-wrap:anywhere
}
:is(#konten,#content) :where(button,.bk-button,summary,.primary){
  white-space:normal;overflow-wrap:anywhere;max-width:100%;touch-action:manipulation
}
:is(#konten,#content) :where(input,textarea,select){min-width:0;max-width:100%;scroll-margin-block:5rem}
:is(#konten,#content) :where(input,textarea)::placeholder{color:var(--color-bk-muted);opacity:1}
:is(#konten,#content) :where(button,.bk-button):disabled{
  color:var(--color-bk-muted);background:var(--color-bk-page);border-color:var(--color-bk-line);opacity:1;cursor:not-allowed
}
:is(#konten,#content) :where([aria-busy=true],button[aria-disabled=true]){cursor:progress}
:is(#konten,#content) :where(button,.bk-button):not(:disabled,[aria-disabled=true]):active{box-shadow:inset 0 0 0 2px currentColor}
:is(#konten,#content) dialog{overscroll-behavior:contain;scroll-padding-block:1rem;max-inline-size:100%;overflow-wrap:anywhere}
:is(#konten,#content) :where(dialog[open]){max-block-size:94dvh;overflow-y:auto}
:is(#konten,#content) :where([aria-invalid=true]){border-color:var(--color-bk-danger)!important}
:is(#konten,#content) :where(.bk-field-error,[role=alert]:not(:empty)){color:var(--color-bk-danger);overflow-wrap:anywhere}
.bk-field-error{display:block;font-size:var(--text-bk-note);line-height:1.5;margin-top:.25rem;font-weight:500}
.bk-connection{padding:.75rem 1rem;font-size:var(--text-bk-body);background:#fff2cf;color:#674000;border-radius:var(--radius-bk-control)}
.bk-connection:empty{display:none}
#view .bk-connection:not(:empty){margin-bottom:1rem}
#view .bk-button.bk-destructive:not(:disabled),#view :is(#bi-void,.pf-final):not(:disabled){
  color:white;background:#a52332;border-color:transparent
}
#view .bk-button.bk-destructive:hover:not(:disabled),#view :is(#bi-void,.pf-final):hover:not(:disabled){background:#801526}
#view :is([data-delete],[data-task=delete],.disconnect button,.account-list [data-confirm] button){color:var(--color-bk-danger)}
#konten .bk-shellbar ol{min-width:0;flex-wrap:wrap}
#side .side-menu{overscroll-behavior-y:contain;scroll-padding-block:.5rem}

#view :is(.bk-input,select){text-overflow:ellipsis}
#view .bk-ui .bk-button,#content .bk-button{min-width:min(2.75rem,100%);min-height:var(--target,2.75rem)}
@media(max-width:40rem),(any-pointer:coarse){
  :is(#konten,#content) :is(input:not([type=radio],[type=checkbox]),select,textarea){font-size:1rem}
  :is(#konten,#content) :is(.bk-button,button,summary,.bk-nav){min-height:2.75rem}
}
@media(prefers-reduced-motion:reduce){
  *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
}
@media(forced-colors:active){
  :is(#konten,#content) :is(button,.bk-button,[aria-current],[aria-pressed=true]){border:1px solid ButtonText!important}
  :is(#konten,#content) :focus-visible{outline:3px solid Highlight!important}
}
`;

// Keep native validation and submitter values. Never persist or replay form contents.
export const interactionClient = String.raw`
(() => {
  const root = document.getElementById('view') || document.getElementById('content');
  const connection = document.createElement('div');
  connection.className = 'bk-connection';
  connection.setAttribute('role','status');
  root.prepend(connection);
  const network = () => {
    if (navigator.onLine) root.querySelectorAll('[data-offline-note]').forEach(note=>note.remove());
    connection.textContent = navigator.onLine ? '' : 'Koneksi terputus. Data mungkin belum terkini. Periksa koneksi sebelum menyimpan.';
  };
  window.addEventListener('offline',network);
  window.addEventListener('online',network);
  network();

  const forms = root.id==='content' ? document.body : root;
  const errors = new Map();
  let serial = 0;
  function clear(field) {
    const hint = errors.get(field);
    if (!hint) return;
    const remaining = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(id=>id && id!==hint.id);
    if (remaining.length) field.setAttribute('aria-describedby',remaining.join(' '));
    else field.removeAttribute('aria-describedby');
    field.removeAttribute('aria-invalid');
    hint.remove();
    errors.delete(field);
  }
  forms.addEventListener('invalid',event=>{
    const field = event.target;
    if (!field.form || field.matches('[type=hidden],[type=radio],[type=checkbox]')) return;
    clear(field);
    const hint = document.createElement('span');
    hint.id = 'bk-invalid-'+(++serial);
    hint.className = 'bk-field-error';
    hint.textContent = field.validity.valueMissing ? 'Lengkapi kolom ini.' : field.validationMessage;
    field.after(hint);
    field.setAttribute('aria-invalid','true');
    field.setAttribute('aria-describedby',((field.getAttribute('aria-describedby')||'')+' '+hint.id).trim());
    errors.set(field,hint);
  },true);
  for (const name of ['input','change']) forms.addEventListener(name,event=>clear(event.target));
  function clearWithin(container) {
    for (const field of errors.keys()) if(container.contains(field)) clear(field);
  }
  forms.addEventListener('reset',event=>clearWithin(event.target));
  forms.addEventListener('close',event=>clearWithin(event.target),true);


  if (root.id!=='view') return;
  const pending = new Map();
  function release(form) {
    const state = pending.get(form);
    if (!state) return;
    clearTimeout(state.timer);
    state.button.replaceChildren(...state.nodes);
    state.button.removeAttribute('aria-disabled');
    form.removeAttribute('aria-busy');
    state.message.remove();
    pending.delete(form);
  }
  root.addEventListener('submit',event=>{
    const form = event.target;
    if (event.defaultPrevented || form.method==='dialog') return;
    clearWithin(form);
    const scope = form.closest('#connect-link-dialog');
    if (scope?.querySelector('form[aria-busy=true]')) { event.preventDefault(); return; }
    if (pending.has(form)) { event.preventDefault(); return; }
    const button = event.submitter;
    if (!button || button.tagName!=='BUTTON' || form.hasAttribute('aria-busy')) return;
    if (navigator.onLine===false && form.method==='post') {
      event.preventDefault();
      const note = form.querySelector('[data-offline-note]') || document.createElement('p');
      note.dataset.offlineNote = '';
      note.setAttribute('role','alert');
      note.textContent = 'Koneksi terputus. Formulir belum dikirim. Coba lagi setelah tersambung.';
      form.append(note);
      note.scrollIntoView({block:'nearest'});
      return;
    }
    form.querySelector('[data-offline-note]')?.remove();
    if (form.nextElementSibling?.matches('[data-wait-note]')) form.nextElementSibling.remove();
    const message = document.createElement('span');
    message.dataset.waitNote = '';
    message.setAttribute('role','status');
    message.className = 'sr-only';
    form.after(message);
    const nodes = Array.from(button.childNodes);
    form.setAttribute('aria-busy','true');
    button.setAttribute('aria-disabled','true');
    button.textContent = form.method==='get' ? 'Memuat…' : 'Memproses…';
    message.textContent = button.textContent;
    if (scope) {
      message.className='bk-help';
      message.textContent=(form.getAttribute('action')||'').endsWith('/revoke')?'Mencabut tautan…':'Membuat tautan sambung…';
    }
    const timer = setTimeout(()=>{
      release(form);
      message.className = 'bk-help';
      message.textContent = 'Respons belum diterima. Periksa hasil sebelum mengulangi tindakan.';
      form.after(message);
    },20000);
    pending.set(form,{button,nodes,message,timer});
  });
  window.addEventListener('pageshow',()=>{network();pending.forEach((_,form)=>release(form));});
})();`;
