function filterRows(){
  let count=0
  for(const r of $('rows').rows){
    r.hidden=!!filter.value && r.dataset.status!==filter.value.toLowerCase()
    if(!r.hidden)count++
  }
  $('empty').hidden=count>0
}
if(!new URLSearchParams(location.search).has('status')){
  $('filters').onsubmit=e=>{e.preventDefault();filterRows()}
  $('filters').querySelector('button').hidden=true
  filter.onchange=filterRows
}
filterRows()
