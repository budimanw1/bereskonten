export const webhookPanel = `
<div class="bk-ui bk-stack" id="hook-panel">
  <p>Daftarkan URL, lalu pilih peristiwa dan tambahkan kunci tanda tangan. Tujuan baru tidak menerima data sampai diaktifkan.</p>
  <form id="hook-form" class="bk-stack" method="post" autocomplete="off">
    <label class="bk-field">URL penerima HTTPS
      <input class="bk-input" id="hook-url" type="password" inputmode="url" autocomplete="off"
        required maxlength="2048" spellcheck="false" aria-describedby="hook-help" placeholder="https://contoh.id/…">
    </label>
    <small id="hook-help">Alamat disamarkan. Gunakan alamat publik tanpa kata sandi, kunci API, atau fragmen.</small>
    <div class="bk-row"><button class="bk-button bk-button--primary" disabled>Daftarkan URL</button>
      <a href="/docs/api/webhook">Panduan webhook</a></div>
  </form>
  <p role="status" id="hook-status" tabindex="-1"></p>
  <a hidden href="/login" id="hook-login">Masuk lagi</a>
  <div class="bk-row"><h3>Tujuan terdaftar</h3><button id="hook-refresh" type="button" class="bk-button" disabled>Muat ulang</button></div>
  <ul class="bk-stack" id="hook-list"></ul>
  <h3>Upaya pengiriman</h3>
  <p>50 upaya terbaru. Waktu mengikuti perangkat ini. Hasil HTTP menunjukkan respons penerima, bukan penyelesaian proses di sana.</p>
  <ul id="hook-attempts" aria-label="Riwayat pengiriman webhook"></ul>
  <h3>Riwayat perubahan</h3>
  <p>Maksimal 50 pendaftaran dan pencabutan terakhir.</p>
  <label>Filter riwayat <select class="bk-input" id="hook-filter">
    <option value="">Semua perubahan</option><option value="registered">Pendaftaran</option><option value="revoked">Pencabutan</option>
  </select></label>
  <ul id="hook-history"></ul>
  <noscript>Aktifkan JavaScript untuk mengelola webhook.</noscript>
</div>
<style>
#hook-panel{max-width:42rem;overflow-wrap:anywhere}
#hook-panel :is(label,input,select,li){min-width:0;max-width:100%}
#hook-panel :is(input,select){font-size:1rem}
#hook-panel .bk-row{flex-wrap:wrap}
#hook-panel ul{padding:0;list-style:none}
#hook-panel li{border-top:1px solid var(--color-bk-line);padding-block:.75rem;justify-content:space-between}
#hook-list [data-revoke]{color:var(--color-bk-danger)}
#hook-panel :is(details,fieldset,summary,.bk-row,button){min-width:0;max-width:100%;box-sizing:border-box}
#hook-panel details{flex:1 0 100%;width:100%}
#hook-panel fieldset{display:grid;gap:.25rem;margin:0;padding:.75rem;border:1px solid var(--color-bk-line)}
#hook-panel :is(summary,button,.hook-check,select){min-height:2.75rem;white-space:normal;line-height:1.5}
#hook-panel a{display:inline-flex;min-height:2.75rem;align-items:center}
#hook-panel summary{cursor:pointer;text-decoration:underline;text-underline-offset:.25em}
#hook-panel .hook-check{display:flex;gap:.75rem;align-items:center}
#hook-panel input[type=checkbox]{width:1.25rem;height:1.25rem;min-height:0;flex:none}
#hook-panel :focus-visible{outline:3px solid var(--color-bk-focus,currentColor);outline-offset:3px}
#hook-panel [hidden]{display:none!important}
</style>
<script>
(() => {
  const get = id=>document.getElementById('hook-'+id);
  const form=get('form'), field=get('url'), status=get('status'), filter=get('filter');
  const list=get('list'), history=get('history'), login=get('login');
  let pending=false, events=null, controller;
  const item=text=>{const li=document.createElement('li'); li.textContent=text; return li;};
  const date=value=>Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString('id-ID') : 'Waktu tidak tersedia';
  function clear() {
    events=null;
    list.replaceChildren();
    history.replaceChildren();
    get("attempts").replaceChildren();
    filter.disabled=true;
  }
  function renderEvents() {
    if (!events) return;
    const rows=events.filter(e=>!filter.value || e.action===filter.value);
    history.replaceChildren(...rows.map(e=>item(date(e.occurred_at)+' · '+(e.action==='registered'?'Didaftarkan':'Dicabut')+' · ID '+e.hook_id.slice(0,8))));
    if (!rows.length) history.append(item(filter.value?'Tidak ada perubahan untuk filter ini.':'Belum ada perubahan tercatat.'));
  }
  function settings(row,choices) {
    const details=document.createElement('details');
    const summary=document.createElement('summary');
    summary.textContent='Pilih peristiwa · '+row.id.slice(0,8)+' · '+row.events.length+' dipilih · '+(row.events.length && row.ready?'aktif':'nonaktif');
    const editor=document.createElement('form');
    editor.className='bk-stack';
    editor.method='post';
    const group=document.createElement('fieldset'), legend=document.createElement('legend');
    legend.textContent='Perubahan status post · '+row.id.slice(0,8);
    group.append(legend);
    for (const [value,label] of Object.entries(choices)) {
      const option=document.createElement('label'), checkbox=document.createElement('input');
      option.className='hook-check';
      checkbox.type='checkbox';
      checkbox.value=value;
      checkbox.checked=row.events.includes(value);
      option.append(checkbox,label);
      group.append(option);
    }
    const note=document.createElement('p');
    note.textContent=row.ready?'Gunakan 64 karakter heksadesimal acak (0–9, a–f) yang sama di penerima. Kosongkan semua pilihan untuk berhenti dan menghapus kunci.':'Pengiriman diblokir. Minta pengelola memeriksa izin origin HTTPS dan konfigurasi enkripsi.';
    const label=document.createElement('label'), key=document.createElement('input');
    label.className='bk-field';
    label.textContent=row.events.length?'Kunci tanda tangan baru (kosongkan untuk mempertahankan)':'Kunci tanda tangan (wajib saat mengaktifkan)';
    key.type='password';
    key.autocomplete='new-password';
    key.className='bk-input';
    key.pattern='[a-f0-9]{64}';
    key.title='64 karakter heksadesimal huruf kecil';
    label.append(key);
    const save=document.createElement('button');
    save.type='submit';
    save.className='bk-button';
    save.textContent='Simpan pilihan';
    editor.append(group,note,label,save);
    if (!row.ready) {
      label.hidden=true;
      if (row.events.length) save.textContent='Hentikan pengiriman';
      else save.disabled=true;
      group.disabled=true;
    }
    editor.onsubmit=e=>{
      e.preventDefault();
      if (pending) return;
      const selected=row.ready?Array.from(group.querySelectorAll('input:checked'),c=>c.value):[];
      if (selected.length && !key.value && !row.events.length) {
        key.required=true; key.reportValidity(); return;
      }
      if (!confirm('Simpan pilihan untuk '+row.host+' (ID '+row.id.slice(0,8)+')? Pengiriman yang masih menunggu akan dibatalkan.')) return;
      const secret=key.value;
      key.value='';
      run({action:'events',id:row.id,revision:row.revision,events:selected,secret});
    };
    group.onchange=()=>{key.required=false;};
    details.append(summary,editor);
    return details;
  }
  function render(data) {
    clear();
    const outcomes={delivered:'Diterima',network_error:'Koneksi gagal',timeout:'Waktu habis',http_error:'Respons gagal'};
    const attempts=get('attempts');
    for (const a of data.attempts) {
      const result=(outcomes[a.outcome] || 'Tidak diketahui')+(a.http_status?' · HTTP '+a.http_status:'');
      const retry=a.state==='queued' && a.claims===a.attempt?' · Dijadwalkan ulang '+date(new Date(a.due).toISOString()):'';
      attempts.append(item((data.choices[a.event] || a.event)+' · Tujuan '+a.hook_id.slice(0,8)+' · Event '+a.job_id.slice(0,8)+' · Upaya '+a.attempt+' · '+result+' · '+date(a.started_at)+' – '+date(a.finished_at)+retry));
    }
    if (!data.attempts.length) attempts.append(item('Belum ada upaya pengiriman yang tercatat.'));
    events=data.history;
    filter.disabled=false;
    renderEvents();
    if (!data.data.length) list.append(item('Belum ada tujuan. Daftarkan URL pertama di atas.'));
    for (const row of data.data) {
      const ref=row.host+' · ID '+row.id.slice(0,8);
      const li=item(ref+' · '+date(row.created_at));
      li.className='bk-row';
      const button=document.createElement('button');
      button.type='button';
      button.className='bk-button';
      button.textContent='Cabut';
      button.setAttribute('aria-label','Cabut '+ref);
      button.onclick=()=>{
        if (confirm('Cabut '+ref+'? Untuk menggunakannya lagi, kamu perlu mendaftar ulang.')) run({action:'remove',id:row.id});
      };
      button.dataset.revoke="";
      li.append(button,settings(row,data.choices));
      list.append(li);
    }
  }
  async function request(body) {
    const res=await fetch('/dashboard/integrations/webhooks',{
      method:body?'POST':'GET',credentials:'same-origin',mode:'same-origin',redirect:'error',
      signal:controller.signal,cache:'no-store',
      headers:body?{'content-type':'application/json','x-bk-action':'webhook'}:{},
      body:body?JSON.stringify(body):undefined
    });
    if (!res.ok) throw {status:res.status,code:(await res.json().catch(()=>({}))).error};
    return res.json();
  }
  async function run(body,manual=false) {
    if (pending) return;
    pending=true;
    controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),20000);
    const controls=[field,form.querySelector('button'),get('refresh')];
    controls.forEach(el=>el.disabled=true);
    list.inert=true;
    login.hidden=true;
    status.textContent=body?'Menyimpan perubahan…':'Memuat tujuan dan riwayat…';
    let result='';
    try {
      if (body) {
        const saved=await request(body);
        if (body.action==='events' && saved.ok) result='Pilihan disimpan. ';
        else if (body.action==='add' && saved.id) result='URL terdaftar. ';
        else if (typeof saved.removed==='boolean') result=saved.removed?'Tujuan dicabut. ':'Tujuan tidak ditemukan. ';
        else throw new Error();
      }
      const data=await request();
      render(data);
      status.textContent=result+'Daftar diperbarui.';
    } catch (err) {
      if (result || err.status===401 || err.status===403) clear();
      login.hidden=err.status!==401;
      const message={400:'Periksa format URL HTTPS publik.',401:'Sesi berakhir. Masuk kembali.',403:'Permintaan ditolak. Muat ulang halaman.',409:'Alamat sudah terdaftar. Muat ulang daftar.',429:'Terlalu banyak permintaan. Tunggu sebentar.'};
      const reason={stale:'Pilihan sudah berubah. Muat ulang daftar.',target_not_approved:'Origin atau enkripsi belum disetujui.',invalid_signing_key:'Periksa format kunci tanda tangan.',signing_key_required:'Kunci tanda tangan wajib diisi.',webhook_limit_reached:'Batas tujuan tercapai.'};
      status.textContent=result+(reason[err.code] || message[err.status] || (body && !result?'Hasil belum pasti. Muat ulang daftar sebelum mengulangi.':'Daftar gagal dimuat. Periksa koneksi lalu muat ulang.'));
    } finally {
      clearTimeout(timer);
      list.inert=false;
      controls.forEach(el=>el.disabled=false);
      pending=false;
      if (body || manual) status.focus();
    }
  }
  form.onsubmit=e=>{
    e.preventDefault();
    let url;
    try { url=new URL(field.value.trim()); } catch {}
    if (url?.protocol!=='https:' || url.username || url.password || url.hash) {
      field.setCustomValidity('Masukkan URL HTTPS publik tanpa kredensial atau fragmen.');
      field.reportValidity();
      return;
    }
    if (confirm('Daftarkan alamat ini sebagai tujuan webhook akunmu?')) {
      field.value='';
      run({action:'add',url:url.href});
    }
  };
  field.oninput=()=>field.setCustomValidity('');
  get('refresh').onclick=()=>run(null,true);
  filter.onchange=renderEvents;
  addEventListener('pagehide',()=>{controller?.abort(); field.value=''; clear();});
  addEventListener('pageshow',e=>{if(e.persisted) run();});
  run();
})();
</script>`;
