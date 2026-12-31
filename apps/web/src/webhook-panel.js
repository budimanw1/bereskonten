export const webhookPanel = `
<div class="bk-ui bk-stack" id="hook-panel">
  <p>Kelola URL penerima untuk pemilik kunci API. Pendaftaran URL tidak memastikan peristiwa sudah terkirim.</p>
  <form class="bk-stack" id="hook-form" autocomplete="off">
    <label class="bk-field">Kunci API BeresKonten
      <input class="bk-input" id="hook-key" type="password" autocomplete="off" required aria-describedby="hook-help">
    </label>
    <small id="hook-help">Gunakan izin baca untuk daftar dan izin tulis untuk perubahan. Masukkan kembali kunci setiap kali melakukan tindakan. <a href="/dashboard/api-key">Kelola kunci API</a></small>
    <div class="bk-row"><button type="submit" class="bk-button" value="list" formnovalidate>Muat daftar</button>
      <a href="/docs/api/webhook">Panduan webhook</a></div>
    <label class="bk-field">URL tujuan untuk pendaftaran
      <input class="bk-input" id="hook-url" type="url" autocomplete="off" spellcheck="false" placeholder="https://contoh.id/peristiwa" aria-describedby="hook-url-help">
    </label>
    <small id="hook-url-help">Gunakan alamat HTTPS publik milikmu. Jangan masukkan kata sandi atau kunci API.</small>
    <div class="bk-row"><button type="submit" class="bk-button bk-button--primary" value="add">Daftarkan URL</button></div>
  </form>
  <p role="status" tabindex="-1" id="hook-status">Muat daftar untuk melihat URL yang terdaftar.</p>
  <ul class="bk-stack" id="hook-list" aria-label="Tujuan webhook" hidden></ul>
  <noscript>Aktifkan JavaScript untuk mengelola webhook.</noscript>
</div>
<style>
#hook-panel{max-width:42rem;overflow-wrap:anywhere}
#hook-panel :is(form,label,input,li){min-width:0;max-width:100%}
#hook-panel input{font-size:1rem}
#hook-list{padding:0;list-style:none}
#hook-list li{border-top:1px solid var(--color-bk-line);padding-top:1rem;justify-content:space-between}
#hook-list span{flex:1 1 16rem;min-width:0}
#hook-list button{color:var(--color-bk-danger)}
#hook-panel [hidden]{display:none!important}
</style>
<script>
(() => {
  const get=id=>document.getElementById('hook-'+id);
  const form=get('form'), key=get('key'), url=get('url'), status=get('status'), list=get('list');
  const endpoint='/v1/webhooks';
  let pending=false;
  function report(message) {
    status.textContent=message;
    status.focus();
  }
  function render(rows) {
    list.replaceChildren();
    list.hidden=!rows.length;
    for (const [i,row] of rows.entries()) {
      const li=document.createElement('li'), label=document.createElement('span');
      li.className='bk-row';
      let host='Alamat tidak tersedia';
      try { host=new URL(row.url).origin; } catch {}
      const ref=String(row.id || '');
      label.textContent=(i+1)+'. '+host+' · ID '+(ref || 'tidak tersedia');
      li.append(label);
      if (ref) {
        const remove=document.createElement('button');
        remove.type='button';
        remove.className='bk-button';
        remove.textContent='Cabut';
        remove.setAttribute('aria-label','Cabut tujuan '+(i+1)+' di '+host);
        remove.onclick=()=>run('remove',ref,host);
        li.append(remove);
      }
      list.append(li);
    }
    report(rows.length?'Daftar dimuat. Jalur dan parameter URL disembunyikan untuk melindungi informasi pribadi.':'Belum ada URL webhook terdaftar untuk kunci ini.');
  }
  async function run(action,id,host) {
    if (pending) return;
    if (!key.value.trim()) {key.value='';key.focus();key.reportValidity();return;}
    if (navigator.onLine===false) return report('Perangkat offline. Sambungkan kembali lalu coba lagi.');
    if (action==='add') {
      let target;
      try {target=new URL(url.value.trim());} catch {}
      if (target?.protocol!=='https:' || target.username || target.password) {
        url.setCustomValidity('Masukkan URL HTTPS tanpa nama pengguna atau kata sandi.');
        url.reportValidity();
        return;
      }
      if (!confirm('Daftarkan '+target.origin+' sebagai penerima webhook untuk akun pemilik kunci ini?')) return;
    }
    if (action==='remove' && !confirm('Cabut webhook '+host+' dengan ID '+id+'? Tujuan ini tidak lagi terdaftar.')) return;
    const token=key.value.trim();
    key.value='';
    pending=true;
    form.setAttribute('aria-busy','true');
    const controls=document.querySelectorAll('#hook-panel button,#hook-panel input');
    controls.forEach(el=>el.disabled=true);
    status.textContent=action==='list'?'Memuat daftar…':'Memproses perubahan…';
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),20000);
    try {
      const res=await fetch(action==='remove'?endpoint+'/'+encodeURIComponent(id):endpoint,{
        method:{list:'GET',add:'POST',remove:'DELETE'}[action],
        mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal,
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:action==='add'?JSON.stringify({url:url.value.trim()}):undefined
      });
      if (!res.ok) {
        const message={400:'Periksa URL HTTPS dan gunakan alamat publik.',401:'Kunci tidak diterima. Periksa kunci API.',403:'Akses ditolak. Periksa pemilik dan izin kunci.',429:'Terlalu banyak permintaan. Tunggu sebentar.'}[res.status];
        if (message) return report(message);
        throw new Error();
      }
      const data=await res.json();
      if (action==='list' && Array.isArray(data.data)) return render(data.data);
      if (action==='add' && data.id) url.value='';
      else if (action!=='remove' || !data.ok) throw new Error();
      list.replaceChildren();
      list.hidden=true;
      const result = data.removed === true ? 'Tujuan dicabut.' :
        data.removed === false ? 'Tujuan tidak ditemukan untuk kunci ini.' : 'Permintaan pencabutan diterima.';
      report((action==='remove'?result:'URL terdaftar.')+' Muat daftar untuk memeriksa hasilnya.');
    } catch {
      report(action==='list'?'Daftar gagal dimuat. Periksa koneksi dan coba lagi.':'Hasil belum terkonfirmasi. Muat daftar sebelum mengulang tindakan.');
    } finally {
      clearTimeout(timeout);
      controls.forEach(el=>el.disabled=false);
      form.removeAttribute('aria-busy');
      pending=false;
    }
  }
  url.oninput=()=>url.setCustomValidity('');
  form.onsubmit=e=>{e.preventDefault();run(e.submitter?.value || 'list');};
  window.addEventListener('pagehide',()=>{key.value='';url.value='';});
})();
</script>`;
