export const linksClient = String.raw`
(() => {
  const $=id=>document.getElementById('sl-'+id);
  const editor=$('editor'), form=$('form'), confirmDialog=$('confirm');
  const root=editor.closest('.sl-ui');
  const field=name=>form.elements.namedItem(name);
  const slug=field('slug'), url=field('url');
  let prior='', trigger;
  function preview() {
    const value=slug.value.trim().toLowerCase();
    $('preview').textContent=location.origin+'/l/'+(value || (slug.required?'…':'[slug otomatis]'));
    $('warning').hidden=!slug.required || (prior && value===prior);
  }
  function open(dialog,button) {
    trigger=button;
    dialog.showModal();
    dialog.scrollTop=0;
  }
  function edit(button,row) {
    if(row!==undefined) {
      form.reset();
      field('id').value=row?.id || '';
      field('action').value=row?'update':'create';
      url.value=row?.url || '';
      field('title').value=row?.title || '';
      slug.value=row?.slug || '';
    }
    slug.required=field('action').value==='update';
    prior=row?.slug || '';
    slug.setCustomValidity('');
    url.setCustomValidity('');
    $('heading').textContent=slug.required?'Edit tautan':'Buat tautan singkat';
    $('label').textContent=slug.required?'Slug':'Slug (otomatis jika kosong)';
    $('save').textContent=slug.required?'Simpan perubahan':'Buat tautan';
    preview();
    open(editor,button);
    (editor.hasAttribute('data-retry')?slug:url).focus();
  }
  slug.oninput=()=>{slug.setCustomValidity('');preview();};
  url.oninput=()=>url.setCustomValidity('');
  form.addEventListener('submit',e=>{
    const value=slug.value.trim().toLowerCase();
    if(value && !/^[a-z0-9][a-z0-9_-]{1,59}$/.test(value)) {
      slug.setCustomValidity('Periksa format slug.');
    }
    if(slug.required && !value) slug.setCustomValidity('Slug wajib diisi.');
    if(!/^https?:\/\//i.test(url.value.trim())) url.setCustomValidity('Awali alamat dengan https:// atau http://.');
    if(!form.reportValidity()) e.preventDefault();
  });
  for(const dialog of root.querySelectorAll('dialog')) {
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>trigger?.focus({preventScroll:true}));
    dialog.addEventListener('click',e=>{
      if(e.target!==dialog) return;
      const box=dialog.getBoundingClientRect();
      if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom) dialog.close();
    });
  }
  root.addEventListener('submit',event=>{
    if(event.defaultPrevented) return;
    if(event.target.hasAttribute('aria-busy')) {event.preventDefault();return;}
    event.target.setAttribute('aria-busy','true');
    if(event.submitter) {
      event.submitter.dataset.before=event.submitter.textContent;
      event.submitter.textContent='Memproses…';
    }
  });
  window.addEventListener('pageshow',()=>{
    root.querySelectorAll('form[aria-busy]').forEach(f=>f.removeAttribute('aria-busy'));
    root.querySelectorAll('[data-before]').forEach(b=>{b.textContent=b.dataset.before;delete b.dataset.before;});
  });
  if(editor.hasAttribute('data-retry')) {
    edit(root.querySelector('a'));
    return;
  }
  $('new').onclick=e=>edit(e.currentTarget,null);
  const rows=[...root.querySelectorAll('.sl-item')];
  for(const row of rows) {
    row.querySelector('[data-edit]').onclick=e=>edit(e.currentTarget,row.dataset);
    row.querySelector('[data-delete]').onclick=e=>{
      confirmDialog.querySelector('[name=id]').value=row.dataset.id;
      $('question').textContent='Tautan /l/'+row.dataset.slug+' akan berhenti berfungsi. Seluruh riwayat kliknya ikut dihapus secara permanen.';
      open(confirmDialog,e.currentTarget);
    };
  }
  if($('search')) $('search').oninput=e=>{
    const term=e.target.value.trim().toLowerCase();
    for(const row of rows) {
      const d=row.dataset;
      row.hidden=![d.title,d.url,d.slug].some(v=>v.toLowerCase().includes(term));
    }
    $('empty').hidden=rows.some(row=>!row.hidden);
  };
})();
`;
