// No API credentials or network requests are needed for the comment simulator.
export const inboxClient = String.raw`
(() => {
  const $ = id => document.getElementById('ib-'+id);
  const root = $('new').closest('.bk-inbox');
  const rules = JSON.parse($('data').textContent);
  const editor = $('editor'), form = $('form'), confirmDialog = $('confirm');
  const field = name => form.elements.namedItem(name);
  const account = field('destination_id'), platform = field('platform');
  const titleOf = rule => rule.name || rule.keyword;
  const names = {instagram:'Instagram',facebook:'Facebook'};
  const statusHints = {
    contains:'Kata kunci boleh menjadi bagian kata. “tas” juga cocok dengan “kertas”.',
    exact:'Seluruh komentar harus sama dengan kata kunci. Spasi di awal dan akhir diabaikan.',
    word:'Kata kunci harus berdiri sendiri. “tas” cocok dengan “mau tas!” tetapi tidak dengan “kertas”.'
  };

  function filterRules() {
    const text=$('search').value.trim().toLowerCase();
    let count=0;
    for (const row of root.querySelectorAll('[data-rule]')) {
      const rule=rules[row.dataset.rule];
      const haystack=titleOf(rule)+' '+rule.keyword+' '+row.querySelector('.ib-identity').textContent;
      row.hidden=!!(($('network').value && row.dataset.network!==$('network').value) ||
        ($('status').value && row.dataset.enabled!==$('status').value) || !haystack.toLowerCase().includes(text));
      if (!row.hidden) count++;
    }
    $('count').textContent=count+' dari '+rules.length+' aturan';
    $('empty').hidden=count>0;
  }
  $('search').oninput=$('network').onchange=$('status').onchange=filterRules;
  if ($('reset')) $('reset').onclick=()=>{
    $('search').value=$('network').value=$('status').value='';
    filterRules();
    $('search').focus();
  };
  const rows=[...root.querySelectorAll('[data-run]')];
  $('run-rule').onchange=$('result').onchange=()=>{
    for (const row of rows) {
      row.hidden=!!(($('run-rule').value && row.dataset.run!==$('run-rule').value) ||
        ($('result').value && row.dataset.status!==$('result').value));
    }
    $('run-empty').hidden=rows.some(row=>!row.hidden);
    $('clear-runs').hidden=!$('run-rule').value && !$('result').value;
  };
  $('clear-runs').onclick=()=>{
    $('run-rule').value=$('result').value='';
    $('result').onchange();
    $('run-rule').focus();
  };
  const refreshLabel=Array.from($('refresh').childNodes);
  $('refresh').onclick=()=>{
    if ($('refresh').hasAttribute('aria-busy')) return;
    $('refresh').setAttribute('aria-busy','true');
    $('refresh').textContent='Memuat…';
    location.reload();
  };

  for (const dialog of [editor,confirmDialog]) {
    for (const b of dialog.querySelectorAll('[data-dismiss]')) b.onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{
      if (e.target!==dialog) return;
      const r=dialog.getBoundingClientRect();
      if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
    });
  }
  function show(dialog,opener) {
    dialog.showModal();
    dialog.scrollTop=0;
    dialog.addEventListener('close',()=>opener.focus({preventScroll:true}),{once:true});
  }

  function accountOptions(id) {
    account.querySelector('[data-missing]')?.remove();
    let count=0;
    for (const option of account.options) {
      if (!option.value) continue;
      option.hidden=option.disabled=option.dataset.platform!==platform.value;
      if (!option.hidden) count++;
    }
    account.value=id || '';
    const missing=id && (!account.value || account.selectedOptions[0].disabled);
    if (missing) {
      const option=new Option('Akun sebelumnya tidak tersedia',id);
      option.dataset.missing='true';
      account.add(option);
      option.selected=true;
    }
    account.setCustomValidity(missing?'Pilih kembali akun tujuan sebelum menyimpan.':'');
    $('account-note').textContent=missing?'Akun sebelumnya tidak tersedia. Pilih akun pengganti.':
      !count?'Belum ada akun '+names[platform.value]+'. Hubungkan akun untuk menjalankan aturan.':
      !account.value?'Berlaku untuk semua akun '+names[platform.value]+' dalam workspace ini.':'Hanya berlaku pada akun yang dipilih.';
  }
  platform.onchange=()=>{
    accountOptions('');
    account.dispatchEvent(new Event('input',{bubbles:true}));
  };
  account.onchange=()=>accountOptions(account.value);
  function hint() {
    $('hint').textContent=statusHints[field('match_type').value]+' Huruf besar dan kecil dianggap sama.';
  }
  field('match_type').onchange=hint;
  function openEditor(rule,opener,test=false) {
    form.reset();
    for(const el of form.elements) if (el.setCustomValidity) el.setCustomValidity('');
    $('preview').replaceChildren();
    $('title').textContent=rule?'Edit aturan':'Buat aturan';
    $('submit').textContent=rule?'Simpan perubahan':'Simpan aturan';
    field('action').value=rule?'update':'create';
    field('id').value=rule?.id || '';
    platform.value=rule?.platform || (account.querySelector('[data-platform]')?.dataset.platform || 'instagram');
    for (const key of ['name','keyword','dm_text','public_reply_text','post_id','link_url']) field(key).value=rule?.[key] || '';
    field('match_type').value=rule?.match_type || 'contains';
    $('activation').hidden=field('enabled').disabled=!!rule;
    $('edit-note').hidden=!rule;
    if(rule) $('edit-note').textContent='Aturan ini '+(rule.enabled?'aktif':'nonaktif')+'. Ubah status melalui daftar aturan.';
    accountOptions(rule?.destination_id);
    hint();
    show(editor,opener);
    if(test) { $('comment').focus(); $('sandbox').scrollIntoView({block:'nearest'}); }
    else field('name').focus({preventScroll:true});
  }
  $('new').onclick=e=>openEditor(null,e.currentTarget);
  for (const row of root.querySelectorAll('[data-rule]')) {
    const rule=rules[row.dataset.rule];
    row.querySelector('[data-edit]').onclick=e=>openEditor(rule,e.currentTarget);
    row.querySelector('[data-test]').onclick=e=>openEditor(rule,e.currentTarget,true);
    row.querySelector('[data-history]').onclick=()=>{
      $('run-rule').value=rule.id;
      $('result').value='';
      $('run-rule').onchange();
      $('history-title').focus({preventScroll:true});
      $('history').scrollIntoView({block:'start'});
    };
    row.querySelector('[data-delete]').onclick=e=>{
      confirmDialog.querySelector('[name=id]').value=rule.id;
      $('warning').textContent='Aturan “'+titleOf(rule)+'” dan seluruh riwayat eksekusinya akan dihapus secara permanen. Pesan yang sudah terkirim tetap ada.';
      show(confirmDialog,e.currentTarget);
    };
  }

  function validateMessage() {
    for(const key of ['keyword','dm_text']) {
      const input=field(key);
      input.setCustomValidity(input.value.trim()?'':'Isi kolom ini terlebih dahulu.');
      if(!input.reportValidity()) return false;
    }
    const url=field('link_url');
    url.setCustomValidity('');
    if(url.value) {
      try {
        if(!['http:','https:'].includes(new URL(url.value).protocol)) throw Error();
      } catch { url.setCustomValidity('Gunakan alamat lengkap dengan http:// atau https://.'); }
    }
    return url.reportValidity();
  }
  // Same literal, case-insensitive matching and Unicode boundaries as testAutomation.
  function matches(text,keyword,mode) {
    const hay=text.trim().toLowerCase(), needle=keyword.trim().toLowerCase();
    if (!hay || !needle) return false;
    if(mode==='exact') return hay===needle;
    if(mode==='contains') return hay.includes(needle);
    const literal=needle.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&');
    return new RegExp('(^|[^\\p{L}\\p{N}])'+literal+'([^\\p{L}\\p{N}]|$)','u').test(hay);
  }
  form.addEventListener('input',e=>{
    if(e.target!==account) e.target.setCustomValidity?.('');
    $('preview').replaceChildren();
  });
  $('test').onclick=()=>{
    if(!validateMessage()) return;
    const comment=$('comment'), preview=$('preview');
    comment.setCustomValidity(comment.value.trim()?'':'Masukkan contoh komentar.');
    if(!comment.reportValidity()) { comment.setCustomValidity(''); return; }
    preview.replaceChildren();
    const add=(tag,text,cls='')=>{
      const el=document.createElement(tag);
      el.textContent=text; el.className=cls; preview.append(el);
    };
    if(!matches(comment.value,field('keyword').value,field('match_type').value)) {
      add('strong','Tidak cocok. Komentar ini tidak memicu aturan.');
      return;
    }
    const url=field('link_url').value;
    const link=url?new URL(url).href:'';
    const dm=field('dm_text').value.trim();
    add('strong','Kata kunci cocok · Simulasi','bk-success');
    add('small','Pratinjau DM');
    add('p',link && !dm.includes(link)?dm+'\n'+link:dm);
    add('small','Balasan publik');
    add('p',field('public_reply_text').value.trim() || 'Tidak ada balasan publik.');
  };
  root.addEventListener('submit',e=>{
    const current=e.target;
    if(current===form && !e.submitter) { e.preventDefault(); return; }
    if(current.getAttribute('aria-busy')==='true' || (current===form && !validateMessage())) {
      e.preventDefault(); return;
    }
  });
  // The dashboard converts an empty string to null (keep old reply).
  // A single space is trimmed to an empty reply by the existing update handler.
  form.addEventListener('formdata',e=>{
    if(e.formData.get('action')==='update' && !e.formData.get('public_reply_text')) e.formData.set('public_reply_text',' ');
    e.formData.set('post_id',String(e.formData.get('post_id') || '').trim());
  });
  window.addEventListener('pageshow',()=>{
    $('refresh').removeAttribute('aria-busy');
    $('refresh').replaceChildren(...refreshLabel);
    filterRules();
    $('result').onchange();
  });
})();
`;
