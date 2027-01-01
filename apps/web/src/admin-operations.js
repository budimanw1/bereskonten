// Client fragment uses the existing admin element builders. No backend text is inserted.
export const operationsClient = String.raw`
let holding=false,stale=false;
const waiting=new Set();
function recoveryControl(kind,title,item,review=false) {
  const action=review?'reconcile':'quarantine';
  const decision=review?(item.verified?'accept':'retain'):undefined;
  const verb=review?(item.verified?'Terapkan bukti':'Tutup dan tetap tahan'):'Karantina';
  const effect=review?(item.verified?'Status akan mengikuti bukti yang tercatat.':'Hasil tetap belum pasti dan tercatat di audit.'):'Hasil menjadi belum pasti. Ini tidak membatalkan permintaan yang sudah keluar.';
  const ref=item.ref.slice(0,12);
  const label=title+' · '+ref;
  const feedback=el('p','bk-help');
  feedback.setAttribute('role','status');
  const control=button(verb,async()=>{
    if (stale) { feedback.textContent='Data sudah basi. Muat ulang atau masuk kembali sebelum tindakan berikutnya.'; return; }
    if (holding) { waiting.add(feedback); feedback.textContent='Tunggu keputusan sebelumnya selesai.'; return; }
    if (!confirm(verb+' '+label+'? '+effect+' Tidak ada pengiriman ulang. Perubahan status post dapat memicu notifikasi webhook.')) return;
    holding=true;
    const ticket=revision;
    control.disabled=true;
    feedback.textContent='Menyimpan keputusan dan audit…';
    try {
      const saved=await api('operations/'+action,{kind,ref:item.ref,confirm:action,decision},'POST');
      if (!saved.ok) throw new Error();
      if (revision!==ticket) return;
      await loadPage(true);
      if (page==='operations' && revision===ticket+1) {
        notice.textContent='Keputusan tercatat. Tidak ada kiriman ulang. '+notice.textContent;
        notice.tabIndex=-1; notice.focus();
      }
    } catch(err) {
      if (revision!==ticket) return;
      feedback.textContent=err instanceof AdminError?err.message:'Hasil belum diketahui. Muat ulang dan periksa Audit log.';
      // Unknown outcome, stale revision or expired access require a fresh snapshot.
      if (err instanceof AdminError && err.status===429) control.disabled=false;
      else { stale=true; feedback.textContent+=err instanceof AdminError && err.status===401
        ?' Sesi berakhir. Masuk kembali sebelum tindakan berikutnya.'
        :' Muat ulang sebelum tindakan berikutnya.'; }
      feedback.tabIndex=-1;
      feedback.focus();
    } finally { holding=false; for (const f of waiting) if (f.textContent.startsWith('Tunggu keputusan')) f.textContent=''; waiting.clear(); }
  });
  control.setAttribute('aria-label',verb+' '+label);
  feedback.id='result-'+action+'-'+item.ref;
  control.setAttribute('aria-describedby',feedback.id);
  return el('li','stack',el('strong','',label),help(review?(item.verified?(kind==='hooks'?'Penerima merespons 2xx untuk upaya ini.':'ID dan waktu publikasi tercatat.'):'Bukti belum konklusif. Periksa tujuan bersama pemilik.'):'Periksa hasil di tujuan sebelum melanjutkan.'),help((review?'Waktu catatan ':kind==='automation'?'Mulai ':'Batas proses ')+date(item.at)+
    (item.attempts==null?'':' · '+amount(item.attempts)+' upaya atau klaim')),control,feedback);
}
function operationsView(data) {
  const {alerts:a,deliveries:d,hooks:h,automation:r,cron:c}=data;
  const signals=[];
  const gaps=[];
  const flag=(count,label)=>{if (count>0) signals.push(label+' · '+amount(count));};
  if (!data.database) gaps.push('Koneksi D1 belum dapat dipastikan.');
  if (!a.recording) gaps.push('Pencatatan error ke D1 dimatikan. Data lama mungkin masih ada.');
  if (a.triggered==null) gaps.push('Jumlah error server belum tersedia.');
  if (a.triggered) signals.push('Ambang error server tercapai.');
  const names={deliveries:'Publikasi',hooks:'Webhook',poll:'Polling komentar',invoices:'Kedaluwarsa invoice',
    tokens:'Pemeliharaan token',logs:'Retensi log',idempotency:'Retensi idempotensi',alerts:'Notifikasi'};
  if (c) {
    for (const [key,title] of Object.entries(names)) flag(c[key],'Gangguan tugas '+title+' dalam 24 jam');
  } else gaps.push('Catatan tugas terjadwal belum tersedia.');
  for (const [title,q] of [['Publikasi',d],['Webhook',h]]) {
    if (!q) { gaps.push(title+' belum dapat dibaca.'); continue; }
    flag(q.expired,title+' dengan batas pemrosesan terlewati');
    flag(q.failed,title+' gagal');
    flag(q.uncertain,title+' dengan hasil belum pasti');
  }
  flag(d?.reconnect,'Publikasi memerlukan koneksi ulang');
  flag(h?.blocked,'Webhook diblokir');
  if (r) flag(r.failed,'Otomasi gagal dalam 24 jam');
  else gaps.push('Data otomasi belum dapat dibaca.');
  const states={never:'Belum ada catatan',running:'Berjalan',success:'Selesai',partial:'Sebagian gagal',
    failure:'Gagal',stuck:'Proses terlalu lama',overdue:'Jadwal terlewat'};
  const stampOf=t=>Number.isFinite(t)?date(new Date(t).toISOString()):'—';
  const pulses=(data.heartbeats||[]).map(p=>{
    if (p.state==='never') gaps.push(names[p.name]+' belum pernah tercatat.');
    if (p.lastFailed || ['failure','partial','stuck','overdue'].includes(p.state)) signals.push(names[p.name]+' · '+(p.lastFailed && ['success','running'].includes(p.state)?'Kegagalan terakhir belum disusul keberhasilan':states[p.state]));
    return el('section','inset stack',el('h3','bk-heading',names[p.name]),el('strong','',states[p.state]),
      help('Setiap '+p.minutes+' menit · Durasi terakhir tercatat '+(p.duration==null?'—':amount(p.duration)+' ms')),
      el('p','','Mulai · '+stampOf(p.started)),el('p','','Sukses terakhir · '+stampOf(p.success)),
      el('p','','Gagal atau parsial · '+stampOf(p.failure)),
      ...(p.stuck?[help('Masih terbuka sejak '+stampOf(p.oldest))]:[]));
  });
  if (!data.heartbeats) gaps.push('Catatan eksekusi belum bisa dibaca.');
  const pulsePanel=box('Eksekusi cron',help('Waktu WIB. Tanda — berarti belum ada data. Selesai berarti fungsi berakhir tanpa kegagalan yang teramati.'),
    el('div','ops-grid',...pulses));
  const holds=el('ul','ops-list stack');
  for (const q of data.queues||[]) {
    const title=names[q.kind]||'Otomasi DM';
    if (q.total===null) gaps.push('Pemeriksaan batas proses '+title+' tidak tersedia.');
    if (q.kind==='automation') flag(q.total,'Otomasi melewati 30 menit');
    for (const item of q.items||[]) holds.append(recoveryControl(q.kind,title,item));
  }
  const reviewItems=el('ul','ops-list stack');
  if (!data.reviews) gaps.push('Daftar rekonsiliasi belum tersedia.');
  for (const q of data.reviews||[]) {
    const title=names[q.kind]||'Otomasi DM';
    if (!q.items) gaps.push('Bukti '+title+' belum dapat dibaca.');
    for (const item of q.items||[]) reviewItems.append(recoveryControl(q.kind,title,item,true));
  }
  const reconciliation=box('Rekonsiliasi hasil',
    help('Hingga lima kasus per modul. Perubahan status post dapat memicu notifikasi webhook pelanggan. Periksa catatan tujuan bersama pemilik. Respons 2xx menunjukkan permintaan diterima. Pemrosesan lanjutan belum tentu selesai.'),
    reviewItems.children.length?reviewItems:help('Tidak ada kasus baru dari sumber yang terbaca. Hasil tanpa bukti tetap ditahan setelah ditinjau.'));
  const recovery=box('Pemulihan terbatas',
    help('Maksimal lima proses tertua per modul. Karantina hanya menandai hasil belum pasti. Cocokkan hasil dengan penerima, lalu periksa Audit log.'),
    stats([['Publikasi tertahan',data.overdue?.publishing],['Webhook tertahan',data.overdue?.webhooks]]),
    help('Antrean tertahan sudah jatuh tempo 30 menit atau mencapai batas upaya. Akun nonaktif juga dapat menahan pekerjaan.'),
    holds.children.length?holds:help('Tidak ada kandidat yang dapat ditampilkan dari sumber yang terbaca.'));
  if (data.overdue?.publishing==null) gaps.push('Umur antrean publikasi tidak tersedia.');
  if (data.overdue?.webhooks==null) gaps.push('Umur antrean webhook tidak tersedia.');
  flag(data.overdue?.publishing,'Publikasi tertahan');
  flag(data.overdue?.webhooks,'Webhook tertahan');
  flag(r?.uncertain,'DM dengan hasil belum pasti');
  const cap=data.capacity;
  const pending=cap?.pending||[];
  const capacity=box('Kapasitas dan retensi',
    stats([['Audit · 24 jam',cap?.audit24],['Keputusan tersimpan',cap?.reviews],
      ['Pemilik di batas antrean webhook',cap?.atLimit],['Webhook belum pasti · sisa ≤ 24 jam',h?.near_expiry]]),
    help('Audit dihitung sebelum pembacaan ini dicatat. Keputusan mencakup riwayat rekonsiliasi, termasuk kasus yang tetap ditahan.'),
    help('Batas antrean per pemilik · '+amount(cap?.queueLimit)+'. Periksa penerima dan riwayat sebelum retensi webhook 30 hari berakhir. Jangan membuka ulang kiriman.'),
    el('h3','bk-heading','Menunggu tinjauan · semua kasus'),
    pending.length?stats(pending.map(row=>[names[row.kind]||'Otomasi DM',row.count])):help('Data menunggu tinjauan belum tersedia dari sumber yang terbaca.'),
    help('Tanda — berarti sumber belum terbaca. Daftar tindakan dibatasi lima per modul. Angka dapat berubah saat antrean berjalan.'));
  if (!cap || cap.audit24==null || cap.reviews==null || cap.atLimit==null || cap.queueLimit==null || h?.near_expiry==null || !pending.length || pending.some(row=>row.count==null))
    gaps.push('Sebagian data kapasitas atau rekonsiliasi belum tersedia.');
  flag(cap?.atLimit,'Pemilik mencapai batas antrean webhook');
  flag(h?.near_expiry,'Webhook belum pasti mendekati akhir retensi');
  for (const row of pending) flag(row.count,'Menunggu tinjauan · '+(names[row.kind]||'Otomasi DM'));
  const notes=[...signals,...gaps];
  const stamp=date(data.generated_at);
  notice.textContent='Diperbarui '+stamp+' · '+amount(signals.length)+' jenis peringatan · '+amount(gaps.length)+' keterbatasan data.';
  const overview=box('Sinyal operasional',
    notes.length?el('ul','ops-list',...notes.map(t=>el('li','',t))):el('p','','Tidak ada sinyal pada data yang terbaca.'),
    help('Cuplikan lintas workspace. Muat ulang untuk membandingkan. Jumlah pekerjaan yang jatuh tempo saja tidak membuktikan gangguan.'),
    help('D1 · '+(data.database?'Kueri pemeriksaan berhasil':'Belum dapat dikonfirmasi')+' · '+stamp));
  const configured=box('Konfigurasi layanan',
    stats(Object.entries({email:'Email',media:'Penyimpanan media',encryption:'Enkripsi token',meta:'Verifikasi webhook Meta'})
      .map(([key,title])=>[title,data.configured[key]?'Terkonfigurasi':'Belum siap'])),
    help('Indikator lokal sesuai pemeriksaan kesiapan layanan. Tidak menguji koneksi, izin atau keberhasilan pengiriman ke penyedia.'));
  const alerts=box('Peringatan server',
    stats([['Status ≥ 500 · '+amount(a.window_minutes)+' menit',a.count],['Ambang',a.threshold],['Jeda minimum (menit)',a.cooldown_minutes]]),
    help('Error terbaru dalam jendela ini · '+date(a.latest_at)),
    help('Slot peringatan terakhir · '+date(a.last_slot_at)+'. Slot tidak membuktikan notifikasi diterima.'),
    help(a.webhook_configured?'Tujuan peringatan dikonfigurasi. Periksa penerimaan secara terpisah.':'Tujuan notifikasi eksternal belum dikonfigurasi. Periksa log layanan.'),
    help('Ambang berlaku untuk catatan berstatus ≥ 500. Cron juga mengevaluasi batas proses dan keterlambatan tugas. Notifikasi pulih hanya menyatakan sinyal itu mereda.'));
  const missing=()=>help('Belum ada sumber yang dapat dibaca. Periksa inisialisasi modul dan akses D1, lalu muat ulang.');
  const queue=(title,q,extras,tip)=>box(title,...(q?[
    stats([['Menunggu',q.pending],['Menunggu ulang',q.retrying],['Sedang diproses',q.sending],
      ['Jatuh tempo',q.due],['Batas proses terlewati',q.expired],['Gagal',q.failed],['Hasil belum pasti',q.uncertain],...extras]),
    help('Jatuh tempo termasuk dalam dua kelompok menunggu. Batas proses terlewati termasuk dalam sedang diproses.'),
    el('p','',tip)]:[missing()]));
  const delivery=queue('Publikasi · status tersimpan',d,[['Perlu tindakan',d?.manual],['Hubungkan ulang',d?.reconnect]],
    'Termasuk jadwal yang dapat ditahan untuk akun nonaktif. Periksa izin dan hasil di platform sebelum pemilik mengambil tindakan di Antrean.');
  const hooks=queue('Webhook · peristiwa 30 hari terakhir',h,[['Diblokir',h?.blocked]],
    'Minta pemilik memeriksa Integrasi, izin tujuan dan catatan penerima. Jangan mengulang hasil yang belum pasti.');
  const runs=box('Otomasi komentar',...(r?[
    stats([['Diproses · semua',r.processing],['Belum pasti · semua',r.uncertain],['Terkirim · 24 jam',r.sent],['Gagal · 24 jam',r.failed]]),
    help('Awal proses terbaru · '+date(r.latest_at)+'. Periode dihitung dari waktu mulai pada catatan yang masih tersimpan.'),
    el('p','','Periksa izin akun dan riwayat Kotak masuk sebelum menindaklanjuti. Jangan mengirim DM kedua tanpa memeriksa hasil pertama.')]:[missing()]));
  const jobs=box('Tugas terjadwal · 24 jam',...(c?[
    stats(Object.entries(names).map(([key,title])=>[title,c[key]])),
    help('Jumlah kegagalan dan hasil parsial yang tercatat. Angka nol tidak membuktikan cron berjalan. Periksa pemicu dan log eksekusi sebelum mencoba pemulihan.')]:[missing()]));
  return [overview,recovery,reconciliation,capacity,pulsePanel,alerts,delivery,hooks,runs,jobs,configured];
}
`;
