export const profileClient = `
(() => {
  const root = document.getElementById('pf');
  const one = selector => root.querySelector(selector);
  const syncTheme = detail => document.dispatchEvent(new CustomEvent('bk-settings-theme', {detail}));
  const syncAccent = detail => document.dispatchEvent(new CustomEvent('bk-settings-accent', {detail}));
  syncAccent(one('select[name="accent"]')?.value);
  syncTheme(one('select[name="theme"]')?.value);
  const nav = Array.from(root.querySelectorAll('nav a'));
  const sections = nav.map(link=>document.getElementById(link.hash.slice(1)));
  let frame = 0;
  function follow() {
    frame = 0;
    const bottom = window.scrollY>0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    let active = sections[0];
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= 108 || bottom) active = section;
    }
    nav.forEach(link=>{
      if (link.hash==='#'+active.id) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
  }
  function scroll() { if (!frame) frame = requestAnimationFrame(follow); }
  window.addEventListener('scroll',scroll,{passive:true});
  window.addEventListener('resize',scroll);
  follow();

  const dirty = new Set();
  const pending = new Set();
  function changed(form) {
    dirty.add(form);
    const msg = form.querySelector('[role=status]');
    msg.textContent = 'Belum disimpan';
    msg.removeAttribute('data-state');
  }
  window.addEventListener('beforeunload',event=>{
    if (dirty.size || pending.size) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  function syncSlots() {
    const rows = Array.from(root.querySelectorAll('.pf-slot'));
    one('[data-count]').textContent = !rows.length ? 'Belum ada jam tayang. Tambahkan jam untuk antrean.' :
      rows.length===12 ? 'Batas 12 jadwal tercapai. Hapus satu jadwal untuk menambah yang baru.' : rows.length+' dari 12 jadwal';
    one('[data-add]').disabled = rows.length>=12;
    rows.forEach((row,index)=>{
      const input = row.querySelector('[name=posting_time]');
      input.setCustomValidity('');
      input.setAttribute('aria-label','Jam tayang '+(index+1));
      row.querySelector('[name=posting_label]').setAttribute('aria-label','Label jam tayang '+(index+1)+' (opsional)');
      row.querySelector('[data-remove]').setAttribute('aria-label','Hapus jam tayang '+(input.value || 'nomor '+(index+1)));
    });
  }
  syncSlots();
  root.addEventListener('input',event=>{
    const form = event.target.closest('form[data-save]');
    if (!form) return;
    changed(form);
    event.target.setCustomValidity('');
    if (form.elements.confirm_password) {
      form.elements.confirm_password.setCustomValidity('');
      if (event.target===form.elements.new_password) form.elements.confirm_password.dispatchEvent(new Event('change',{bubbles:true}));
    }
    if (event.target.name==='posting_time') syncSlots();
  });
  root.addEventListener('click',event=>{
    const button = event.target.closest('[data-add],[data-remove]');
    if (!button) return;
    const list = one('.pf-list');
    let focus;
    if (button.hasAttribute('data-add')) {
      if (list.children.length>=12) return;
      list.append(one('#jam-posting template').content.cloneNode(true));
      focus = list.lastElementChild.querySelector('input');
    } else {
      const row = button.closest('.pf-slot');
      focus = (row.nextElementSibling || row.previousElementSibling)?.querySelector('input') || one('[data-add]');
      row.remove();
    }
    syncSlots();
    changed(button.form || one('#jam-posting form'));
    focus.focus();
  });
  function invalid(field,message) {
    field.setCustomValidity(message);
    field.reportValidity();
  }
  async function updateSchedule(response,workspace) {
    // The existing POST redirects to the default workspace. Never swap in its times for a different workspace.
    const parse = async res => new DOMParser().parseFromString(await res.text(),'text/html').querySelector('#jam-posting form');
    let fresh = await parse(response);
    if (fresh?.elements.workspace_id.value!==workspace) {
      fresh = await parse(await fetch('/dashboard/settings?workspace_id='+encodeURIComponent(workspace),{cache:'no-store'}));
    }
    if (fresh?.elements.workspace_id.value!==workspace) return false;
    one('#jam-posting form').replaceWith(fresh);
    fresh.dispatchEvent(new Event('bk-slots-loaded',{bubbles:true}));
    syncSlots();
    return true;
  }
  root.addEventListener('submit',async event=>{
    const form = event.target;
    if (!form.matches('[data-save]')) return;
    event.preventDefault();
    if (pending.has(form)) return;
    const fields = form.elements;
    if (fields.namedItem('name') && !fields.namedItem('name').value.trim()) {
      return invalid(fields.namedItem('name'),'Isi nama tampilan.');
    }
    if (fields.confirm_password && fields.new_password.value!==fields.confirm_password.value) {
      return invalid(fields.confirm_password,'Konfirmasi harus sama dengan kata sandi baru.');
    }
    const data = new FormData(form);
    if (fields.workspace_id) {
      const times = new Set();
      for (const time of form.querySelectorAll('[name=posting_time]')) {
        if (times.has(time.value)) return invalid(time,'Waktu tayang ini sudah digunakan. Pilih waktu lain.');
        times.add(time.value);
      }
      // The handler treats a missing key as "keep existing times" and filters empty values.
      if (!times.size) data.append('posting_time','');
    }
    const section = form.closest('section');
    let msg = form.querySelector('[role=status]');
    const controls = Array.from(fields).filter(el=>!el.disabled);
    pending.add(form);
    controls.forEach(el=>el.disabled=true);
    form.setAttribute('aria-busy','true');
    msg.textContent = 'Menyimpan…';
    msg.removeAttribute('data-state');
    try {
      const response = await fetch(form.action,{method:'POST',body:data,mode:'same-origin',cache:'no-store'});
      const url = new URL(response.url);
      const errorCode = url.searchParams.get('error');
      const errorMessages = {workspace_not_found:'Workspace tidak ditemukan atau tidak dapat diakses.',invalid_expires_hours:'Masa berlaku tautan harus antara 1 dan 720 jam.',invalid_platform:'Pilih platform yang didukung.',connect_link_not_found:'Tautan tidak ditemukan. Muat ulang daftar.',invalid_email:'Periksa alamat email penerima.',already_member:'Pengguna sudah menjadi anggota workspace.',invalid_role:'Pilih peran yang tersedia.',session_expired:'Sesi berakhir. Masuk kembali sebelum menghubungkan Google.',google_conflict:'Akun Google sudah ditautkan ke akun lain.',weak_password:'Kata sandi baru minimal 8 karakter.',wrong_current_password:'Kata sandi saat ini salah.',password_conflict:'Kata sandi berubah. Masuk kembali.',invalid_name:'Nama wajib diisi.',invalid_timezone:'Periksa zona waktu.',invalid_posting_time:'Periksa format jam tayang.',too_many_posting_times:'Maksimal 12 jam tayang.',workspace_read_only:'Perlu akses pengelola workspace.',save_failed:'Perubahan belum terkonfirmasi. Periksa isian dan coba lagi.'};
      const error = errorCode ? (errorMessages[errorCode] || errorMessages.save_failed) : null;
      if (error || !response.ok || url.pathname!=='/dashboard/settings' || !url.searchParams.has('ok')) {
        msg.dataset.state = 'error';
        msg.textContent = error || (url.pathname==='/login'?'Sesi berakhir. Masuk kembali.':'Penyimpanan belum terkonfirmasi. Periksa koneksi dan muat ulang.');
      } else {
        dirty.delete(form);
        form.dispatchEvent(new Event('bk-saved'));
        if (data.has('theme')) syncTheme(data.get('theme'));
        if (data.has('accent')) syncAccent(data.get('accent'));
        let message = 'Perubahan tersimpan.';
        if (fields.workspace_id) {
          if (await updateSchedule(response,fields.workspace_id.value).catch(()=>false)) {
            msg = section.querySelector('[role=status]');
            message = 'Jam tayang dan zona waktu tersimpan.';
          } else message = 'Tersimpan. Muat ulang untuk melihat jadwal terbaru.';
        } else if (fields.new_password) {
          form.reset();
          message = 'Kata sandi berhasil diganti.';
        } else if (fields.namedItem('name')) {
          const input = fields.namedItem('name');
          input.value = input.value.trim();
          one('.pf-person > span').textContent = Array.from(input.value)[0].toUpperCase();
          const profile = document.getElementById('profile-trigger');
          if (profile) {
            profile.title = input.value;
            profile.setAttribute('aria-label','Menu profil '+input.value);
            profile.querySelector('.profile-copy strong').textContent = input.value;
            profile.querySelector('.profile-initials').textContent = input.value.split(/\\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('').toUpperCase();
          }
        }
        msg.dataset.state = 'ok';
        msg.textContent = message;
      }
    } catch {
      msg.dataset.state = 'error';
      msg.textContent = 'Koneksi terputus. Periksa perubahan sebelum menyimpan ulang.';
    } finally {
      controls.forEach(el=>el.disabled=false);
      form.removeAttribute('aria-busy');
      pending.delete(form);
      if (document.activeElement===document.body || section.contains(document.activeElement)) msg.focus({preventScroll:true});
      scroll();
    }
  });

  const dialog = one('#pf-dialog');
  const remove = dialog.querySelector('form');
  const error = remove.querySelector('[role=alert]');
  const opener = one('#pf-open');
  opener.addEventListener('click',()=>dialog.showModal());
  one('[data-cancel]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel',event=>{ if (remove.hasAttribute('aria-busy')) event.preventDefault(); });
  dialog.addEventListener('close',()=>{
    remove.reset();
    error.textContent = '';
    opener.focus();
  });
  remove.addEventListener('submit',async event=>{
    event.preventDefault();
    if (remove.hasAttribute('aria-busy')) return;
    if (pending.size) {
      error.textContent = 'Tunggu sampai penyimpanan selesai.';
      return;
    }
    const body = new FormData(remove);
    const controls = Array.from(remove.elements);
    controls.forEach(el=>el.disabled=true);
    remove.setAttribute('aria-busy','true');
    error.textContent = 'Menghapus akun…';
    try {
      const response = await fetch(remove.action,{method:'POST',mode:'same-origin',headers:{Accept:'application/json'},body});
      const result = await response.json();
      if (response.ok && result.ok===true) {
        dirty.clear();
        document.dispatchEvent(new Event('bk-account-removed'));
        location.replace('/login');
        return;
      }
      error.textContent = result.message || 'Penghapusan belum terkonfirmasi. Periksa status akun.';
    } catch {
      error.textContent = 'Tidak ada konfirmasi dari server. Periksa status akun sebelum mengulang.';
    }
    remove.reset();
    controls.forEach(el=>el.disabled=false);
    remove.removeAttribute('aria-busy');
    error.focus();
  });
})();
`;
