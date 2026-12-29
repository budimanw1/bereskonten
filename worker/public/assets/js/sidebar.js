function nav(){
  menu.setAttribute('aria-expanded','false')
  for(const a of all('nav a')){
    const active=a.hash===(location.hash||'#dasbor')
    a.classList.toggle('active',active)
    if(active)a.setAttribute('aria-current','location')
    else a.removeAttribute('aria-current')
  }
}
menu.hidden=false
menu.onclick=()=>menu.setAttribute('aria-expanded',menu.getAttribute('aria-expanded')!=='true')
$('nav').onclick=nav
window.addEventListener('hashchange',nav)
nav()
if(modal.showModal){
  modal.close()
  $('buatLink').onclick=e=>{e.preventDefault();nav();modal.showModal()}
  $('close').onclick=e=>{e.preventDefault();modal.close()}
  if(location.hash==='#buat'){history.replaceState(null,'','#dasbor');modal.showModal()}
}
