// Client fragment uses the existing admin element builders. No backend text is inserted.
export const operationsClient = String.raw`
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
    help('Ambang berlaku untuk catatan berstatus ≥ 500. Peringatan antrean di halaman ini tidak mengirim notifikasi tersendiri.'));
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
    stats([['Diproses · semua',r.processing],['Terkirim · 24 jam',r.sent],['Gagal · 24 jam',r.failed]]),
    help('Awal proses terbaru · '+date(r.latest_at)+'. Periode dihitung dari waktu mulai pada catatan yang masih tersimpan.'),
    el('p','','Periksa izin akun dan riwayat Kotak masuk sebelum menindaklanjuti. Jangan mengirim DM kedua tanpa memeriksa hasil pertama.')]:[missing()]));
  const jobs=box('Tugas terjadwal · 24 jam',...(c?[
    stats(Object.entries(names).map(([key,title])=>[title,c[key]])),
    help('Jumlah kegagalan dan hasil parsial yang tercatat. Angka nol tidak membuktikan cron berjalan. Periksa pemicu dan log eksekusi sebelum mencoba pemulihan.')]:[missing()]));
  return [overview,alerts,delivery,hooks,runs,jobs,configured];
}
`;
