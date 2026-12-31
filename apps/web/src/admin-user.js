export const adminUserClient = String.raw`
const dialog=$('detail'), panel=$('panel');
let adminDirty=false;
function discardAction() {
  if (saving || (adminDirty && !window.confirm('Tinggalkan perubahan? Alasan dan pilihan yang belum disimpan akan hilang.'))) return false;
  adminDirty=false;
  return true;
}
window.addEventListener('beforeunload',e=>{
  if (adminDirty || saving) {e.preventDefault();e.returnValue='';}
});
let detailSeq=0, saving=false, returnFocus;
function usersTable(users) {
  return table(['Pengguna','Paket','Status','Akun / post','Terdaftar','Tindakan'],users.map(user=>{
    const view=button('Detail',()=>openUser(user.id,view));
    view.setAttribute('aria-label','Detail '+safe(user.email||user.name));
    const expiry = user.plan==='pro_trial'?user.trial_ends_at:user.plan_expires_at;
    return [
      el('div','',el('strong','',safe(user.name)),help(safe(user.email))),
      el('div','',lookup(plans,user.plan),expiry?help(date(expiry)):''),
      badge(user.status),amount(user.counts.accounts)+' / '+amount(user.counts.posts),date(user.created_at),view
    ];
  }),'Tidak ada pengguna yang cocok. Ubah pencarian atau filter.');
}
// Render only approved snapshot fields. Audit detail and unstructured reasons may contain credentials.
function snapshot(s) {
  if (!s) return '—';
  const expiry = s.effective_plan==='pro_trial'?s.trial_ends_at:s.plan_expires_at;
  return el('div','',lookup(plans,s.effective_plan)+' · '+lookup(labels,s.status),
    expiry?help(date(expiry)):'');
}
function auditTable(rows) {
  return table(['Waktu','Pelaku','Tindakan / target','Sebelum','Sesudah'],rows.map(log=>[
    date(log.created_at),
    el('div','',safe(log.actor_email),help(safe(log.actor_user_id))),
    el('div','',lookup(actions,log.action),log.target_id?help(safe(log.target_id)):'',
      log.reason?help('Alasan tercatat'):''),
    snapshot(log.before),snapshot(log.after)
  ]),'Belum ada aktivitas yang cocok.');
}
function show(title,...nodes) {
  $('dialog-title').textContent=title;
  panel.replaceChildren(...nodes);
  dialog.scrollTop=0;
  $('dialog-title').focus({preventScroll:true});
}
function identity(user) {
  return el('div','inset',el('strong','',safe(user.name)),help(safe(user.email)),help('ID · '+safe(user.id)));
}
function historyFor(user) {
  query.audit={target_id:user.id,page:1,limit:20};
  dialog.close();
  location.hash='audit';
}
function detailView(data) {
  const {user,workspaces,accounts,recent_posts:posts}=data;
  const tools = el('div','bk-row',
    button('Perpanjang trial',()=>actionForm(data,'extend-trial')),
    button('Ubah paket',()=>actionForm(data,'plan')),
    button('Audit pengguna',()=>historyFor(user)));
  if (user.status==='disabled') tools.append(button('Aktifkan akun',()=>actionForm(data,'enable')));
  else if (user.status==='active') {
    const disable=button('Nonaktifkan akun',()=>actionForm(data,'disable'));
    disable.classList.add('danger');
    tools.append(disable);
  }
  show('Detail pengguna',identity(user),
    el('div','between',el('strong','',lookup(plans,user.plan)),badge(user.status)),
    el('div','pair',help('Akhir trial · '+date(user.trial_ends_at)),help('Akhir paket · '+date(user.plan_expires_at)),
      help('Terdaftar · '+date(user.created_at)),help('Login · '+safe(user.provider))),
    tools,
    box('Workspace · '+amount(user.counts.workspaces),
      table(['Nama','Peran','Anggota','Akun'],workspaces.map(w=>[safe(w.name),safe(w.role),amount(w.member_count),amount(w.account_count)])),
      workspaces.length<user.counts.workspaces?help('Menampilkan '+workspaces.length+' workspace pertama.'):''),
    box('Akun sosial · '+amount(user.counts.accounts),
      table(['Akun','Platform','Workspace','Status'],accounts.map(a=>[safe(a.name),safe(a.platform),safe(a.workspace_name),badge(a.status)])),
      accounts.length<user.counts.accounts?help('Menampilkan '+accounts.length+' akun pertama.'):''),
    box('Post terbaru · '+amount(user.counts.posts)+' total',
      table(['Dibuat','Status','Jadwal','Pengiriman gagal'],posts.map(p=>[
        date(p.created_at),badge(p.status),date(p.scheduled_at),amount(p.failed_delivery_count)]))));
}
async function openUser(id,trigger) {
  const seq=++detailSeq;
  returnFocus=trigger;
  if (!dialog.open) dialog.showModal();
  show('Detail pengguna',help('Memuat data pengguna…'));
  try {
    const {data}=await api('users/'+encodeURIComponent(id));
    if (!dialog.open || seq!==detailSeq) return;
    if (data?.user?.id!==id) throw new Error();
    detailView(data);
  } catch(err) {
    if (seq!==detailSeq || !dialog.open) return;
    show('Detail pengguna',help(err instanceof AdminError?err.message:'Detail tidak dapat dimuat.'),
      button('Coba lagi',()=>openUser(id,trigger)));
  }
}
$('close').onclick=()=>{if(discardAction()) dialog.close();};
dialog.addEventListener('cancel',e=>{if (!discardAction()) e.preventDefault();});
dialog.addEventListener('close',()=>{
  adminDirty=false;
  ++detailSeq;
  panel.replaceChildren();
  (returnFocus?.isConnected?returnFocus:$('title')).focus();
});
const titles = {'extend-trial':'Perpanjang trial',plan:'Ubah paket',disable:'Nonaktifkan akun',enable:'Aktifkan akun'};
function actionForm(data,kind) {
  const user=data.user;
  const form=el('form','stack');
  form.addEventListener('input',()=>{adminDirty=true;});
  const reason=Object.assign(el('textarea','bk-input'),{required:true,minLength:3,maxLength:500,rows:3,autocomplete:'off'});
  const days=Object.assign(input('days'),{type:'number',min:'1',max:'365',required:true,step:'1'});
  const plan=select('plan',{'':'Pilih paket',...plans});
  plan.required=true;
  const duration=Object.assign(input('duration_days'),{type:'number',min:'1',max:'3650',step:'1'});
  const term=field('Masa berlaku (hari)',duration);
  const note=help('');
  note.id='admin-action-hint';
  note.setAttribute('role','status');
  duration.setAttribute('aria-describedby',note.id);
  plan.setAttribute('aria-describedby',note.id);
  if (kind==='extend-trial') {
    form.append(field('Tambahan hari (1–365)',days));
    note.textContent='Dihitung dari akhir trial aktif atau hari ini jika trial selesai. Paket berbayar tetap diprioritaskan.';
  } else if (kind==='plan') {
    form.append(field('Paket baru',plan),term);
    plan.onchange=()=>{
      term.hidden=!plan.value || plan.value==='free';
      duration.disabled=term.hidden;
      duration.required=plan.value==='pro_trial';
      duration.value='';
      note.textContent=plan.value==='free'?'Paket berbayar dan trial aktif akan berakhir.':
        plan.value==='pro_trial'?'Paket berbayar dilepas. Isi durasi trial baru dari hari ini (1–3.650 hari).':
        plan.value?'Durasi 1–3.650 hari dari sekarang. Kosongkan untuk paket tanpa batas waktu. Tanggal akhir lama akan diganti.':'';
    };
    plan.onchange();
  } else {
    note.textContent=kind==='disable'?'Semua sesi pengguna akan dicabut dan pengiriman terjadwal ditahan. Kamu tidak dapat menonaktifkan akun sendiri.':
      'Pengguna bisa masuk kembali. Pengiriman tertahan dapat diproses kembali.';
  }
  const next=button('Tinjau perubahan',null,true);
  next.type='submit';
  form.append(note,field('Alasan wajib (3–500 karakter)',reason),
    help('Tercatat di audit log. Jangan tulis kata sandi, token, atau informasi rahasia.'),
    el('div','between',button('Kembali',()=>{if(discardAction()) detailView(data);}),next));
  const base=()=>[identity(user),help('Saat ini · '+lookup(plans,user.plan)+' · '+lookup(labels,user.status)),help('Akhir trial · '+date(user.trial_ends_at)+' · Akhir paket · '+date(user.plan_expires_at))];
  const edit=()=>show(titles[kind],...base(),form);
  reason.oninput=()=>reason.setCustomValidity('');
  form.onsubmit=event=>{
    event.preventDefault();
    const text=reason.value.trim().replace(/\s+/g,' ');
    if (text.length<3 || sensitive.test(text)) {
      reason.setCustomValidity('Isi alasan minimal 3 karakter tanpa tautan atau kredensial.');
      reason.reportValidity();
      return;
    }
    const body={reason:text};
    let change=titles[kind];
    if (kind==='extend-trial') {
      body.days=Number(days.value);
      change+=' · '+body.days+' hari';
    }
    if (kind==='plan') {
      body.plan=plan.value;
      change+=' · '+lookup(plans,plan.value);
      if(!duration.disabled && duration.value) {
        body.duration_days=Number(duration.value);
        change+=' selama '+body.duration_days+' hari';
      } else if (!duration.disabled) change+=' tanpa batas waktu';
    }
    const submit=button('Konfirmasi perubahan',()=>commit(user,kind,body,edit),true);
    if (kind==='disable') submit.classList.add('critical');
    show('Konfirmasi perubahan',...base(),el('strong','',change),help(note.textContent),
      el('div','inset',el('strong','','Alasan'),el('p','',text)),
      el('div','between',button('Kembali',edit),submit));
  };
  edit();
}
async function commit(user,kind,body,edit) {
  if (saving) return;
  if (navigator.onLine===false) {
    show('Perangkat offline',help('Perubahan belum dikirim. Sambungkan ke internet lalu tinjau kembali.'),button('Kembali ke formulir',edit));
    return;
  }
  saving=true;
  $('close').disabled=true;
  panel.setAttribute('aria-busy','true');
  show('Menyimpan perubahan',help('Menunggu konfirmasi server…'));
  try {
    const {data}=await api('users/'+encodeURIComponent(user.id)+'/'+kind,body,kind==='plan'?'PATCH':'POST');
    if (data?.user?.id!==user.id) throw new Error();
    adminDirty=false;
    const fresh=data.user;
    const result=kind==='disable'?'Sesi dicabut: '+amount(data.effects.sessions_revoked)+' · Pengiriman ditahan: '+amount(data.effects.scheduled_deliveries_held):
      kind==='enable'?'Pengiriman dilepas: '+amount(data.effects.scheduled_deliveries_released):
      'Akhir trial · '+date(fresh.trial_ends_at)+' · Akhir paket · '+date(fresh.plan_expires_at);
    show(data.already_in_state?'Status sudah sesuai':'Perubahan tersimpan',
      identity(fresh),el('div','between',lookup(plans,fresh.effective_plan),badge(fresh.status)),
      help(result),button('Lihat audit pengguna',()=>historyFor(user)));
    loadPage();
  } catch(err) {
    show('Periksa hasil tindakan',help(err instanceof AdminError?err.message:
      'Belum ada konfirmasi. Periksa detail atau audit log sebelum mengulang tindakan.'),
      button('Kembali ke formulir',edit),
      button('Muat detail terkini',()=>{if(discardAction()) openUser(user.id,returnFocus);}),
      button('Lihat audit pengguna',()=>{if(discardAction()) historyFor(user);}));
  } finally {
    saving=false;
    panel.removeAttribute('aria-busy');
    $('close').disabled=false;
  }
}
`;
