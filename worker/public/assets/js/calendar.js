const cal=$('cal'), item=$('item'), newAt=$('newAt'), today=$('hari').dateTime
const iso=d=>d.toISOString().slice(0,10)
const fmt=(d,opts)=>d.toLocaleDateString('id-ID',{timeZone:'UTC',...opts})
let cursor=new Date(today),weekly=false,drag=''
function move(n){
  if(weekly)cursor.setUTCDate(cursor.getUTCDate()+7*n)
  else cursor.setUTCMonth(cursor.getUTCMonth()+n,1)
  draw()
}
function pick(id,day){
  newAt.setCustomValidity('')
  item.value=id
  const at=item.selectedOptions[0]?.dataset.at
  newAt.value=at?(day||at.slice(0,10))+at.slice(10):''
  if(at)newAt.focus()
}
function draw(){
  const first=new Date(cursor)
  if(!weekly)first.setUTCDate(1)
  first.setUTCDate(first.getUTCDate()-(first.getUTCDay()+6)%7)
  const end=new Date(first)
  if(weekly)end.setUTCDate(first.getUTCDate()+6)
  else end.setUTCFullYear(cursor.getUTCFullYear(),cursor.getUTCMonth()+1,0)
  const short={day:'numeric',month:'short'}
  $('period').textContent=weekly?fmt(first,short)+' – '+fmt(end,{...short,year:'numeric'}):fmt(cursor,{month:'long',year:'numeric'})
  $('week').setAttribute('aria-pressed',weekly)
  $('month').setAttribute('aria-pressed',!weekly)
  cal.replaceChildren()
  for(const name of ['Sen','Sel','Rab','Kam','Jum','Sab','Min'])cal.append(el('b',name))
  for(let d=new Date(first);d<=end||d.getUTCDay()!==1;d.setUTCDate(d.getUTCDate()+1)){
    const key=iso(d), cell=el('div',''), time=el('time',d.getUTCDate())
    cell.className='day'+(!weekly&&d.getUTCMonth()!==cursor.getUTCMonth()?' out':'')
    time.dateTime=key
    if(key===today)time.setAttribute('aria-current','date')
    cell.append(time)
    for(const opt of item.options){
      if(!opt.dataset.at?.startsWith(key))continue
      const b=el('button',opt.dataset.at.slice(11,16))
      b.className='event'
      b.append(el('span',opt.text.split(' · ')[0]))
      b.title=opt.text
      b.setAttribute('aria-label',b.textContent+' · Ubah jadwal · '+opt.text)
      b.draggable=true
      b.ondragstart=e=>{drag=opt.value;e.dataTransfer.setData('text/plain',drag)}
      b.ondragend=()=>{drag='';all('.drop').forEach(n=>n.classList.remove('drop'))}
      b.onclick=()=>pick(opt.value)
      cell.append(b)
    }
    cell.ondragover=e=>{if(drag){e.preventDefault();cell.classList.add('drop')}}
    cell.ondragleave=()=>cell.classList.remove('drop')
    cell.ondrop=e=>{e.preventDefault();if(drag)pick(drag,key)}
    cal.append(cell)
  }
}
$('tools').hidden=cal.hidden=false
$('hint').textContent='Seret konten ke tanggal lain atau pilih konten untuk mengedit. Tekan Simpan jadwal untuk menerapkan perubahan.'
$('prev').onclick=()=>move(-1)
$('next').onclick=()=>move(1)
$('now').onclick=()=>{cursor=new Date(today);draw()}
$('week').onclick=()=>{weekly=true;draw()}
$('month').onclick=()=>{weekly=false;draw()}
item.onchange=()=>pick(item.value)
$('rows').onclick=e=>{
  const link=e.target.closest('[data-id]')
  if(link)setTimeout(()=>pick(link.dataset.id),0)
}
draw()
$('queue').onsubmit=e=>{
  const b=e.submitter
  if(!b)return e.preventDefault()
  if(b.name==='hapus'){
    if(!confirm('Hapus dari antrean? Konten yang sudah tayang tetap ada di platform.'))return e.preventDefault()
    $('queue').elements.confirmed.value='1'
  }
  if(!demo)return
  e.preventDefault()
  const r=b.closest('tr')
  if(b.name==='hapus'){
    Array.from(item.options).find(o=>o.value===b.value)?.remove()
    r.remove()
  }else{
    r.cells[1].textContent=wib().replace('T',' ')
    r.dataset.status='terbit'
    r.cells[2].replaceChildren(badge('terbit'))
    r.querySelector('small').textContent='Instagram'
  }
  refresh()
}
$('ubah').onsubmit=e=>{
  if(newAt.value<=wib()){
    e.preventDefault()
    newAt.setCustomValidity('Jadwal baru harus setelah waktu sekarang dalam WIB.')
    newAt.reportValidity()
    return
  }
  if(!demo)return
  e.preventDefault()
  const opt=item.selectedOptions[0]
  const row=all('#rows tr').find(r=>r.querySelector('[data-id]')?.dataset.id===item.value)
  schedule(row,opt,newAt.value)
  cursor=new Date(newAt.value.slice(0,10))
  refresh()
  $('hint').textContent='Jadwal simulasi diperbarui sampai halaman dimuat ulang.'
}
newAt.oninput=()=>newAt.setCustomValidity('')
