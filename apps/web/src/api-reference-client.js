// Embedded only on /docs/api-reference. Treat all spec fields as data, never HTML or executable code.
export const referenceClient=String.raw`
(() => {
  'use strict';
  const byId=name=>document.getElementById('ar-'+name);
  const query=byId('query'), group=byId('group'), method=byId('method');
  const list=byId('list'), state=byId('state'), pager=byId('pager');
  const pageSize=12;
  const supported=new Set(['get','put','post','delete','options','head','patch','trace']);
  const array=value=>Array.isArray(value)?value:[];
  const object=value=>!!value && typeof value==='object' && !Array.isArray(value);
  const entries=value=>object(value)?Object.entries(value):[];
  const string=value=>typeof value==='string'?value:'';
  const normalize=value=>value.toLowerCase().replace(/[_./{}-]+/g,' ').trim();
  const make=(tag,value,cls)=>{
    const node=document.createElement(tag);
    if (value!=null) node.textContent=value;
    if (cls) node.className=cls;
    return node;
  };
  const note=text=>make('p',text,'ar-note');
  const code=text=>make('code',text);
  function block(label) {
    const part=make('div',null,'ar-block');
    part.append(make('h3',label));
    return part;
  }
  function disclosure(label) {
    const area=make('details');
    area.append(make('summary',label));
    return area;
  }
  function pre(value,label) {
    const node=make('pre',null,'ar-code');
    node.tabIndex=0;
    node.setAttribute('aria-label',label);
    node.append(code(value));
    return node;
  }
  let doc,operations=[],page=0,loading=false,skipped=0;
  // Only local JSON pointers are supported. Never retrieve referenced URLs.
  function resolve(value) {
    const seen=new Set();
    while (object(value) && typeof value.$ref==='string') {
      const key=value.$ref;
      if (!key.startsWith('#/') || seen.has(key) || seen.size>=16) return null;
      seen.add(key);
      value=doc;
      for (const part of key.slice(2).split('/')) {
        const field=part.replace(/~1/g,'/').replace(/~0/g,'~');
        if (!object(value) || !Object.hasOwn(value,field)) return null;
        value=value[field];
      }
    }
    return value;
  }
  function extract() {
    const rows=[];
    skipped=0;
    for (const [path,item] of entries(doc.paths)) {
      if (!path.startsWith('/')) continue;
      const route=resolve(item);
      if (!object(route)) { skipped++; continue; }
      for (const [key,op] of entries(route)) {
        if (!supported.has(key)) continue;
        if (!object(op)) { skipped++; continue; }
        const verb=key.toUpperCase();
        const tags=array(op.tags).filter(t=>typeof t==='string' && t.trim());
        if (!tags.length) tags.push('Tanpa kelompok');
        const title=string(op.summary)||string(op.operationId)||path;
        const params=new Map();
        for (const source of [...array(route.parameters),...array(op.parameters)]) {
          const param=resolve(source);
          if (param?.name && param.in) params.set(param.in+':'+param.name,param);
          else params.set(params.size,null);
        }
        const body=resolve(op.requestBody);
        const fields=entries(body?.content).flatMap(([,media])=>entries(resolve(media?.schema)?.properties).map(([name])=>name));
        const terms=normalize([path,verb,title,string(op.operationId),string(op.description),
          ...tags,...Array.from(params.values(),p=>p?.name),...fields,...entries(op.responses).map(([status])=>status)].join(' '));
        rows.push({path,verb,tags,title,op,params,body,terms,anchor:'op-'+key+'-'+encodeURIComponent(path)});
      }
    }
    return rows;
  }

  function facts(schema) {
    if (!object(schema)) return 'Skema tidak tersedia';
    const parts=[];
    if (schema.type) parts.push([].concat(schema.type).join(' atau '));
    if (schema.format) parts.push(schema.format);
    for (const [field,label] of Object.entries({minLength:'Panjang minimum',maxLength:'Panjang maksimum',
      minimum:'Minimum',maximum:'Maksimum',minItems:'Item minimum',maxItems:'Item maksimum',
      minProperties:'Properti minimum',maxProperties:'Properti maksimum',pattern:'Pola',default:'Bawaan'})) {
      if (Object.hasOwn(schema,field)) parts.push(label+' '+JSON.stringify(schema[field]));
    }
    if (Array.isArray(schema.enum)) parts.push('Pilihan '+schema.enum.map(v=>JSON.stringify(v)).join(', '));
    if (schema.additionalProperties===false) parts.push('Tanpa properti tambahan');
    if (schema.additionalProperties===true) parts.push('Properti tambahan diizinkan');
    return parts.join(' · ')||'Tipe belum dirinci';
  }
  function describe(parent,source,level=0) {
    const schema=resolve(source);
    if (!object(schema)) {
      parent.append(note('Skema tidak dirinci atau referensinya belum dapat dibaca.'));
      return;
    }
    parent.append(note(facts(schema)));
    if (schema.description) parent.append(make('p',string(schema.description)));
    if (level>=6) { parent.append(note('Lihat struktur lanjutan di OpenAPI JSON.')); return; }
    if (schema.items) {
      const items=disclosure('Skema setiap item');
      describe(items,schema.items,level+1);
      parent.append(items);
    }
    const properties=entries(schema.properties);
    if (schema.type==='object' && !properties.length) parent.append(note('Nama dan aturan field belum dirinci di spesifikasi.'));
    if (properties.length) {
      const dl=make('dl');
      for (const [name,field] of properties) {
        const row=make('div'), dt=make('dt'), dd=make('dd');
        dt.append(code(name),array(schema.required).includes(name)?' · Wajib':' · Opsional');
        describe(dd,field,level+1);
        row.append(dt,dd);
        dl.append(row);
      }
      parent.append(dl);
    }
    if (!level) {
      const raw=disclosure('Lihat skema JSON');
      raw.append(pre(JSON.stringify(schema,null,2),'Skema JSON'));
      parent.append(raw);
    }
  }

  function parameters(row) {
    const part=block('Parameter');
    if (!row.params.size) part.append(note('Tidak ada parameter yang dicantumkan untuk operasi ini.'));
    const dl=make('dl');
    for (const param of row.params.values()) {
      if (!param) { part.append(note('Satu parameter belum dapat dibaca.')); continue; }
      const line=make('div'), dt=make('dt'), dd=make('dd');
      dt.append(code(param.name),' · '+param.in+' · '+(param.required || param.in==='path'?'Wajib':'Opsional'));
      if (param.description) dd.append(make('p',string(param.description)));
      describe(dd,param.schema,1);
      line.append(dt,dd);
      dl.append(line);
    }
    if (dl.childElementCount) part.append(dl);
    return part;
  }

  function security(row) {
    const rules=row.op.security??doc.security;
    if (!Array.isArray(rules) || !rules.length) return {label:'Tanpa autentikasi menurut spesifikasi',bearer:false};
    let bearer=false;
    const choices=rules.map(rule=>entries(rule).map(([name,scopes])=>{
      const scheme=resolve(doc.components?.securitySchemes?.[name]);
      const http=scheme?.type==='http' && string(scheme.scheme).toLowerCase()==='bearer';
      if (http) bearer=true;
      return (http?'Bearer':name)+(array(scopes).length?' ('+scopes.join(', ')+')':'');
    }).join(' + ')||'Tanpa autentikasi');
    return {label:choices.join(' atau '),bearer};
  }

  // Pin the target to the HTTPS documentation origin. Shell arguments from the contract
  // are allowlisted. Never interpolate an arbitrary server URL, example value or secret.
  function curl(row,type,media,auth) {
    if (location.protocol!=='https:' || !/^\/v1\/[A-Za-z0-9_./{}~-]+$/.test(row.path) ||
        row.path.includes('..') || (type && !/^[\w.+-]+\/[\w.+-]+$/.test(type))) {
      return note('Contoh cURL tidak tersedia untuk alamat atau format ini.');
    }
    const args=['curl --disable --globoff --request '+row.verb+" '"+location.origin+row.path+"'"];
    if (auth.bearer) args.push("--header 'Authorization: Bearer <API_KEY>'");
    if (type==='multipart/form-data') {
      const schema=resolve(media?.schema);
      for (const [name,field] of entries(schema?.properties)) {
        if (array(schema.required).includes(name) && /^\w+$/.test(name)) {
          args.push("--form '"+name+'='+(resolve(field)?.format==='binary'?'@<BERKAS>':'<NILAI>')+"'");
        }
      }
    } else if (type) {
      args.push("--header 'Content-Type: "+type+"'");
      args.push(type==='application/json'?"--data-binary '@<BERKAS_JSON>'":"--data-binary '@<BERKAS>'");
    }
    const sample=make('div',null,'sample'), head=make('div'), copy=make('button','Salin cURL');
    copy.type='button';
    copy.dataset.copy='';
    copy.setAttribute('aria-label','Salin cURL '+row.verb+' '+row.path+(type?' '+type:''));
    head.append(make('span','cURL'),copy);
    const feedback=make('span');
    feedback.setAttribute('role','status');
    sample.append(head,pre(args.join(' \\\n  '),'Contoh cURL '+row.verb+' '+row.path),feedback);
    return sample;
  }
  function request(row,auth) {
    const part=block('Permintaan dan contoh cURL');
    if (!['GET','HEAD','OPTIONS'].includes(row.verb)) {
      part.append(make('p','Jika dijalankan di terminal, perintah ini dapat mengubah data. Pastikan tujuan dan isinya benar.','ar-warning'));
    }
    part.append(note('Ganti penanda sesuai kebutuhan di terminal. Gunakan ID yang sudah dikodekan untuk URL. Tanda @ menunjuk berkas lokal. Jangan tempel kunci API di halaman ini.'));
    if (auth.bearer) part.append(note('Gunakan pengelola rahasia di lingkunganmu agar kunci tidak tercatat dalam riwayat terminal.'));
    const types=entries(row.body?.content);
    if (!types.length) {
      part.append(note(row.op.requestBody?'Format isi permintaan tidak dapat dibaca.':'Isi permintaan tidak dicantumkan.'),curl(row,null,null,auth));
      return part;
    }
    part.append(note(row.body.required?'Isi permintaan wajib.':'Isi permintaan opsional.'));
    if (row.body.description) part.append(make('p',row.body.description));
    for (const [type,media] of types) {
      const box=make('div');
      box.append(make('h4',type));
      describe(box,media?.schema);
      box.append(curl(row,type,media,auth));
      part.append(box);
    }
    return part;
  }
  function responses(row) {
    const part=block('Respons dan error');
    for (const [status,definition] of entries(row.op.responses)) {
      const res=resolve(definition);
      const box=disclosure(status+' · '+(string(res?.description)||'Deskripsi belum tersedia'));
      if (/^[45]/.test(status)) box.firstChild.className='ar-error';
      const types=entries(res?.content);
      if (!types.length) box.append(note('Skema respons belum dirinci.'));
      for (const [type,media] of types) {
        box.append(make('h4',type));
        describe(box,media?.schema);
      }
      part.append(box);
    }
    if (!entries(row.op.responses).length) part.append(note('Respons belum dirinci di spesifikasi.'));
    return part;
  }

  function operation(row) {
    const item=make('li'), box=make('details',null,'ar-op'), summary=make('summary');
    box.id=row.anchor;
    const badge=make('span',row.verb,'ar-method');
    badge.dataset.method=row.verb;
    const label=make('span',null,'ar-label');
    label.append(code(row.path),make('span',row.title));
    summary.append(badge,label,make('span',row.tags.join(' · '),'ar-group ar-note'));
    box.append(summary);
    box.addEventListener('toggle',()=>{
      if (!box.isConnected) return;
      if (!box.open) {
        if (location.hash==='#'+row.anchor) history.replaceState(null,'',location.pathname+location.search);
        return;
      }
      if (box.childElementCount>1) return;
      const body=make('div',null,'ar-body');
      try {
        const auth=security(row);
        const intro=make('div',null,'ar-line ar-block');
        const link=make('a','Tautan operasi');
        link.href='#'+row.anchor;
        link.setAttribute('aria-label','Tautan operasi '+row.verb+' '+row.path);
        intro.append(code(string(row.op.operationId)||row.verb+' '+row.path),link);
        body.append(intro,make('p','Autentikasi · '+auth.label));
        if (row.op.deprecated) body.append(make('p','Operasi ini ditandai usang di OpenAPI.','ar-warning'));
        if (row.op.description) body.append(make('p',string(row.op.description)));
        body.append(parameters(row),request(row,auth),responses(row));
        const back=make('button','Tutup detail');
        back.type='button';
        back.onclick=()=>{ box.open=false; summary.focus(); };
        body.append(back);
      } catch {
        body.append(note('Detail belum dapat dibaca. Buka OpenAPI JSON untuk memeriksa operasi ini.'));
      }
      box.append(body);
    });
    item.append(box);
    return item;
  }
  function reset() {
    query.value=group.value=method.value='';
    page=0;
  }
  function render() {
    const parts=normalize(query.value).split(/\s+/).filter(Boolean);
    const rows=operations.filter(row=>(!group.value||row.tags.includes(group.value)) &&
      (!method.value||method.value===row.verb) && parts.every(word=>row.terms.includes(word)));
    const pages=Math.ceil(rows.length/pageSize);
    page=Math.min(page,Math.max(0,pages-1));
    const start=page*pageSize, end=Math.min(start+pageSize,rows.length);
    byId('reset').hidden=!(group.value||method.value||query.value);
    list.replaceChildren(...rows.slice(start,end).map(operation));
    state.textContent=rows.length?'Menampilkan '+(start+1)+'–'+end+' dari '+rows.length+' operasi':
      'Tidak ada operasi yang cocok. Ubah pencarian atau atur ulang filter.';
    pager.hidden=pages<=1;
    byId('prev').disabled=page===0;
    byId('next').disabled=page+1>=pages;
    byId('page').textContent='Halaman '+(page+1)+' dari '+pages;
  }
  function change(next=0) {
    if (location.hash.startsWith('#op-')) history.replaceState(null,'',location.pathname+location.search);
    page=next;
    render();
  }
  function followHash() {
    if (!operations.length || !location.hash.startsWith('#op-')) return;
    const i=operations.findIndex(row=>'#'+row.anchor===location.hash);
    if (i<0) {
      state.textContent='Tautan operasi tidak ditemukan di versi ini. Cari berdasarkan nama atau path.';
      return;
    }
    if (!document.getElementById(operations[i].anchor)) {
      reset();
      page=Math.floor(i/pageSize);
      render();
    }
    const target=document.getElementById(operations[i].anchor);
    target.open=true;
    target.firstChild.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  }
  function options(select,values) {
    select.length=1;
    for (const value of [...new Set(values)].sort((a,b)=>a.localeCompare(b,'id'))) {
      select.add(new Option(value,value));
    }
  }
  function problem(title,hint) {
    state.textContent=title;
    byId('message').hidden=false;
    byId('help').textContent=hint;
  }
  async function load() {
    if (loading) return;
    loading=true;
    const retry=byId('retry');
    if (!byId('message').hidden) state.focus();
    retry.disabled=true;
    byId('message').hidden=true;
    byId('version').textContent='';
    byId('contract').hidden=true;
    state.textContent='Memuat spesifikasi API…';
    list.setAttribute('aria-busy','true');
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),15000);
    try {
      const res=await fetch('/v1/openapi.json',{method:'GET',credentials:'omit',mode:'same-origin',
        cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{Accept:'application/json'},signal:controller.signal});
      if (!res.ok) {
        problem('Spesifikasi belum dapat dimuat · HTTP '+res.status,'Coba muat ulang sebentar lagi.');
        return;
      }
      doc=await res.json();
      if (!string(doc?.openapi).startsWith('3.') || !object(doc.paths)) throw new SyntaxError();
      operations=extract();
      const info=['OpenAPI '+doc.openapi];
      if (string(doc.info?.version)) info.push('API versi '+doc.info.version);
      info.push(operations.length+' operasi');
      if (skipped) info.push(skipped+' entri tidak terbaca');
      byId('version').textContent=info.join(' · ');
      const description=string(doc.info?.description);
      byId('description').textContent=description;
      byId('contract').hidden=!description;
      if (!operations.length) {
        problem('Belum ada operasi yang dapat ditampilkan.','Periksa dokumen JSON atau muat ulang jika spesifikasi telah diperbarui.');
        return;
      }
      options(group,operations.flatMap(row=>row.tags));
      options(method,operations.map(row=>row.verb));
      byId('filters').hidden=false;
      reset();
      render();
      followHash();
    } catch (err) {
      const title=navigator.onLine===false?'Koneksi internet terputus.':controller.signal.aborted?
        'Waktu pemuatan habis.':err instanceof SyntaxError?'Format spesifikasi tidak dapat dibaca.':'Spesifikasi gagal dimuat.';
      problem(title,'Periksa koneksi lalu muat ulang, atau buka OpenAPI JSON di atas.');
    } finally {
      clearTimeout(timer);
      loading=false;
      list.setAttribute('aria-busy','false');
      retry.disabled=false;
    }
  }
  byId('interactive').hidden=false;
  byId('retry').onclick=load;
  query.oninput=()=>change();
  method.onchange=group.onchange=()=>change();
  byId('reset').onclick=()=>{reset(); change(); query.focus();};
  byId('prev').onclick=()=>{change(page-1);state.focus();};
  byId('next').onclick=()=>{change(page+1);state.focus();};
  window.addEventListener('hashchange',followHash);
  load();
})();
`;
