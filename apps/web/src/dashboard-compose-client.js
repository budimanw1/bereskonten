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
  const tikTokState = new Map();
  const privacyLabels = {PUBLIC_TO_EVERYONE:'Semua orang',MUTUAL_FOLLOW_FRIENDS:'Teman saling mengikuti',FOLLOWER_OF_CREATOR:'Pengikut',SELF_ONLY:'Hanya saya'};
  function tikTokOptions() {
    const out = {};
    for (const box of selected().filter(b=>b.dataset.net==='tiktok')) {
      const state = tikTokState.get(box.dataset.id) || {};
      const opt = {...(state.options || {})};
      opt.media_type = isTikTokVideo() ? 'video' : 'photo';
      if (!opt.title) delete opt.title;
      if (opt.media_type === 'video') delete opt.photo_cover_index; else delete opt.video_cover_timestamp_ms;
      out[box.dataset.id] = opt;
    }
    return out;
  }
  function field(labelText, control, help) {
    const label=document.createElement('label'); label.className='bk-field'; label.append(labelText,control);
    if (help) { const small=document.createElement('small'); small.className='bk-help'; small.textContent=help; label.append(small); }
    return label;
  }
  function check(labelText, checked, disabled, onChange) {
    const label=document.createElement('label'); label.className='cp-check';
    const input=document.createElement('input'); input.type='checkbox'; input.checked=!!checked; input.disabled=!!disabled;
    input.addEventListener('change',()=>onChange(input.checked));
    const span=document.createElement('span'); span.textContent=labelText; label.append(input,span); return label;
  }
  async function loadCreator(box, state) {
    state.loading=true; renderTikTok();
    try {
      const response=await fetch('/dashboard/tiktok/creator-info?destination_id='+encodeURIComponent(box.dataset.id),{mode:'same-origin',cache:'no-store'});
      const body=await response.json().catch(()=>({}));
      if (!response.ok) throw new Error(body.error?.message || 'Creator-info TikTok belum dapat dibaca.');
      state.creator=body.data; state.error='';
      if (state.options.privacy_level && !state.creator.privacy_level_options.includes(state.options.privacy_level)) state.options.privacy_level='';
      if (state.creator.comment_disabled) state.options.disable_comment=true;
      if (state.creator.duet_disabled) state.options.disable_duet=true;
      if (state.creator.stitch_disabled) state.options.disable_stitch=true;
    } catch (error) { state.error=error.message; }
    state.loading=false; renderTikTok(); render();
  }
  function renderTikTok() {
    const boxes=selected().filter(b=>b.dataset.net==='tiktok');
    get('tiktok').hidden=!boxes.length;
    const panels=get('tiktok-panels'); panels.replaceChildren();
    for (const box of boxes) {
      let state=tikTokState.get(box.dataset.id);
      if (!state) { state={options:{post_mode:'DIRECT_POST',privacy_level:'',music_usage_confirmed:false},creator:null,loading:false,error:''}; tikTokState.set(box.dataset.id,state); loadCreator(box,state); }
      const panel=document.createElement('section'); panel.className='cp-tiktok-panel'; panel.dataset.tiktokPanel=box.dataset.id;
      const heading=document.createElement('h3'); heading.textContent=box.dataset.label; panel.append(heading);
      if (state.loading) { const p=document.createElement('p'); p.className='bk-help'; p.textContent='Membaca creator-info TikTok…'; panel.append(p); }
      if (state.error) {
        const p=document.createElement('p'); p.className='cp-warning'; p.setAttribute('role','alert'); p.textContent=state.error;
        const retry=document.createElement('button'); retry.type='button'; retry.className='bk-button'; retry.textContent='Coba baca lagi'; retry.onclick=()=>loadCreator(box,state);
        panel.append(p,retry);
      }
      if (state.creator) {
        const creator=document.createElement('div'); creator.className='cp-creator';
        if (state.creator.creator_avatar_url) { const img=document.createElement('img'); img.src=state.creator.creator_avatar_url; img.alt=''; img.referrerPolicy='no-referrer'; creator.append(img); }
        const who=document.createElement('p');
        who.textContent=(state.creator.creator_nickname || state.creator.creator_username || 'Kreator TikTok')+
          (state.creator.creator_username?' · @'+state.creator.creator_username:'')+
          (state.creator.max_video_post_duration_sec?' · Video maks '+state.creator.max_video_post_duration_sec+' detik':'');
        creator.append(who); panel.append(creator);
      }
      const grid=document.createElement('div'); grid.className='cp-tiktok-grid';
      const modeSelect=document.createElement('select'); modeSelect.className='bk-input'; modeSelect.dataset.tiktokMode='';
      modeSelect.add(new Option('Terbit langsung (Direct Post)','DIRECT_POST'));
      modeSelect.add(new Option('Kirim ke draf/inbox TikTok','MEDIA_UPLOAD'));
      modeSelect.value=state.options.post_mode || 'DIRECT_POST';
      modeSelect.onchange=()=>{state.options.post_mode=modeSelect.value; render();};
      grid.append(field('Cara kirim',modeSelect,'Draf diselesaikan pemilik akun di aplikasi TikTok.'));
      const privacy=document.createElement('select'); privacy.className='bk-input'; privacy.dataset.tiktokPrivacy='';
      privacy.add(new Option('Pilih privasi',''));
      for (const value of state.creator?.privacy_level_options || []) privacy.add(new Option(privacyLabels[value] || value,value));
      privacy.value=state.options.privacy_level || '';
      privacy.disabled=!state.creator;
      privacy.onchange=()=>{state.options.privacy_level=privacy.value; render();};
      grid.append(field('Privasi TikTok',privacy,'Wajib dipilih dari opsi resmi akun ini.'));
      const title=document.createElement('input'); title.className='bk-input'; title.maxLength=isTikTokVideo()?2200:90;
      title.value=state.options.title || ''; title.placeholder=isTikTokVideo()?'Kosongkan untuk memakai caption':'Judul foto, maks 90 karakter';
      title.oninput=()=>{state.options.title=title.value;};
      grid.append(field(isTikTokVideo()?'Judul/caption video':'Judul foto',title,isTikTokVideo()?'Maksimal 2.200 karakter.':'Deskripsi memakai caption utama, maksimal 4.000 karakter.'));
      const cover=document.createElement('input'); cover.className='bk-input'; cover.type='number'; cover.min='0'; cover.step='1';
      if (isTikTokVideo()) { cover.value=Math.round((state.options.video_cover_timestamp_ms || 0)/1000); cover.oninput=()=>{state.options.video_cover_timestamp_ms=Math.max(0,Number(cover.value)||0)*1000;}; }
      else { cover.max=String(Math.max(0,mediaUrls().length-1)); cover.value=Math.min(state.options.photo_cover_index || 0,Math.max(0,mediaUrls().length-1)); state.options.photo_cover_index=Number(cover.value); cover.oninput=()=>{state.options.photo_cover_index=Math.min(Math.max(0,Number(cover.value)||0),Math.max(0,mediaUrls().length-1));}; }
      grid.append(field(isTikTokVideo()?'Cover video (detik)':'Indeks foto cover',cover,isTikTokVideo()?'Detik frame yang menjadi cover.':'0 adalah foto pertama.'));
      panel.append(grid);
      const checks=document.createElement('div'); checks.className='cp-tiktok-grid';
      checks.append(
        check('Izinkan komentar',!state.options.disable_comment,state.creator?.comment_disabled,v=>{state.options.disable_comment=!v; render();}),
        check('Izinkan Duet',!state.options.disable_duet,state.creator?.duet_disabled,v=>{state.options.disable_duet=!v; render();}),
        check('Izinkan Stitch',!state.options.disable_stitch,state.creator?.stitch_disabled,v=>{state.options.disable_stitch=!v; render();}),
        check('Konten promosi diri/brand sendiri',state.options.brand_organic_toggle,false,v=>{state.options.brand_organic_toggle=v; render();}),
        check('Konten berbayar/brand pihak ketiga',state.options.brand_content_toggle,false,v=>{state.options.brand_content_toggle=v; render();}),
        check('Label konten buatan AI',state.options.is_aigc,false,v=>{state.options.is_aigc=v; render();}),
        check('Musik otomatis untuk foto Direct Post',state.options.auto_add_music,isTikTokVideo() || state.options.post_mode!=='DIRECT_POST',v=>{state.options.auto_add_music=v; render();})
      );
      panel.append(checks);
      panel.append(check('Saya menyetujui Music Usage Confirmation TikTok dan memahami musik hanya boleh dipakai sesuai haknya.',state.options.music_usage_confirmed,false,v=>{state.options.music_usage_confirmed=v; render();}));
      panels.append(panel);
    }
  }
  const base = () => (variants.get('') || '').trim();
  const custom = id => (variants.get(id) || '').trim();
  const effective = box => custom(box.dataset.id) || base();
  const photoRequired = ['instagram','pinterest','tiktok'];
  const hints = {
    youtube:'Video publik maksimal 512 MB. Baris pertama menjadi judul, maksimal 100 karakter.',
    pinterest:'Pilih board Pinterest. Gambar atau satu video (MP4/MOV) wajib; baris pertama menjadi judul Pin maks 100 karakter, deskripsi maks 800, alt_text maks 500. Link boleh non-Shopee; link Shopee wajib disclosure affiliate.',
    tiktok:'Foto carousel atau video. Privasi dipilih dari creator-info, tanpa bawaan.',
    instagram:'Gunakan foto publik yang bisa diakses Meta.',
    linkedin:'Teks maks 3.000 karakter (lebih ditolak, tidak dipotong), gambar/multi-gambar, satu video, atau article/link. Visibility PUBLIC; CONNECTIONS hanya profil pribadi, Page selalu PUBLIC.',
    facebook:'Teks atau foto untuk Halaman Facebook.',
    threads:'Teks atau satu gambar.',
    telegram:'Teks 4.096 karakter, atau foto/video/dokumen/album maksimal 10 dengan caption 1.024 karakter.',
    x:'Teks maksimal 280 karakter, maksimal 4 foto atau 1 video/GIF. Posting berbayar pay-per-use: estimasi USD 0,015/post tanpa URL, USD 0,20/post berisi URL.',
    discord:'Teks maksimal 2.000 karakter dan maksimal 10 attachment. Mention tidak diparse otomatis.'
  };
  const mediaUrls = () => media.value.split(/[\n,]+/).map(value=>value.trim()).filter(Boolean);
  const isTikTokVideo = () => mediaUrls().length===1 && /\.(mp4|mov|webm)(?:\?|$)/i.test(mediaUrls()[0]);
  const urlsVideo = () => mediaUrls().length===1 && /\.(mp4|mov|m4v)(?:\?|$)/i.test(mediaUrls()[0]);
  const limit = net => ({threads:500, instagram:2200, tiktok:isTikTokVideo()?2200:4000, pinterest:800, linkedin:3000,
    youtube:5000, telegram:media.value.trim()?1024:4096, facebook:63206, x:280, discord:2000})[net];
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
    renderTikTok();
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
    get('file').textContent = mediaUrls().length ? 'Media · '+mediaUrls().length+' file berurutan · '+mediaUrls()[0].split(/[?#]/)[0] : 'Tanpa media';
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
    const tikTokVideo = nets.includes('tiktok') && isTikTokVideo();
    const mixed = video && nets.some(net=>net!=='youtube');
    const liPinVideo = urlsVideo() && nets.some(net=>['linkedin','pinterest'].includes(net));
    get('media').textContent = mixed ? 'Buat post terpisah untuk YouTube. Akun lainnya memakai gambar.' :
      video ? 'Wajib berupa URL HTTPS video publik untuk YouTube.' : tikTokVideo ? 'Video TikTok dari URL HTTPS publik; satu file per post.' :
      liPinVideo ? 'Satu video HTTPS publik untuk LinkedIn/Pinterest; pisahkan dari tujuan foto.' :
      nets.some(net=>photoRequired.includes(net)) ? 'Wajib berupa URL HTTPS gambar/video publik yang sama untuk semua tujuan.' :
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
    const urls = mediaUrls();
    const url = urls[0] || '';
    let path = '';
    if (urls.length > 35) return issue('Maksimal 35 URL media berurutan.',media);
    for (const value of urls) {
      try {
        const parsed = new URL(value);
        if (parsed.protocol!=='https:' || parsed.username || parsed.password) throw new Error();
        path = parsed.pathname;
      } catch { return issue('Gunakan URL HTTPS lengkap tanpa kredensial, satu per baris.',media); }
    }
    if (urls.length > 1 && urls.some(value=>/\.(mp4|webm|mov|avi|mkv|m4v)(?:\?|$)/i.test(value))
        && !accounts.every(b=>['telegram','discord'].includes(b.dataset.net))) {
      return issue('Carousel hanya untuk foto, kecuali album Telegram/Discord. Video memakai satu file untuk platform lain.',media);
    }
    const mediaLimit = net => ({x:4, telegram:10, discord:10, tiktok:35}[net] || 10);
    for (const box of accounts) {
      if (urls.length > mediaLimit(box.dataset.net)) {
        return issue(box.dataset.label+' menerima maksimal '+mediaLimit(box.dataset.net)+' media per post.',media);
      }
    }
    const video = accounts.some(b=>b.dataset.net==='youtube');
    const tikTokVideo = accounts.some(b=>b.dataset.net==='tiktok') && isTikTokVideo();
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
    const liPinVideo = urlsVideo() && accounts.some(b=>['linkedin','pinterest'].includes(b.dataset.net));
    const videoOk = accounts.every(b=>['youtube','tiktok','linkedin','pinterest','x','telegram','discord'].includes(b.dataset.net));
    if (!video && !tikTokVideo && !liPinVideo && !videoOk && /\.(mp4|webm|mov|avi|mkv|m4v)$/i.test(path)) return issue('Gunakan media foto untuk akun yang dipilih, atau pisahkan tujuan video.',media);
    if (tikTokVideo && accounts.some(b=>b.dataset.net!=='tiktok' && b.dataset.net!=='youtube')) return issue('Pisahkan video TikTok dari tujuan foto karena satu post hanya memuat satu URL media.',media);
    if (liPinVideo && accounts.some(b=>!['linkedin','pinterest','tiktok','youtube'].includes(b.dataset.net))) return issue('Pisahkan video LinkedIn/Pinterest dari tujuan foto karena satu post hanya memuat satu URL media.',media);
    if (accounts.some(b=>b.dataset.net==='pinterest') && urls.length>1) return issue('Pin Pinterest memakai satu media. Gunakan satu gambar atau satu video.',media);
    if (action!=='draft') {
      for (const box of accounts.filter(b=>b.dataset.net==='tiktok')) {
        const state=tikTokState.get(box.dataset.id); const opt=state?.options || {};
        const panel=editor.querySelector('[data-tiktok-panel="'+box.dataset.id+'"]');
        if (!state?.creator) return issue('Creator-info TikTok belum terbaca. Periksa koneksi akun lalu coba lagi.',panel?.querySelector('button') || box);
        if (!opt.privacy_level && (opt.post_mode!=='MEDIA_UPLOAD' || !isTikTokVideo())) return issue('Pilih privasi TikTok; tidak ada pilihan bawaan.',panel?.querySelector('[data-tiktok-privacy]'));
        if ((opt.brand_content_toggle || opt.brand_organic_toggle) && opt.privacy_level==='SELF_ONLY') return issue('Konten komersial TikTok tidak boleh Hanya saya.',panel?.querySelector('[data-tiktok-privacy]'));
        if (!opt.music_usage_confirmed) return issue('Setujui Music Usage Confirmation TikTok sebelum melanjutkan.',panel?.querySelector('.cp-check input'));
      }
    }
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
    const urls = mediaUrls();
    const url = urls[0] || '';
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
          media_url:url, media_urls:JSON.stringify(urls), scheduled_at:action==='date'?date.value:'', target_options:JSON.stringify(tikTokOptions())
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
        text:base(), destination_ids:accounts.map(b=>b.dataset.id), media_url:url || null, media_urls:urls,
        caption_variants:Object.fromEntries(accounts.filter(b=>custom(b.dataset.id)).map(b=>[b.dataset.id,custom(b.dataset.id)])),
        target_options:tikTokOptions()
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
  media.addEventListener('input',()=>{render(); renderTikTok();});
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
