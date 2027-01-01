export const billingClient = `
(() => {
  const get = id => document.getElementById('bi-'+id);
  const order = get('order'), code = get('code'), dialog = get('dialog');
  const invoices = '/v1/billing/invoices';
  const statuses = {pending:'Menunggu pembayaran',paid:'Lunas',expired:'Kedaluwarsa',cancelled:'Dibatalkan'};
  const money = n => Number.isSafeInteger(n) ? 'Rp'+n.toLocaleString('id-ID') : '—';
  const date = d => Number.isFinite(Date.parse(d)) ? new Date(d).toLocaleString('id-ID',{
    timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'
  })+' WIB' : '—';
  const planName = id => id ? id.charAt(0).toUpperCase()+id.slice(1) : '—';
  const description = row => planName(row.plan)+' · '+row.months+' bulan';
  function element(tag,text,cls) {
    const node = document.createElement(tag);
    if (text!=null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function line(label,value) {
    const row = element('div',null,'bi-row');
    row.append(element('dt',label),element('dd',value));
    return row;
  }
  function badge(status) {
    const tag = element('span',statuses[status] || 'Status belum tersedia','bi-status');
    tag.dataset.status = status;
    return tag;
  }
  async function request(url,body) {
    const res = await fetch(url,{
      signal:AbortSignal.timeout(25000),
      method:body?'POST':'GET',mode:'same-origin',credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},
      body:body?JSON.stringify(body):undefined
    });
    const result = await res.json();
    if (!res.ok || !result?.data) {
      const err = result?.error;
      const message = err?.code==='qris_listener_not_configured' ? 'Konfirmasi QRIS belum aktif. Invoice tidak dibuat.' :
        res.status===401?'Sesi berakhir. Masuk kembali untuk melanjutkan.' :
        res.status===403?'Akses ditolak. Periksa izin akun dan muat ulang halaman.' :
        res.status===429?'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.' :
        res.status<500 && err?.message;
      throw Object.assign(new Error(),{publicMessage:message});
    }
    return result;
  }

  // The session model contains trial dates only. Read the same effective plan as Accounts.
  let planRequest = 0;
  async function currentPlan() {
    const ticket = ++planRequest;
    get('current').textContent = 'Memuat paket…';
    get('usage').textContent = '';
    try {
      const res = await fetch('/dashboard/accounts?limit=1',{cache:'no-store',mode:'same-origin',redirect:'error'});
      if (!res.ok) throw new Error();
      const doc = document.createElement('template');
      doc.innerHTML = await res.text();
      const info = doc.content.querySelector('[data-billing-plan]')?.dataset;
      if (!info?.billingPlan) throw new Error();
      if (ticket!==planRequest) return;
      get('current').textContent = info.billingPlan;
      get('usage').textContent = info.billingUsage && info.billingLimit ?
        info.billingUsage+' dari '+info.billingLimit+' akun aktif' : '';
    } catch {
      if (ticket!==planRequest) return;
      get('current').textContent = 'Paket belum dapat dimuat';
      get('usage').textContent = 'Pilih Muat ulang di Riwayat invoice atau periksa Akun sosial.';
    }
  }

  let quote = null, working = false;
  const selection = () => order.querySelector('[name=plan]:checked');
  const period = () => Number(order.elements.months.value);
  const voucher = () => code.value.trim().toUpperCase();
  function cost() {
    const plan = selection(), months = period();
    get('apply').disabled = working || !voucher() || !plan;
    const qrReady = document.getElementById('bi')?.dataset.qrReady==='1';
    get('create').disabled = working || !plan || !qrReady || (!!voucher() && !quote);
    if (!plan) return;
    const full = Number(plan.dataset.rate)*months, subtotal = Number(plan.dataset['m'+months]);
    const dl = element('dl');
    dl.append(line(planName(plan.value)+' · '+months+' bulan',money(full)));
    if (full>subtotal) dl.append(line('Diskon periode','−'+money(full-subtotal)));
    if (quote) dl.append(line('Voucher','−'+money(quote.discount_idr)));
    dl.append(line('Sebelum kode unik',money(quote?.final_base_amount_idr ?? subtotal)));
    get('cost').replaceChildren(dl);
    get('create').textContent = document.getElementById('bi')?.dataset.qrReady==='1'
      ? 'Buat invoice QRIS' : 'QR merchant belum tersedia';
  }
  function resetQuote() {
    quote = null;
    get('quote').textContent = voucher()?'Terapkan voucher atau kosongkan kolom untuk melanjutkan.':'';
    get('error').textContent = '';
    cost();
  }
  order.addEventListener('input',resetQuote);
  function lock(value) {
    working = value;
    order.setAttribute('aria-busy',String(value));
    for (const control of order.querySelectorAll('input,select,button')) control.disabled = value;
    if (!value) cost();
  }
  async function validate() {
    if (working || !selection() || !voucher()) return;
    if (navigator.onLine===false) {
      get('quote').textContent='Perangkat offline. Sambungkan kembali lalu terapkan voucher.';
      code.focus();
      return;
    }
    const body = {code:voucher(),plan:selection().value,months:period()};
    resetQuote();
    lock(true);
    get('quote').textContent = 'Memeriksa voucher…';
    try {
      const {data} = await request('/v1/billing/vouchers/validate',body);
      if (!Number.isSafeInteger(data.final_base_amount_idr) || !Number.isSafeInteger(data.discount_idr)) throw new Error();
      quote = data;
      get('quote').textContent = 'Diskon '+money(data.discount_idr)+'. Kuota diperiksa lagi saat invoice dibuat.';
    } catch (err) {
      get('quote').textContent = err.publicMessage || 'Voucher belum dapat diperiksa. Coba lagi.';
    } finally {
      lock(false);
      if (document.activeElement===document.body) (quote?get('create'):code).focus();
    }
  }
  get('apply').onclick = validate;
  code.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();validate();}});
  order.addEventListener('submit',async e=>{
    e.preventDefault();
    if (working || !selection() || (voucher() && !quote)) return;
    if (navigator.onLine===false) {
      get('error').textContent='Invoice belum dibuat. Sambungkan ke internet lalu coba lagi.';
      get('error').tabIndex=-1;
      get('error').focus();
      return;
    }
    const body = {plan:selection().value,months:period()};
    if (voucher()) body.voucher_code = voucher();
    lock(true);
    get('error').textContent = '';
    get('create').textContent = 'Membuat invoice…';
    try {
      const result = await request(invoices,body);
      if (!result.data?.id) throw new Error();
      order.dispatchEvent(new Event('bk-saved'));
      code.value = '';
      resetQuote();
      openInvoice(result.data,get('create'),result.reused?'Invoice yang sudah ada digunakan kembali. Periksa nominal dan voucher.':'Invoice dibuat.');
      historyList();
    } catch (err) {
      get('error').textContent = err.publicMessage || 'Pembuatan belum terkonfirmasi. Periksa riwayat sebelum membuat invoice lagi.';
      get('error').tabIndex=-1;
      get('error').focus();
      historyList();
    } finally {
      lock(false);
      if (!dialog.open && document.activeElement===document.body) get('create').focus();
    }
  });

  let rows = [], limit = 8, sequence = 0;
  function drawList() {
    const list = get('list');
    list.replaceChildren();
    for (const row of rows.slice(0,limit)) {
      const li = element('li');
      const label = element('div');
      label.append(element('strong',description(row)),element('small',date(row.created_at)));
      const button = element('button','Detail','bk-button');
      button.type = 'button';
      button.setAttribute('aria-label','Detail '+description(row)+' · '+date(row.created_at));
      button.onclick = ()=>openInvoice(row,button,'',true);
      li.append(label,element('strong',money(row.amount_idr)),badge(row.status),button);
      list.append(li);
    }
    get('more').hidden = rows.length<=limit;
    get('list-state').textContent = !rows.length?'Belum ada invoice. Pilih paket dan periode untuk membuat invoice pertama.':
      'Menampilkan '+Math.min(rows.length,limit)+' dari '+rows.length+' invoice'+(rows.length===100?' terbaru (batas tampilan).':'.');
  }
  async function historyList() {
    const seq = ++sequence;
    get('reload').disabled = true;
    get('list').setAttribute('aria-busy','true');
    get('list-state').textContent = rows.length?'Memperbarui riwayat invoice…':'Memuat invoice…';
    get('more').hidden = true;
    try {
      const {data} = await request(invoices+'?limit=100');
      if (seq!==sequence) return;
      if (!Array.isArray(data)) throw new Error();
      rows = data;
      drawList();
    } catch (err) {
      if (seq!==sequence) return;
      get('list-state').textContent = (err.publicMessage || 'Riwayat belum dapat dimuat. Coba muat ulang.')+
        (rows.length?' Daftar sebelumnya mungkin belum terkini.':'');
    } finally {
      if (seq===sequence) {
        get('list').removeAttribute('aria-busy');
        get('reload').disabled = false;
        get('more').hidden = rows.length<=limit;
      }
    }
  }
  get('reload').onclick = async ()=>{
    await Promise.all([historyList(),currentPlan()]);
    if (document.activeElement===document.body) get('reload').focus();
  };
  get('more').onclick = ()=>{
    const previous = limit;
    limit+=8;
    drawList();
    get('list').children[previous]?.querySelector('button').focus();
  };

  let active, opener, detailRequest = 0, cancelling = false, timer;
  function confirmMode(show) {
    get('actions').hidden = show;
    get('confirm').hidden = !show;
    if (show) get('back').focus();
  }
  async function showMerchant(row,host) {
    const current=()=>host.isConnected && active===row && dialog.open && Date.parse(row.expires_at)>Date.now();
    const unavailable='QR merchant belum tersedia untuk invoice ini. Jangan bayar dulu. Cek status invoice atau buka bantuan.';
    try {
      const {data}=await request('/dashboard/billing/merchant-qr?invoice_id='+encodeURIComponent(row.id));
      if (!current()) return;
      if (data.id!==row.id || data.amount_idr!==row.amount_idr || data.expires_at!==row.expires_at ||
          !data.merchant || !data.src?.startsWith('data:image/png;base64,')) throw new Error();
      const image=element('img');
      image.alt='QRIS statis untuk '+data.merchant;
      image.src=data.src;
      await image.decode();
      if (!current()) return;
      const steps=element('ol');
      steps.append(element('li','Pindai QRIS. Jika nama merchant di aplikasi pembayaran berbeda, batalkan.'),
        element('li','Masukkan '+money(row.amount_idr)+' persis, termasuk kode unik.'),
        element('li','Setelah membayar, cek status invoice. Jangan bayar dua kali.'));
      host.replaceChildren(element('strong','Merchant · '+data.merchant),image,steps);
    } catch (e) {
      if (current()) host.textContent=e.publicMessage || unavailable;
    }
  }
  function renderInvoice(row) {
    clearTimeout(timer);
    active = row;
    const detail = get('detail');
    const pending = row.status==='pending';
    const remaining = Date.parse(row.expires_at)-Date.now();
    const valid = pending && remaining>0 && row.qris_listener_configured===true &&
      Number.isSafeInteger(row.amount_idr) && row.amount_idr>0 && row.currency==='IDR' &&
      Number.isSafeInteger(row.unique_code) && row.base_amount_idr+row.unique_code===row.amount_idr;
    get('cancel').hidden = !pending || !(remaining>0);
    get('refresh').hidden = !pending;
    const headline = element('div',null,'bi-row');
    headline.append(element('strong',description(row)),badge(row.status));
    const breakdown = element('dl');
    breakdown.append(line('Invoice',row.id),line('Dibuat',date(row.created_at)));
    if (row.voucher_code) {
      breakdown.append(line('Harga periode',money(row.original_base_amount_idr)),
        line('Voucher '+row.voucher_code,'−'+money(row.discount_idr)));
    }
    breakdown.append(line('Subtotal',money(row.base_amount_idr)),line('Kode unik','+'+money(row.unique_code)));
    const total = element('div',null,'bi-box');
    total.append(element('small',valid?'Nominal yang harus dibayar':'Nominal invoice'),
      element('strong',money(row.amount_idr),'bi-total'));
    detail.replaceChildren(headline,breakdown,total);
    if (valid) {
      const copy = element('button','Salin nominal','bk-button');
      copy.type = 'button';
      copy.onclick = async ()=>{
        if (Date.parse(row.expires_at)<=Date.now()) return renderInvoice(row);
        try {
          await navigator.clipboard.writeText(String(row.amount_idr));
          if (active===row) get('notice').textContent = 'Nominal disalin tanpa titik dan simbol rupiah.';
        } catch {
          if (active===row) get('notice').textContent = 'Salin angka ini secara manual: '+row.amount_idr;
        }
      };
      total.append(copy);
      const qr=element('div',null,'bi-merchant');
      const loading=element('p','Memuat QR merchant…');
      loading.setAttribute('role','status');
      qr.append(loading);
      detail.append(element('strong','Bayar sebelum '+date(row.expires_at)),qr);
      showMerchant(row,qr);
      const help = element('a','Buka bantuan di tab baru');
      help.href = '/docs/bantuan';
      help.target = '_blank';
      help.rel = 'noopener';
      detail.append(help);
    } else if (pending) {
      detail.append(element('p',remaining<=0?'Batas waktu sudah lewat. Jangan bayar. Cek status terbaru.':
        'Data pembayaran atau konfirmasi QRIS belum tersedia. Jangan bayar dulu.'));
    } else if (row.status==='paid') {
      detail.append(element('p','Pembayaran terkonfirmasi · '+date(row.paid_at)));
      if (row.plan_expires_at) detail.append(element('p','Masa berlaku pada invoice ini sampai '+date(row.plan_expires_at)+'.'));
    } else {
      detail.append(element('p','Jangan bayar invoice ini. Periksa riwayat untuk melihat invoice lain.'));
    }
    if (pending && remaining>0) {
      timer = setTimeout(()=>{
        if (!dialog.open || row!==active || cancelling) return;
        confirmMode(false);
        renderInvoice(row);
        get('notice').textContent='Waktu pembayaran berakhir. Cek status sebelum membuat invoice lain.';
        if (document.activeElement===document.body || document.activeElement===dialog) get('refresh').focus();
      },Math.min(remaining+100,2147483647));
    }
  }
  function openInvoice(row,trigger,notice,refresh=false) {
    if (dialog.open) return;
    opener = trigger;
    active = row;
    get('problem').textContent = '';
    get('refresh').disabled = false;
    get('notice').textContent = notice;
    confirmMode(false);
    dialog.showModal();
    get('title').focus();
    if (refresh) updateInvoice();
    else renderInvoice(row);
  }
  async function updateInvoice(cancel=false) {
    const id = active.id;
    const seq = ++detailRequest;
    clearTimeout(timer);
    cancelling = cancel;
    confirmMode(false);
    get('problem').textContent = '';
    get('close').disabled = cancel;
    get('cancel').hidden = true;
    get('refresh').hidden = false;
    get('refresh').disabled = true;
    get('detail').setAttribute('aria-busy','true');
    get('detail').replaceChildren();
    if (cancel || document.activeElement===document.body) get('title').focus();
    get('notice').textContent = cancel?'Membatalkan invoice…':'Memeriksa status…';
    try {
      const {data} = await request(invoices+'/'+encodeURIComponent(id)+(cancel?'/cancel':''),cancel?{}:undefined);
      if (seq!==detailRequest) return;
      if (data.id!==id) throw new Error();
      get('notice').textContent = data.status==='cancelled'?'Invoice dibatalkan.':'Status terbaru dari server.';
      const changed = active.status!==data.status;
      renderInvoice(data);
      if (changed || cancel) historyList();
      if (data.status==='paid') currentPlan();
    } catch (err) {
      if (seq!==detailRequest) return;
      get('notice').textContent = '';
      get('problem').textContent = err.publicMessage || (cancel?'Pembatalan belum terkonfirmasi. Cek status sebelum mencoba lagi.':
        'Status belum dapat diperiksa. Coba lagi sebelum membayar.');
      if (cancel) historyList();
    } finally {
      if (seq===detailRequest) {
        get('detail').removeAttribute('aria-busy');
        cancelling = false;
        get('close').disabled = get('refresh').disabled = false;
        if (document.activeElement===document.body || document.activeElement===dialog) get('title').focus();
      }
    }
  }
  get('refresh').onclick = ()=>updateInvoice();
  get('cancel').onclick = ()=>confirmMode(true);
  get('back').onclick = ()=>{confirmMode(false);get('cancel').focus();};
  get('void').onclick = ()=>updateInvoice(true);
  get('close').onclick = ()=>dialog.close();
  dialog.addEventListener('cancel',e=>{
    if (cancelling) { e.preventDefault(); return; }
    if (!get('confirm').hidden) { e.preventDefault(); confirmMode(false); get('cancel').focus(); }
  });
  // Timer bisa membeku di tab background/bfcache: saat kembali terlihat,
  // status invoice pending dicek ulang ke server sebelum QR bisa dipindai.
  const recheck=()=>{ if (dialog.open && active?.status==='pending' && !cancelling) updateInvoice(); };
  addEventListener('pageshow',e=>{ if (e.persisted) recheck(); });
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) recheck(); });
  dialog.addEventListener('close',()=>{
    ++detailRequest;
    clearTimeout(timer);
    get('detail').removeAttribute('aria-busy');
    get('detail').replaceChildren();
    active = null;
    (opener?.isConnected?opener:get('history')).focus();
  });
  resetQuote();
  currentPlan();
  historyList();
})();
`;
