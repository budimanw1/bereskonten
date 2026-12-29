// Simulasi lokal hanya saat atribut action belum diganti Worker.
function badge(status){
  const b=el('span',status[0].toUpperCase()+status.slice(1))
  b.className='badge '+({draf:'gold',terbit:'green',terjadwal:'blue'})[status]
  return b
}
function schedule(r,opt,at){
  const label=fmt(new Date(at.slice(0,10)),{day:'numeric',month:'short',year:'numeric'})
  const a=el('a',label)
  a.href='#kalender'
  a.dataset.id=opt.value
  a.append(el('small',at.slice(11)))
  r.cells[1].replaceChildren(a)
  opt.dataset.at=at
  opt.text=[r.querySelector('b').textContent,r.querySelector('small').textContent,label,at.slice(11)].join(' · ')
}
function refresh(){
  for(const n of all('[data-total]'))n.textContent=all('#rows tr').filter(r=>r.dataset.status===n.dataset.total).length
  filterRows()
  draw()
}
let seq=6
const sample=demo?$('rows').rows[0].cloneNode(true):null
function simulate(action,list,at){
  for(const a of list){
    const r=sample.cloneNode(true), id=String(++seq)
    const status={draf:'draf',sekarang:'terbit',jadwal:'terjadwal'}[action]
    r.dataset.status=status
    r.querySelector('b').textContent=caption(a.value)
    r.querySelector('small').textContent=field(a.value).labels[0].textContent
    r.querySelector('svg').replaceWith(a.parentElement.querySelector('svg').cloneNode(true))
    r.querySelector('button').value=id
    r.querySelector('button').setAttribute('aria-label','Hapus '+caption(a.value))
    r.cells[2].replaceChildren(badge(status))
    r.cells[1].textContent=status==='draf'?'Belum diatur':wib().replace('T',' ')
    if(status==='terjadwal'){
      const opt=new Option('',id)
      item.add(opt)
      schedule(r,opt,at)
      cursor=new Date(at.slice(0,10))
    }
    $('rows').prepend(r)
  }
  post.reset()
  accounts()
  url.oninput()
  modal.close()
  filter.value=''
  refresh()
  location.hash='antrean'
}
if(demo){
  all('.connect a,.reconnect').forEach(a=>a.onclick=e=>{e.preventDefault();alert('Hubungkan akun melalui Worker setelah OAuth dikonfigurasi.')})
}
