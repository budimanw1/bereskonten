export const accessClient = `
// Only normal auth entry pages. Do not reinterpret OAuth errors, invitation or recovery URLs.
(() => {
  const path=location.pathname.endsWith('/')?location.pathname.slice(0,-1):location.pathname;
  if (!['/login','/register'].includes(path) || /(?:token|invite|code|state)=/i.test(location.hash)) return;
  const query=new URLSearchParams(location.search);
  if (['error','error_description','token','invite','code','state'].some(key=>query.has(key))) return;
  const split=document.querySelector('.auth-split');
  if (!split) return;
  const progress=document.createElement('p');
  progress.className='session-progress';
  progress.setAttribute('role','status');
  progress.textContent='Memeriksa sesi…';
  split.before(progress);
  const guard='bk.auth.redirectAt';
  let controller;
  function release() {
    split.hidden=false;
    progress.hidden=true;
    const banner=split.querySelector('.banner[role=alert]:not([hidden])');
    if (banner && banner.hasAttribute('tabindex')) banner.focus();
  }
  async function check() {
    if (navigator.onLine===false) return release();
    try {
      const age=Date.now()-Number(sessionStorage.getItem(guard));
      if (age>=0 && age<5000) return release();
    } catch {}
    const current=controller=new AbortController();
    split.hidden=true;
    progress.hidden=false;
    const timeout=setTimeout(()=>current.abort(),2500);
    try {
      // This read-only shell is gated by currentUser for HEAD as well as GET.
      // Manual redirects keep the signed-out 302 distinct from a successful HTML document.
      const response=await fetch('/dashboard/affiliate',{
        method:'HEAD',mode:'same-origin',credentials:'same-origin',redirect:'manual',
        cache:'no-store',referrerPolicy:'no-referrer',signal:current.signal
      });
      if (current!==controller) return;
      if (current.signal.aborted) return release();
      if (response.status===200 && response.headers.get('content-type')?.startsWith('text/html')) {
        try {sessionStorage.setItem(guard,String(Date.now()));} catch {}
        location.replace('/dashboard');
        return;
      }
    } catch { /* A timeout, offline browser or expired session must not block sign-in. */ }
    finally { clearTimeout(timeout); }
    if (current===controller) release();
  }
  split.hidden=true;
  document.addEventListener('DOMContentLoaded',check,{once:true});
  window.addEventListener('pagehide',()=>{controller?.abort();controller=null;release();});
  window.addEventListener('pageshow',event=>{if(event.persisted) check();});
})();
document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('.auth-form');
  if (!form) return;
  const main = form.closest('main');
  main.id = 'utama';
  main.tabIndex = -1;
  const google = main.querySelector('.google,.google-btn');
  if (google) google.dataset.leave = '';
  const back = main.querySelector('.back') || document.createElement('a');
  back.href = '/';
  back.className = 'back';
  back.textContent = '← Kembali ke beranda';
  main.prepend(back);
  const password = document.getElementById('f-password');
  if (form.getAttribute('action')==='/login' && password) {
    const link = document.createElement('a');
    link.href = '/forgot-password';
    link.textContent = 'Lupa kata sandi?';
    link.className = 'recover';
    const header = document.createElement('div');
    header.className = 'password-heading';
    const label = form.querySelector('label[for="f-password"]');
    label.before(header);
    header.append(label,link);
  }
  const email = form.elements.namedItem('email');
  if (email) {
    email.inputMode = 'email';
    email.autocomplete = form.getAttribute('action')==='/login'?'username':'email';
    email.autocapitalize='none';
    email.spellcheck=false;
  }
  const status = document.createElement('p');
  status.className = 'sr-only';
  status.setAttribute('role','status');
  form.after(status);
  const reveal = document.createElement('button');
  if (password) {
    const wrapper = document.createElement('div');
    wrapper.className = 'secret';
    password.before(wrapper);
    reveal.type = 'button';
    reveal.id = 'reveal';
    reveal.textContent = 'Lihat';
    reveal.setAttribute('aria-controls', password.id);
    reveal.setAttribute('aria-label', 'Lihat kata sandi');
    wrapper.append(password, reveal);
    const hint = wrapper.closest('.field').querySelector('small');
    if (hint) {
      hint.id = 'password-hint';
      password.setAttribute('aria-describedby', hint.id);
      wrapper.after(hint);
    }
    password.autocomplete = form.getAttribute('action')==='/login'?'current-password':'new-password';
    const caps = document.createElement('small');
    caps.className = 'caps';
    caps.setAttribute('role','status');
    wrapper.after(caps);
    function updateCaps(event) {
      caps.textContent = event.getModifierState?.('CapsLock') ? 'Caps Lock aktif. Periksa huruf besar dan kecil.' : '';
      caps.hidden = !caps.textContent;
    }
    ['keydown','keyup','blur'].forEach(type=>password.addEventListener(type,updateCaps));
    caps.hidden = true;
    reveal.hidden = false;
    reveal.setAttribute('aria-pressed','false');
    reveal.onclick = () => {
      const visible = password.type === 'password';
      reveal.setAttribute('aria-pressed',String(visible));
      password.type = visible ? 'text' : 'password';
      reveal.textContent = visible ? 'Sembunyikan' : 'Lihat';
      reveal.setAttribute('aria-label', visible ? 'Sembunyikan kata sandi' : 'Lihat kata sandi');
    };
  }
  const banner = main.querySelector('.banner');
  if (banner) {
    banner.tabIndex = -1;
    banner.focus();
  }
  const connection = document.createElement('p');
  connection.className = 'banner';
  connection.setAttribute('role', 'alert');
  connection.hidden = true;
  form.before(connection);
  function networkNote() {
    connection.hidden = navigator.onLine;
    connection.textContent = navigator.onLine ? '' : 'Perangkat sedang offline. Periksa koneksi sebelum melanjutkan.';
  }
  window.addEventListener('offline', networkNote);
  window.addEventListener('online', networkNote);
  networkNote();
  for (const input of form.querySelectorAll('.field input')) {
    const error = document.createElement('small');
    error.id = input.id + '-error';
    error.className = 'field-error';
    error.setAttribute('role','alert');
    error.hidden = true;
    input.closest('.field').append(error);
    const hint = input.getAttribute('aria-describedby') || '';
    input.addEventListener('invalid', () => {
      error.textContent = input.validity.valueMissing ? ({email:'Isi alamat email.',password:'Isi kata sandi.',name:'Isi nama.'}[input.name] || 'Lengkapi kolom ini.') :
        input.validity.tooShort ? 'Gunakan minimal '+input.minLength+' karakter.' :
        input.validity.typeMismatch ? 'Masukkan alamat email yang valid.' : input.validationMessage;
      error.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', (hint + ' ' + error.id).trim());
    });
    input.addEventListener('input', () => {
      error.hidden = true;
      input.removeAttribute('aria-invalid');
      input.setAttribute('aria-describedby', hint);
    });
  }
  let busy, original, timer;
  function restore() {
    clearTimeout(timer);
    if (!busy) return;
    busy.replaceChildren(...original);
    busy.removeAttribute('aria-busy');
    busy.removeAttribute('aria-disabled');
    form.removeAttribute('aria-busy');
    status.textContent = '';
    busy = null;
  }
  function wait(event, control, message) {
    if (busy) return event.preventDefault();
    if (!navigator.onLine) {
      event.preventDefault();
      networkNote();
      connection.tabIndex=-1;
      connection.focus();
      connection.scrollIntoView({block:'nearest'});
      return;
    }
    connection.hidden = true;
    busy = control;
    if (event.type==='submit') form.setAttribute('aria-busy','true');
    original = Array.from(control.childNodes);
    control.setAttribute('aria-busy', 'true');
    control.setAttribute('aria-disabled', 'true');
    control.textContent = status.textContent = message;
    timer = setTimeout(() => {
      restore();
      connection.textContent = 'Belum ada respons. Periksa koneksi sebelum mencoba lagi.';
      connection.hidden = false;
    }, 15000);
  }
  form.addEventListener('submit',event=>{
    if (event.defaultPrevented) return;
    wait(event, form.querySelector('[type=submit]'), form.getAttribute('action')==='/login'?'Sedang masuk…':'Membuat akun…');
  });
  document.querySelectorAll('[data-leave]').forEach(link => link.addEventListener('click', event => {
    if (!event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) wait(event, link, 'Menghubungkan…');
  }));
  window.addEventListener('pageshow', () => { restore(); networkNote(); });
  window.addEventListener('pagehide', () => {
    restore();
    if (password?.type === 'text') reveal.click();
  });
});`;
