export const composeClient = String.raw`
(() => {
  const get = id => document.getElementById('cp-'+id);
  const root = document.getElementById('cp');
  const editor = get('editor');
  const targets = Array.from(editor.querySelectorAll('[data-id]'));
  const selected = () => targets.filter(box => box.checked && !box.disabled);
  const mode = () => editor.querySelector('[name="cp-mode"]:checked').value;
  const version = get('version'), look = get('look'), caption = get('text');
  const media = get('url'), date = get('date'), key = get('key');
  const send = get('send'), draft = get('draft'), dialog = get('dialog');
  const variants = new Map();
  const base = () => (variants.get('') || '').trim();
  const custom = id => (variants.get(id) || '').trim();
  const effective = box => custom(box.dataset.id) || base();
  const photoRequired = ['instagram','pinterest','tiktok'];
  const hints = {
    youtube:'Video publik maksimal 512 MB. Baris pertama menjadi judul, maksimal 100 karakter.',
    pinterest:'Pilih board Pinterest. Baris pertama menjadi judul pin, maksimal 100 karakter.',
    tiktok:'Mode foto. Visibilitas TikTok dapat dibatasi ke “Hanya saya”.',
    instagram:'Gunakan foto publik yang bisa diakses Meta.',
    linkedin:'Teks atau teks dengan satu gambar.',
    facebook:'Teks atau foto untuk Halaman Facebook.',
    threads:'Teks atau satu gambar.',
    telegram:'Teks atau satu foto dengan caption.'
  };
  const limit = net => ({threads:500, instagram:2200, tiktok:2200, pinterest:800, linkedin:3000,
    youtube:5000, telegram:media.value.trim()?900:3500, facebook:63206})[net];
  const formatted = n => n.toLocaleString('id-ID');
  let busy = false, requestingDraft = false, lastRequest;
  const needsApi = () => selected().length > 1 || mode() === 'queue' ||
    selected().some(box => effective(box).length > 2200);
  function options(select, accounts, shared) {
    const old = select.value;
    select.replaceChildren();
    if (shared) select.add(new Option('Semua akun',''));
    for (const box of accounts) select.add(new Option(box.dataset.label,box.dataset.id));
    if (accounts.some(box=>box.dataset.id===old)) select.value = old;
  }
  function edit(id) {
    version.value = id;
    caption.value = variants.get(id) || '';
    editor.dispatchEvent(new Event('bk-caption-version'));
    get('label').textContent = id ? 'Caption khusus' : 'Caption utama';
    caption.placeholder = id ? 'Kosongkan untuk mengikuti caption utama' : 'Tulis caption untuk semua akun…';
    get('tip').textContent = id ? 'Hanya untuk akun ini. Jika kosong, caption utama yang dikirim.' :
      'Berlaku untuk semua tujuan tanpa versi khusus. Pilih akun di atas untuk menyesuaikan.';
    if (id) look.value = id;
    render();
  }
  function sync() {
    const accounts = selected();
    get('total').textContent = accounts.length+' dipilih';
    options(version,accounts,true);
    options(look,accounts,false);
    edit(version.value);
  }
  function preview() {
    const box = selected().find(b=>b.dataset.id===look.value);
    get('sample').hidden = !box;
    get('prompt').hidden = !!box;
    if (!box) return;
    const {net,label,id} = box.dataset;
    const svg = box.parentElement.querySelector('svg');
    get('author').replaceChildren(...(svg ? [svg.cloneNode(true)] : []),label);
    get('copy').textContent = effective(box) || 'Caption belum diisi.';
    get('file').textContent = media.value.trim() ? 'Media · '+media.value.trim().split(/[?#]/)[0] : 'Tanpa media';
    get('info').textContent = (custom(id)?'Versi khusus':'Caption utama')+' · '+
      formatted(effective(box).length)+' / '+formatted(limit(net))+' karakter. '+hints[net];
  }
  function render() {
    const accounts = selected(), nets = accounts.map(b=>b.dataset.net);
    const applicable = accounts.filter(b=>version.value ? b.dataset.id===version.value : !custom(b.dataset.id));
    const maximum = Math.min(...applicable.map(b=>limit(b.dataset.net)));
    const length = (custom(version.value) || base()).length;
    get('count').textContent = formatted(length)+(applicable.length?' / '+formatted(maximum):'')+' karakter';
    get('count').classList.toggle('cp-warning',length>maximum);
    for (const opt of version.options) {
      if (!opt.value) continue;
      const box = accounts.find(b=>b.dataset.id===opt.value);
      opt.textContent = box.dataset.label+(custom(opt.value)?' · Khusus':'');
    }
    get('reset').hidden = !version.value || !caption.value;
    const video = nets.includes('youtube');
    const mixed = video && nets.some(net=>net!=='youtube');
    get('media').textContent = mixed ? 'Buat post terpisah untuk YouTube. Akun lainnya memakai gambar.' :
      video ? 'Wajib berupa URL HTTPS video publik untuk YouTube.' :
      nets.some(net=>photoRequired.includes(net)) ? 'Wajib berupa URL HTTPS foto publik yang sama untuk semua tujuan.' :
      'Opsional. Gunakan URL HTTPS gambar publik untuk semua tujuan.';
    get('media').classList.toggle('cp-warning',mixed);
    get('manual').hidden = mode()!=='date';
    get('queue').hidden = mode()!=='queue';
    get('now').hidden = mode()!=='now';
    get('auth').hidden = !needsApi() && !requestingDraft;
    draft.textContent = get('auth').hidden ? 'Simpan draf…' : 'Simpan draf';
    if (get('auth').hidden) key.value = '';
    get('access-note').textContent = requestingDraft && !needsApi()
      ? 'Masukkan kunci lalu pilih Simpan draf lagi. Jadwal tidak ikut disimpan.'
      : 'Diperlukan untuk multiakun, antrean otomatis, draf, atau caption di atas 2.200 karakter.';
    send.textContent = {date:'Jadwalkan',queue:'Masukkan ke antrean',now:'Tinjau & terbitkan'}[mode()];
    preview();
  }
  function clearError() {
    get('error').hidden = true;
    editor.querySelectorAll('[aria-invalid]').forEach(el=>{
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-errormessage');
    });
  }
  function issue(message, field) {
    const error = get('error');
    error.replaceChildren(message+' ');
    if (!field) {
      const link = document.createElement('a');
      link.href = '/dashboard/queue';
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'Periksa antrean di tab baru';
      error.append(link);
    }
    error.hidden = false;
    if (field) {
      field.setAttribute('aria-invalid','true');
      field.setAttribute('aria-errormessage','cp-error');
      const group = field.closest('.cp-targets,.cp-options,.bk-field');
      if (group) group.after(error);
    } else {
      editor.querySelector('.cp-actions').before(error);
    }
    (field && !field.disabled ? field : error).focus();
  }
  function validate(action) {
    const accounts = selected();
    if (!accounts.length) {
      if (get('find')) { get('find').value = ''; filter(); }
      return issue('Pilih minimal satu akun tujuan yang didukung.',targets.find(b=>!b.disabled));
    }
    if (action==='date' && date.value && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(date.value)) {
      return issue('Pilih waktu dalam jam dan menit tanpa detik.',date);
    }
    if (!base()) {
      edit('');
      return issue('Isi caption utama sebagai teks dasar post.',caption);
    }
    const url = media.value.trim();
    let path = '';
    if (url) {
      try {
        const parsed = new URL(url);
        if (parsed.protocol!=='https:' || parsed.username || parsed.password) throw new Error();
        path = parsed.pathname;
      } catch { return issue('Gunakan URL HTTPS lengkap tanpa kredensial.',media); }
    }
    const video = accounts.some(b=>b.dataset.net==='youtube');
    if (video && accounts.some(b=>b.dataset.net!=='youtube')) {
      return issue('Pisahkan akun YouTube dari tujuan foto karena satu post hanya memuat satu URL media.',media);
    }
    for (const box of accounts) {
      const {id,label,net} = box.dataset;
      const text = effective(box);
      if (text.length>limit(net)) {
        edit(custom(id)?id:'');
        return issue(label+' menerima maksimal '+formatted(limit(net))+' karakter. Pendekkan caption atau buat versi khusus.',caption);
      }
      if (net==='youtube' && /[<>]/.test(text)) {
        edit(custom(id)?id:'');
        return issue('Hapus tanda < dan > pada caption YouTube agar teks tidak berubah.',caption);
      }
      if (!url && (photoRequired.includes(net) || video)) {
        return issue(label+' memerlukan URL '+(video?'video':'foto')+' publik.',media);
      }
    }
    if (video && /\.(png|jpe?g|gif|webp|avif)$/i.test(path)) return issue('YouTube membutuhkan video, bukan gambar.',media);
    if (!video && /\.(mp4|webm|mov|avi|mkv|m4v)$/i.test(path)) return issue('Gunakan media foto untuk akun yang dipilih.',media);
    if (action==='date' && (!date.value || !date.validity.valid || !(Date.parse(date.value+':00+07:00')>Date.now()))) {
      return issue('Pilih tanggal dan waktu yang akan datang dalam WIB.',date);
    }
    if (action==='queue' && !root.dataset.workspace) {
      return issue('Jadwal antrean belum tersedia. Periksa jam tayang atau gunakan jadwal manual.',editor.querySelector('[value="queue"]'));
    }
    if (action==='draft' && get('auth').hidden) {
      requestingDraft = true;
      render();
      key.focus();
      return;
    }
    if ((action==='draft' || needsApi()) && !key.value.trim()) {
      requestingDraft = action==='draft';
      render();
      return issue('Masukkan kunci API dengan izin tulis untuk '+(requestingDraft?'menyimpan draf.':'melanjutkan.'),key);
    }
    return true;
  }
  function complete(title,detail,history=false) {
    editor.dispatchEvent(new Event('bk-saved'));
    editor.hidden = true;
    get('result').textContent = title;
    get('detail').textContent = detail;
    if (history) {
      get('status').href = '/dashboard/queue?view=history';
      get('status').textContent = 'Lihat riwayat';
    }
    get('done').hidden = false;
    get('done').focus();
  }
  async function submit(action) {
    if (busy) return;
    clearError();
    if (navigator.onLine===false) return issue('Perangkat offline. Isian masih ada. Sambungkan ke internet sebelum mencoba lagi.');
    if (!validate(action)) return;
    const accounts = selected();
    const url = media.value.trim();
    const viaApi = action==='draft' || needsApi();
    const token = viaApi ? key.value.trim() : '';
    key.value = '';
    busy = true;
    send.setAttribute('aria-busy',String(action!=='draft'));
    draft.setAttribute('aria-busy',String(action==='draft'));
    send.disabled = draft.disabled = true;
    get('progress').textContent = action==='draft'?'Menyimpan draf…':'Mengirim permintaan…';
    const controls = Array.from(editor.querySelectorAll('input, textarea, select, button:not(#cp-send):not(#cp-draft)')).filter(el=>!el.disabled);
    controls.forEach(el=>el.disabled=true);
    try {
      // The session form schedules one effective caption. No API key goes to this endpoint.
      if (!viaApi) {
        const form = new URLSearchParams({
          destination_id:accounts[0].dataset.id, caption:effective(accounts[0]),
          media_url:url, scheduled_at:action==='date'?date.value:''
        });
        const response = await fetch('/dashboard/schedule',{method:'POST',body:form,mode:'same-origin'});
        const dest = new URL(response.url);
        if (!response.ok || dest.pathname!=='/dashboard' || dest.searchParams.get('ok')!=='1') {
          return issue('Penyimpanan belum terkonfirmasi. Periksa sesi dan antrean sebelum mengirim ulang.');
        }
        return complete(action==='now'?'Post masuk antrean pengiriman':'Post dijadwalkan',
          action==='now'?'Pengiriman dijadwalkan sekarang. Periksa status tayang di antrean.':'Jadwal tersimpan untuk '+date.value.replace('T',' ')+' WIB.');
      }

      const body = {
        text:base(), destination_ids:accounts.map(b=>b.dataset.id), media_url:url || null,
        caption_variants:Object.fromEntries(accounts.filter(b=>custom(b.dataset.id)).map(b=>[b.dataset.id,custom(b.dataset.id)]))
      };
      if (action==='date') body.scheduled_at = date.value+':00+07:00';
      if (action==='queue') {
        body.queue = true;
        body.workspace_id = root.dataset.workspace;
      }
      if (action==='now') body.publish_now = true;
      const payload = JSON.stringify(body);
      if (lastRequest?.payload!==payload) lastRequest = {payload,id:crypto.randomUUID()};
      const response = await fetch('/v1/posts',{
        method:'POST',mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,'Idempotency-Key':lastRequest.id},
        body:payload
      });
      const post = await response.json();
      if (!response.ok) {
        if (response.status===401 || post.error?.code==='api_key_forbidden') {
          return issue('Periksa kunci API dan izin tulisnya. Masukkan ulang kunci untuk melanjutkan.',key);
        }
        const message = response.status>=500 ? 'Hasil permintaan belum diketahui.' :
          post.error?.message || 'Permintaan ditolak.';
        return issue(message+' Periksa antrean sebelum mencoba lagi.');
      }
      if (!post.id) return issue('Hasil belum terkonfirmasi. Periksa antrean sebelum mencoba lagi.');
      if (post.status==='draft') return complete('Draf tersimpan','Post belum dijadwalkan atau diterbitkan.');
      if (post.status==='scheduled' && action!=='now' && post.scheduled_at) {
        const stamp = new Date(post.scheduled_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'long',timeStyle:'short'});
        return complete('Post dijadwalkan',stamp+' WIB · '+accounts.length+' akun tujuan.');
      }
      const states = {published:'Post tayang',failed:'Pengiriman gagal',action_required:'Perlu tindakan',
        publishing:'Sedang dikirim',scheduled:'Menunggu pengiriman',retry_wait:'Menunggu percobaan ulang'};
      complete(states[post.status] || 'Permintaan diterima','Periksa hasil pengiriman per akun sebelum menerbitkan ulang.',
        ['published','failed'].includes(post.status));
    } catch {
      issue('Belum ada konfirmasi dari server. Periksa antrean agar post tidak terkirim dua kali.');
    } finally {
      controls.forEach(el=>el.disabled=false);
      if (!get('error').hidden) editor.querySelector('[aria-invalid]')?.focus();
      send.removeAttribute('aria-busy');
      draft.removeAttribute('aria-busy');
      busy = false;
      send.disabled = draft.disabled = false;
      get('progress').textContent = '';
    }
  }
  function filter() {
    const term = get('find').value.toLowerCase().trim();
    for (const box of targets) box.parentElement.hidden = !box.dataset.label.toLowerCase().includes(term);
    get('none').hidden = targets.some(box=>!box.parentElement.hidden);
  }
  get('find')?.addEventListener('input',filter);
  get('clear').onclick=()=>{get('find').value='';filter();get('find').focus();};
  targets.forEach(box=>box.addEventListener('change',sync));
  version.addEventListener('change',()=>edit(version.value));
  look.addEventListener('change',preview);
  caption.addEventListener('input',()=>{ variants.set(version.value,caption.value); render(); });
  get('reset').addEventListener('click',()=>{
    if (caption.value && !confirm('Hapus caption khusus dan gunakan kembali caption utama?')) return;
    variants.delete(version.value);
    edit(version.value);
    caption.focus();
  });
  window.addEventListener('beforeunload',event=>{
    if (editor.hidden || (!busy && !media.value && !Array.from(variants.values()).some(Boolean))) return;
    event.preventDefault();
    event.returnValue='';
  });
  media.addEventListener('input',render);
  editor.addEventListener('input',clearError);
  editor.querySelectorAll('[name="cp-mode"]').forEach(r=>r.addEventListener('change',()=>{
    requestingDraft=false;
    render();
  }));
  draft.addEventListener('click',()=>submit('draft'));
  send.addEventListener('click',()=>{
    if (mode()!=='now') return submit(mode());
    clearError();
    if (!validate('now')) return;
    get('review').replaceChildren(...selected().map(box=>{
      const row = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = box.dataset.label;
      const copy = document.createElement('p');
      copy.textContent = effective(box);
      row.append(title,copy);
      return row;
    }));
    if (media.value.trim()) {
      const item = document.createElement('li');
      item.textContent = 'Media · '+media.value.trim().split(/[?#]/)[0];
      get('review').append(item);
    }
    dialog.showModal();
  });
  dialog.addEventListener('keydown',event=>{
    if (event.key==='Escape') event.stopPropagation();
  });
  get('cancel').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{ if (!busy && !editor.hidden) send.focus(); });
  get('confirm').addEventListener('click',()=>{
    dialog.close();
    submit('now');
  });
  sync();
  send.disabled = draft.disabled = false;
})();
`;
