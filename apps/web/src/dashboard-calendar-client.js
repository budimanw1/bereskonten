export const calendarClient = String.raw`
(() => {
  const $ = id => document.getElementById('cal-'+id);
  const root = $('grid').closest('.bk-calendar');
  const source = JSON.parse($('source').textContent);
  const cache = new Map([[source.month,source.events]]);
  const params = new URLSearchParams(location.search);
  const today = () => new Date(Date.now()+7*3600000).toISOString().slice(0,10);
  const date = day => new Date(day+'T00:00:00Z');
  const iso = d => d.toISOString().slice(0,10);
  const add = (day,n) => iso(new Date(date(day).getTime()+86400000*n));
  const monday = day => add(day,-((date(day).getUTCDay()+6)%7));
  const fmt = (day,options) => date(day).toLocaleDateString('id-ID',{...options,timeZone:'UTC'});
  const label = day => fmt(day,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const node = (tag,text,cls) => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  let view = params.get('view')==='week'?'week':'month';
  let anchor = params.get('day') || today();
  if (anchor.slice(0,7)!==source.month || !/^\d{4}-\d\d-\d\d$/.test(anchor) ||
      !Number.isFinite(date(anchor).getTime()) || iso(date(anchor))!==anchor) anchor=source.month+'-01';
  const account = $('account'), platform = $('platform');
  function restore(select,key) {
    if ([...select.options].some(o=>o.value===params.get(key))) select.value=params.get(key);
  }
  restore(platform,'platform');
  restore(account,'account');
  function filterOptions() {
    for (const option of account.options) {
      option.disabled = option.hidden = Boolean(option.value && platform.value && option.dataset.platform!==platform.value);
      if (option.hidden && option.selected) account.value='';
    }
  }
  function calendarURL(month) {
    const url = new URL(location.href);
    url.search='';
    url.hash='';
    if (params.get('workspace_id')) url.searchParams.set('workspace_id',params.get('workspace_id'));
    url.searchParams.set('month',month);
    return url;
  }
  async function load(month) {
    if (cache.has(month)) return cache.get(month);
    const response = await fetch(calendarURL(month),{credentials:'same-origin'});
    if (!response.ok || response.redirected) throw Error();
    const html = await response.text();
    const start = '<script type="application/json" id="cal-source">';
    const pos = html.indexOf(start);
    if (pos<0) throw Error();
    const json = html.slice(pos+start.length).split('<'+'/script>')[0];
    const result = JSON.parse(json);
    if (result.month!==month || !Array.isArray(result.events)) throw Error();
    cache.set(month,result.events);
    return result.events;
  }
  function show(dialog) {
    const opener=document.activeElement;
    dialog.showModal();
    dialog.scrollTop=0;
    dialog.addEventListener('close',()=>opener?.focus({preventScroll:true}),{once:true});
  }
  function compose(day) {
    const dialog=$('compose'), form=dialog.querySelector('form');
    $('compose-title').textContent='Buat post · '+label(day);
    if (form) {
      const input=form.elements.scheduled_at;
      const now=new Date(Date.now()+7*3600000);
      input.min=new Date(now.getTime()+60000).toISOString().slice(0,16);
      input.value=day+'T09:00';
      if (day===today() && input.value<input.min && input.min.startsWith(day)) input.value=input.min;
      input.oninput=()=>{
        $('date-note').hidden=!!input.value && input.value>=input.min;
        if (input.value) $('compose-title').textContent='Buat post · '+label(input.value.slice(0,10));
      };
      $('date-note').hidden=input.value>=input.min;
      form.elements.destination_id.value=account.value;
    }
    show(dialog);
  }
  for (const dialog of root.querySelectorAll('dialog')) {
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{
      if(e.target!==dialog) return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close();
    });
  }
  function dayButton(day,compact) {
    const btn=node('button',compact?String(Number(day.slice(-2))):label(day),'cal-day');
    btn.type='button';
    btn.setAttribute('aria-label','Buat post pada '+label(day));
    btn.setAttribute('aria-haspopup','dialog');
    if(day===today()) btn.setAttribute('aria-current','date');
    btn.onclick=()=>compose(day);
    return btn;
  }
  let version=0;
  async function render() {
    const ticket=++version;
    filterOptions();
    const week=view==='week', month=anchor.slice(0,7);
    const first=week?monday(anchor):month+'-01';
    const end=week?add(first,6):iso(new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)));
    const url=calendarURL(month);
    for(const [key,value] of Object.entries({day:anchor,view,account:account.value,platform:platform.value}))
      if(value) url.searchParams.set(key,value);
    history.replaceState(history.state,'',url);
    root.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
    const short={day:'numeric',month:'short',year:'numeric'};
    $('title').textContent=week?fmt(first,short)+' – '+fmt(end,short):fmt(first,{month:'long',year:'numeric'});
    $('grid').setAttribute('aria-busy','true');
    $('grid').replaceChildren();
    $('agenda').replaceChildren();
    $('agenda').hidden=true;
    if (document.activeElement===$('retry')) $('title').focus({preventScroll:true});
    $('retry').hidden=true;
    $('summary').textContent='Memuat kalender…';
    let events;
    try {
      const months=[...new Set([first.slice(0,7),end.slice(0,7)])];
      events=(await Promise.all(months.map(load))).flat();
    } catch {
      if(ticket!==version) return;
      $('grid').removeAttribute('aria-busy');
      $('summary').textContent='Kalender gagal dimuat. Periksa koneksi dan sesi kamu.';
      $('retry').hidden=false;
      return;
    }
    if(ticket!==version) return;
    $('grid').removeAttribute('aria-busy');
    const allowed=new Set([...account.options].filter(o=>!o.hidden && (!account.value||o.value===account.value)).map(o=>o.value));
    const filtered=events.filter(e=>e.date>=first && e.date<=end &&
      ((!account.value&&!platform.value)||e.ids.some(id=>allowed.has(id))));
    $('summary').textContent=(filtered.length?filtered.length+' post':platform.value||account.value?'Tidak ada post yang cocok. Atur ulang filter untuk melihat semua akun':'Belum ada post di periode ini')+' · WIB · Pilih tanggal untuk membuat post.';
    const grid=$('grid'), agenda=$('agenda');
    grid.className=week?'cal-week':'cal-month';
    for(const name of ['Sen','Sel','Rab','Kam','Jum','Sab','Min']) grid.append(node('b',name));
    // Fill complete Monday–Sunday rows without implying availability outside the loaded range.
    const startCell=week?first:monday(first);
    const endCell=week?end:add(monday(end),6);
    agenda.append(node('h2','Agenda','bk-heading'));
    for(let day=startCell;day<=endCell;day=add(day,1)) {
      if(day<first || day>end) {
        const outside=node('div','','cal-cell cal-outside');
        outside.setAttribute('aria-hidden','true');
        outside.append(node('span',String(Number(day.slice(-2)))));
        grid.append(outside);
        continue;
      }
      const rows=filtered.filter(e=>e.date===day);
      const cell=node('div','','cal-cell');
      const button=dayButton(day,true);
      if(day===anchor) {
        cell.classList.add('cal-anchor');
        button.setAttribute('aria-description','Tanggal acuan kalender');
      }
      if(!rows.length) {
        if(!button.hasAttribute('aria-current')) cell.classList.add('cal-vacant');
        button.setAttribute('aria-label','Buat post pada '+label(day)+
          (account.value||platform.value?'. Tidak ada post sesuai filter.':'. Belum ada post.'));
      }
      cell.append(button);
      if(rows.length) {
        const group=node('section','','cal-group');
        group.id='agenda-'+day;
        group.tabIndex=-1;
        group.append(dayButton(day,false));
        const jump=node('a',rows.length+' post','cal-jump');
        jump.href='#'+group.id;
        jump.setAttribute('aria-label','Lihat '+rows.length+' post pada '+label(day));
        cell.append(jump);
        for(const [i,e] of rows.entries()) {
          if(week || i<2) {
            const chip=node('a',(e.time?e.time+' · ':'')+e.text,'cal-chip');
            chip.href=jump.href;
            chip.title=e.text;
            cell.append(chip);
          }
          const item=node('article','');
          item.append(node('strong',(e.time?e.time+' WIB':'Tanpa jadwal')+' · '+e.status),
            node('p',e.text),node('p',e.names.join(', ')||'Akun tidak tersedia','bk-help'));
          group.append(item);
        }
        agenda.append(group);
      }
      grid.append(cell);
    }
    agenda.hidden=!filtered.length;
  }
  function step(n) {
    anchor=view==='week'?add(anchor,n*7):iso(new Date(Date.UTC(date(anchor).getUTCFullYear(),date(anchor).getUTCMonth()+n,1)));
    render();
  }
  $('prev').onclick=()=>step(-1);
  $('next').onclick=()=>step(1);
  $('today').onclick=()=>{anchor=today();render();};
  $('reset').onclick=()=>{account.value=platform.value='';render();};
  $('retry').onclick=account.onchange=platform.onchange=render;
  $('import').onclick=()=>show($('csv'));
  $('new').onclick=()=>compose(anchor<today()?today():anchor);
  root.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;render();});
  render();
})();
`;
