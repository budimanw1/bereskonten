// Automatic recovery is restricted to enumerated choices and schedules.
// Caption copies require a deliberate action and are never part of a form dump.
export function backupAllowed(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 30000 &&
    !/(?:https?:|www\.|\w+@\S+\.|\d{4,}|[A-Za-z0-9_-]{28,}|password|kata sandi|otp|\bpin\b|bearer|api[ _-]?key|token|secret|kode verifikasi|\b(?:bk_|sk-|ghp_|eyJ))/i.test(value);
}
export const recoveryClient = `
(() => {
  const owner=document.querySelector('script[data-user]')?.dataset.user;
  const prefix='bk.choices.v1.', signal=prefix+'clear', lifetime=30*60*1000;
  const offers=new Map();
  let active=!!owner;
  function forget(key) {
    offers.get(key)?.remove();
    offers.delete(key);
    try {sessionStorage.removeItem(key);} catch {}
  }
  function read(key) {
    try {
      const data=JSON.parse(sessionStorage.getItem(key));
      if(active && data?.owner===owner && data.until>Date.now() && data.until<=Date.now()+lifetime && Array.isArray(data.choices)) return data;
    } catch {}
    forget(key);
  }
  function prune() {
    try {for(const key of Object.keys(sessionStorage)) if(key.startsWith(prefix)) read(key);} catch {}
  }
  function clearAll() {
    active=false;
    offers.forEach((_,key)=>forget(key));
    prune();
  }
  function logout() {
    clearAll();
    try {localStorage.setItem(signal,String(Date.now()));} catch {}
  }
  document.addEventListener('click',e=>{if(e.target.closest('a[href="/auth/logout"]')) logout();},true);
  document.addEventListener('bk-account-removed',logout);
  window.addEventListener('storage',e=>{if(e.key===signal||!e.key) clearAll();});
  window.addEventListener('pageshow',prune);
  prune();
  if (!owner) return;

  function bind(root,scope,selector,description) {
    const key=prefix+JSON.stringify([owner,scope]);
    const controls=()=>Array.from(root.querySelectorAll(selector));
    // Match only existing posting slots by their original time.
    const name=el=>el.type==='time' ? (el.defaultValue && 'slot:'+el.defaultValue) :
      el.dataset.id ? 'account:'+el.dataset.id : el.name || el.id;
    let expiry;
    function save(event) {
      if (!active || !event.target.matches(selector)) return;
      forget(key);
      const choices=controls().filter(el=>name(el) && !el.disabled && (el.type!=='radio'||el.checked))
        .map(el=>[name(el),el.type==='checkbox'?el.checked:el.value]);
      try {
        sessionStorage.setItem(key,JSON.stringify({owner,choices,until:Date.now()+lifetime}));
        clearTimeout(expiry);
        expiry=setTimeout(()=>read(key),lifetime+100);
      } catch {}
    }
    root.addEventListener('input',save);
    root.addEventListener('bk-saved',()=>forget(key));
    const saved=read(key);
    if (!saved) return;
    const box=document.createElement('div');
    box.className='bk-card bk-row';
    box.style.flexWrap='wrap';
    box.style.marginBlock='1rem';
    box.setAttribute('role','group');
    box.setAttribute('aria-label','Pulihkan pilihan');
    const message=document.createElement('span');
    message.textContent=description+' dari tab ini tersedia. Periksa kembali sebelum mengirim.';
    const restore=document.createElement('button'),discard=document.createElement('button');
    restore.type=discard.type='button';
    restore.className=discard.className='bk-button';
    restore.textContent='Pulihkan pilihan';
    discard.textContent='Abaikan';
    box.append(message,restore,discard);
    root.before(box);
    offers.set(key,box);
    const focus=()=>controls().find(el=>!el.disabled && el.getClientRects().length)?.focus();
    discard.onclick=()=>{forget(key);focus();};
    restore.onclick=()=>{
      const current=read(key);
      if (!current || root.getAttribute('aria-busy')==='true') return;
      const changed=[];
      for (const el of controls()) {
        if (el.disabled || !name(el)) continue;
        const pair=current.choices.find(row=>Array.isArray(row) && row[0]===name(el));
        if (!pair) continue;
        const value=pair[1];
        if (el.type==='checkbox' && typeof value==='boolean') el.checked=value;
        else if (el.type==='radio' && el.value===value) el.checked=true;
        else if (el.tagName==='SELECT' && Array.from(el.options).some(o=>!o.disabled && o.value===value)) el.value=value;
        else if (['datetime-local','time'].includes(el.type) && typeof value==='string') el.value=value;
        else continue;
        changed.push(el);
      }
      forget(key);
      for (const el of changed) {
        el.dispatchEvent(new Event('input',{bubbles:true}));
        el.dispatchEvent(new Event('change',{bubbles:true}));
      }
      focus();
    };
    setTimeout(()=>read(key),saved.until-Date.now()+100);
  }
  const billing=document.getElementById('bi-order');
  if (billing) bind(billing,'billing','input[type=radio][name=plan],select[name=months]','Pilihan paket dan periode');
  const compose=document.getElementById('cp-editor');
  const workspace=compose?.closest('[data-recovery-workspace]')?.dataset.recoveryWorkspace;
  if (workspace) bind(compose,['compose',workspace],'input[type=checkbox][data-id],#cp-date,input[name=cp-mode][value=date],input[name=cp-mode][value=queue]','Pilihan akun dan jadwal (tanpa caption atau media)');
  const panel = document.getElementById('cp-backup');
  if (workspace && panel) {
    const allowed = (${backupAllowed.toString()});
    const field = document.getElementById('cp-text');
    const version = document.getElementById('cp-version');
    const restore = document.getElementById('cp-restore');
    const discard = document.getElementById('cp-forget');
    const note = document.getElementById('cp-backup-note');
    const scope = prefix+JSON.stringify([owner,'compose-text',workspace])+':';
    const current = () => scope+JSON.stringify(version.value);
    let timer;
    function update(message) {
      clearTimeout(timer);
      panel.hidden = !active || compose.hidden;
      const saved = read(current());
      const available = !!saved && allowed(saved.choices[0]);
      restore.hidden = discard.hidden = !available;
      panel.querySelector('summary').textContent = available ? 'Cadangan tersedia untuk caption ini' : 'Cadangan caption di tab ini';
      note.textContent = message || (available ? 'Tersedia sampai '+new Date(saved.until).toLocaleTimeString('id-ID')+'.' : '');
      if (available) timer = setTimeout(()=>update(),saved.until-Date.now()+50);
    }
    document.getElementById('cp-keep').onclick = () => {
      if (!active || field.disabled) return;
      if (!allowed(field.value)) return update('Gunakan caption berisi teks biasa tanpa URL, kode, atau informasi sensitif. Untuk konten lain, gunakan Simpan draf.');
      const key = current();
      if (!confirm('Simpan caption ini di browser selama 30 menit dan ganti cadangan versi ini? Pastikan teks bebas data pribadi dan rahasia.')) return;
      try {
        sessionStorage.setItem(key,JSON.stringify({owner,until:Date.now()+lifetime,choices:[field.value]}));
        setTimeout(()=>read(key),lifetime+100);
        update();
      } catch { update('Browser tidak dapat menyimpan salinan. Gunakan Simpan draf.'); }
    };
    restore.onclick = () => {
      if (!active || field.disabled) return;
      const text = read(current())?.choices[0];
      if (!allowed(text)) return update('Cadangan tidak tersedia atau sudah kedaluwarsa.');
      if (field.value && field.value!==text && !confirm('Ganti caption yang sedang ditulis dengan cadangan?')) return;
      field.value = text;
      field.dispatchEvent(new Event('input',{bubbles:true}));
      update('Teks dipulihkan. Periksa kembali sebelum mengirim.');
      field.focus();
    };
    discard.onclick = () => {
      if (!confirm('Hapus cadangan caption ini dari tab?')) return;
      forget(current());
      update('Cadangan dihapus.');
      field.focus();
    };
    compose.addEventListener('bk-caption-version',()=>update());
    compose.addEventListener('bk-saved',()=>{
      try { for (const key of Object.keys(sessionStorage)) if (key.startsWith(scope)) forget(key); } catch {}
      clearTimeout(timer);
    });
    window.addEventListener('pageshow',()=>update());
    window.addEventListener('storage',e=>{if(e.key===signal||!e.key) update();});
    update();
  }
  function bindSettings(form) {
    const id=form.closest('section')?.id;
    const selector={
      profil:'select[name=timezone]',mode:'input[type=radio][name=mode]',
      preferensi:'select[name=lang],select[name=theme],select[name=accent],select[name=media_delete]',
      notifikasi:'input[type=checkbox][name^="notif_"]',
      'jam-posting':'select[name=workspace_timezone],input[type=time][name=posting_time]'
    }[id];
    const ws=form.elements.namedItem('workspace_id')?.value;
    if (selector && (id!=='jam-posting'||ws)) bind(form,['settings',id,ws],selector,
      id==='jam-posting'?'Zona waktu dan perubahan jam tayang yang sudah ada (tanpa label)':id==='profil'?'Pilihan zona waktu':'Pilihan pengaturan');
  }
  document.querySelectorAll('form[data-save]').forEach(bindSettings);
  document.addEventListener('bk-slots-loaded',event=>bindSettings(event.target));
})();
`;

// Preserve the mounted editor when the native HTML endpoint returns an error.
// Keep formdata listeners, original POST fields, same-origin restrictions and 303 destination.
export const editorRecovery = `
(() => {
  for (const form of document.querySelectorAll('#idea-form,#ib-form,#sl-form')) {
    const dialog=form.closest('dialog');
    const host=form.closest('.ideas-ui,.bk-inbox,.sl-ui');
    if (!dialog || !host) continue;
    let dirty=false, pending=false;
    const status=document.createElement('p');
    status.tabIndex=-1;
    status.setAttribute('role','status');
    status.hidden=true;
    form.append(status);
    function message(text,error=false) {
      status.hidden=false;
      status.className=error?'bk-field-error':'bk-help';
      status.textContent=text;
      if (error) status.focus();
    }
    form.addEventListener('input',()=>{dirty=!['move','delete'].includes(form.elements.namedItem('action')?.value);});
    function protect(event) {
      if (!pending && (!dirty || window.confirm('Buang perubahan yang belum disimpan?'))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    dialog.addEventListener('cancel',protect);
    dialog.addEventListener('click',event=>{
      if (event.target.closest('[data-dismiss],[data-close],[data-cancel]')) return protect(event);
      if (event.target!==dialog) return;
      const r=dialog.getBoundingClientRect();
      if (event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) protect(event);
    },true);
    dialog.addEventListener('close',()=>{dirty=false;status.hidden=true;});
    window.addEventListener('beforeunload',event=>{
      if (!dialog.open || (!dirty && !pending)) return;
      event.preventDefault();
      event.returnValue='';
    });
    host.addEventListener('submit',async event=>{
      if (event.target!==form || event.defaultPrevented) return;
      const action=form.elements.namedItem('action')?.value;
      if (!['add','edit','column','draft','create','update'].includes(action)) return;
      const target=new URL(form.getAttribute('action') || location.href,location.href);
      if (target.origin!==location.origin || target.pathname!==location.pathname) return;
      event.preventDefault();
      if (pending) return;
      if (navigator.onLine===false) return message('Koneksi terputus. Isian masih ada di sini. Coba lagi setelah tersambung.',true);
      const body=new URLSearchParams(new FormData(form));
      const controls=Array.from(form.elements).filter(el=>!el.disabled && el.matches('button,input,textarea,select'));
      const submit=event.submitter;
      const original=submit && Array.from(submit.childNodes);
      if (submit) submit.textContent='Menyimpan…';
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),30000);
      pending=true;
      controls.forEach(el=>el.disabled=true);
      form.setAttribute('aria-busy','true');
      message('Menyimpan perubahan…');
      let failure='Penyimpanan belum terkonfirmasi. Periksa daftar di tab lain sebelum mengirim ulang.';
      try {
        const response=await fetch(target,{method:'POST',body,mode:'same-origin',cache:'no-store',signal:controller.signal});
        const dest=new URL(response.url);
        if (response.redirected && dest.origin===target.origin && dest.pathname===target.pathname && dest.searchParams.get('ok')==='1') {
          dirty=pending=false;
          message('Perubahan tersimpan. Membuka daftar…');
          location.assign(dest.href);
          return;
        }
        if (dest.pathname==='/login' || response.status===401) failure='Sesi berakhir. Masuk lagi di tab lain dengan akun yang sama, lalu coba kembali.';
        else if (response.status===403) failure='Permintaan ditolak. Periksa sesi dan akses workspace sebelum mencoba lagi.';
        else if (!response.ok && response.status<500 && dest.pathname===target.pathname && response.headers.get('content-type')?.includes('text/html')) {
          const doc=new DOMParser().parseFromString(await response.text(),'text/html');
          failure=doc.querySelector('#view [role=alert]')?.textContent.trim() || failure;
        }
      } catch { /* A lost response does not prove that the write failed. */ }
      finally {
        clearTimeout(timer);
        pending=false;
        if (submit) submit.replaceChildren(...original);
        controls.forEach(el=>el.disabled=false);
        form.removeAttribute('aria-busy');
      }
      message(failure,true);
    });
  }
})();
`;
