export const ideasClient = String.raw`
(() => {
  const $ = key => document.getElementById('idea-'+key);
  const root = $('dialog').closest('.ideas-ui');
  const dialog = $('dialog'), form = $('form'), search = $('search'), filter = $('filter');
  const field = key => form.elements.namedItem(key);
  const columns = [...root.querySelectorAll('[data-column]')];
  if (!columns.length) root.querySelectorAll('[data-task=add]').forEach(button=>button.disabled=true);
  if (columns.length<2) {
    root.querySelectorAll('[data-task=move]').forEach(button=>{
      button.disabled=true;
      button.title='Tambahkan kolom lain untuk memindahkan ide.';
    });
  }
  const actions = {
    add:['Tambah ide','Simpan ide',''],
    edit:['Edit ide','Simpan perubahan',''],
    move:['Pindahkan ide','Pindahkan',''],
    delete:['Hapus ide?','Hapus ide','Ide ini akan dihapus permanen. Draf yang sudah dibuat tetap tersimpan.'],
    draft:['Buat draf post','Simpan draf','Caption dapat diubah tanpa mengubah ide asli. Draf tidak akan dijadwalkan atau diterbitkan.'],
    column:['Tambah kolom','Simpan kolom','']
  };
  function updateBoard() {
    const query=search.value.trim().toLowerCase();
    let total=0;
    for(const col of columns) {
      col.hidden=!!filter.value && filter.value!==col.dataset.column;
      let count=0;
      for(const item of col.querySelectorAll('.idea-item')) {
        item.hidden=!item.querySelector('.idea-text').textContent.toLowerCase().includes(query);
        if(!item.hidden) count++;
      }
      if(!col.hidden) total+=count;
      col.querySelector('.idea-count').textContent=count;
      const empty=col.querySelector('.idea-empty');
      empty.hidden=count>0;
      empty.textContent=query?'Tidak ada ide yang cocok.':'Belum ada ide di kolom ini.';
    }
    root.querySelector('.idea-board').classList.toggle('one-column',!!filter.value);
    $('total').textContent=total+' ide';
    $('reset').hidden=!query && !filter.value;
  }
  search.oninput=filter.onchange=updateBoard;
  $('reset').onclick=()=>{search.value=filter.value='';updateBoard();search.focus();};
  window.addEventListener('pageshow',updateBoard);
  let opener;
  const text=field('text');
  function counter() { $('length').textContent=text.value.length+' / 5000 karakter'; }
  function open(task,trigger,item,target) {
    const col=item?.closest('[data-column]') || trigger.closest('[data-column]');
    const current=col?.dataset.column || filter.value || columns[0]?.dataset.column;
    const [title,submit,note]=actions[task];
    opener=trigger;
    form.reset();
    field('action').value=task;
    field('id').value=item?.dataset.id || '';
    $('title').textContent=title;
    $('save').textContent=submit;
    $('save').classList.toggle('bk-destructive',task==='delete');
    $('label').textContent=task==='draft'?'Caption draf':'Isi ide';
    text.value=item?.querySelector('.idea-text').textContent || '';
    counter();
    const preview=task==='move'||task==='delete'?text.value.slice(0,140)+(text.value.length>140?'…':''):'';
    $('note').textContent=[note,preview].filter(Boolean).join(' ');
    $('note').hidden=!$('note').textContent;
    for(const group of form.querySelectorAll('[data-for]')) {
      group.hidden=!group.dataset.for.split(' ').includes(task);
      for(const el of group.querySelectorAll('textarea,input,select')) {
        el.disabled=group.hidden;
        el.setCustomValidity('');
      }
    }
    const select=field('column_id');
    for(const option of select.options) option.disabled=task==='move' && option.value===current;
    select.value=target || (task==='move' ? [...select.options].find(o=>!o.disabled)?.value : current) || '';
    dialog.showModal();
    dialog.scrollTop=0;
    const focus=task==='delete'?form.querySelector('[data-cancel]'):task==='move'?select:task==='column'?field('name'):text;
    focus.focus({preventScroll:true});
  }
  root.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-task]');
    if(trigger) open(trigger.dataset.task,trigger,trigger.closest('.idea-item'));
    if(event.target.closest('[data-cancel]')) dialog.close();
  });
  dialog.addEventListener('close',()=>opener?.focus({preventScroll:true}));
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) dialog.close();
  });
  form.oninput=e=>{ e.target.setCustomValidity?.(''); counter(); };
  form.onsubmit=e=>{
    if(form.getAttribute('aria-busy')==='true') {e.preventDefault();return;}
    for(const el of [text,field('name')]) {
      if(!el.disabled && !el.value.trim()) {
        e.preventDefault();
        el.setCustomValidity('Isi kolom ini terlebih dahulu.');
        el.reportValidity();
        return;
      }
    }
  };
  // Drag only on pointer devices. All users can also move a card via its button.
  if(matchMedia('(pointer:fine)').matches) {
    let dragged;
    for(const item of root.querySelectorAll('.idea-item')) {
      item.draggable=true;
      item.ondragstart=e=>{
        dragged=item;
        e.dataTransfer.effectAllowed='move';
        e.dataTransfer.setData('text/plain','idea');
      };
      item.ondragend=()=>{
        dragged=null;
        columns.forEach(col=>col.classList.remove('drop-target'));
      };
    }
    for(const col of columns) {
      col.ondragover=e=>{
        if(!dragged || col.contains(dragged)) return;
        e.preventDefault();
        col.classList.add('drop-target');
      };
      col.ondragleave=e=>{if(!col.contains(e.relatedTarget)) col.classList.remove('drop-target');};
      col.ondrop=e=>{
        if(!dragged || col.contains(dragged)) return;
        e.preventDefault();
        open('move',dragged.querySelector('[data-task=move]'),dragged,col.dataset.column);
      };
    }
  }
})();
`;
