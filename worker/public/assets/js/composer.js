const chosen=()=>all('#accounts input:checked:not(:disabled)')
const field=id=>post.elements.namedItem(id?'caption_'+id:'caption')
const caption=id=>field(id).value.trim()||field('').value.trim()
let current=''
function preview(){
  const box=field(current)
  $('count').textContent=box.value.length+' / '+box.maxLength
  $('copy').textContent=caption(current)||'Teks konten akan muncul di sini.'
  $('target').textContent=chosen().filter(a=>!current||current===a.value).map(a=>field(a.value).labels[0].textContent+' '+a.labels[0].querySelector('small').textContent).join(' · ')||'Pilih akun'
}
function tab(id){
  current=id
  for(const box of all('#texts textarea')){
    box.parentElement.hidden=box!==field(id)
    box.labels[0].className='sr'
  }
  for(const b of $('tabs').children)b.setAttribute('aria-pressed',b.value===id)
  preview()
}
function accounts(){
  const tabs=$('tabs')
  tabs.hidden=false
  tabs.replaceChildren()
  for(const id of ['',...chosen().map(a=>a.value)]){
    const b=el('button',id?field(id).labels[0].textContent:'Semua')
    b.type='button'
    b.value=id
    b.onclick=()=>tab(id)
    tabs.append(b)
  }
  tab('')
}
$('accounts').onchange=accounts
$('texts').oninput=preview
field('').required=false
accounts()
const url=$('url'),photo=$('photo'),blank=photo.firstElementChild
let timer,version=0
url.oninput=()=>{
  const v=++version
  clearTimeout(timer)
  photo.replaceChildren(blank)
  $('load').textContent=url.value&&!url.validity.valid?'Gunakan URL HTTPS berakhiran .jpg atau .jpeg.':''
  if(!url.validity.valid)return
  timer=setTimeout(()=>{
    const img=new Image()
    img.referrerPolicy='no-referrer'
    img.alt='Pratinjau foto unggahan'
    $('load').textContent='Memuat foto…'
    img.onload=()=>{if(v===version){photo.replaceChildren(img);$('load').textContent=''}}
    img.onerror=()=>{if(v===version)$('load').textContent='Foto tidak bisa dimuat. Periksa akses tautan.'}
    img.src=url.value
  },350)
}
const wib=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,16)
post.onsubmit=e=>{
  const action=e.submitter?.value||'jadwal',list=chosen(),at=$('at').value
  let msg=''
  if(!list.length)msg='Pilih setidaknya satu akun terhubung.'
  else if(list.some(a=>!caption(a.value)))msg='Lengkapi teks untuk setiap akun atau isi tab Semua.'
  else if(action!=='draf'&&$('privacy').value==='SELF_ONLY'&&list.some(a=>a.value!=='tt'))msg='Hanya saya berlaku untuk TikTok saja. Pisahkan unggahan akun lain.'
  else if(action==='jadwal'&&at<=wib())msg='Pilih tanggal dan jam setelah waktu sekarang dalam WIB.'
  $('error').textContent=msg
  if(msg||demo)e.preventDefault()
  if(!msg&&demo)simulate(action,list,at)
}
