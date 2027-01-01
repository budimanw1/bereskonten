export const webhookPanel = `
<div class="bk-ui bk-stack" id="hook-panel">
  <p>Tujuan milik akun yang sedang masuk. Pendaftaran alamat tidak membuktikan pengiriman.</p>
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
  <h3>Riwayat perubahan</h3>
  <p>Maksimal 50 perubahan sejak pencatatan aktif. Pilihan langganan peristiwa dan laporan pengiriman belum tersedia.</p>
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
#hook-list button{color:var(--color-bk-danger)}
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
    filter.disabled=true;
  }
  function renderEvents() {
    if (!events) return;
    const rows=events.filter(e=>!filter.value || e.action===filter.value);
    history.replaceChildren(...rows.map(e=>item(date(e.occurred_at)+' · '+(e.action==='registered'?'Didaftarkan':'Dicabut')+' · ID '+e.hook_id.slice(0,8))));
    if (!rows.length) history.append(item(filter.value?'Tidak ada perubahan untuk filter ini.':'Belum ada perubahan tercatat.'));
  }
  function render(data) {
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
      li.append(button);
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
    if (!res.ok) throw {status:res.status};
    return res.json();
  }
  async function run(body) {
    if (pending) return;
    pending=true;
    controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),20000);
    const controls=[field,form.querySelector('button'),get('refresh')];
    controls.forEach(el=>el.disabled=true);
    clear();
    login.hidden=true;
    status.textContent=body?'Menyimpan perubahan…':'Memuat tujuan dan riwayat…';
    let result='';
    try {
      if (body) {
        const saved=await request(body);
        if (body.action==='add' && saved.id) result='URL terdaftar. ';
        else if (typeof saved.removed==='boolean') result=saved.removed?'Tujuan dicabut. ':'Tujuan tidak ditemukan. ';
        else throw new Error();
      }
      const data=await request();
      render(data);
      status.textContent=result+'Daftar diperbarui.';
    } catch (err) {
      login.hidden=err.status!==401;
      const message={400:'Periksa format URL HTTPS publik.',401:'Sesi berakhir. Masuk kembali.',403:'Permintaan ditolak. Muat ulang halaman.',409:'Alamat sudah terdaftar. Muat ulang daftar.',429:'Terlalu banyak permintaan. Tunggu sebentar.'};
      status.textContent=result+(message[err.status] || (body && !result?'Hasil belum pasti. Muat ulang daftar sebelum mengulangi.':'Daftar gagal dimuat. Periksa koneksi lalu muat ulang.'));
    } finally {
      clearTimeout(timer);
      controls.forEach(el=>el.disabled=false);
      pending=false;
      if (body) status.focus();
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
  get('refresh').onclick=()=>run();
  filter.onchange=renderEvents;
  addEventListener('pagehide',()=>{controller?.abort(); field.value=''; clear();});
  addEventListener('pageshow',e=>{if(e.persisted) run();});
  run();
})();
</script>`;
