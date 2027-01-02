import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { icon, platformIcon } from '../../../packages/ui/src/dashboard-icons.js';
import { inboxClient } from './dashboard-inbox-client.js';

const networks = { instagram:'Instagram', facebook:'Facebook', tiktok:'TikTok' };
const matches = { contains:'Mengandung', exact:'Sama persis', word:'Kata utuh' };
const outcomes = { sent:'Terkirim', failed:'Gagal', processing:'Diproses' };
const number = value => Number(value || 0).toLocaleString('id-ID');
const nameOf = rule => rule.name || rule.keyword;
const accountName = d => d.name && d.username && d.name!==d.username
  ? d.name+' · @'+d.username.replace(/^@/,'') : d.name || d.username || 'Tanpa nama';
const hidden = (key,value) => `<input type="hidden" name="${key}" value="${esc(value || '')}">`;
const options = map => Object.entries(map).map(([key,label])=>`<option value="${key}">${label}</option>`).join('');
const control = (label,content) => `<label class="bk-field">${label}${content}</label>`;
const button = (label,attrs='') => `<button type="button" class="bk-button" ${attrs}>${label}</button>`;
const network = rule => networks[rule.platform] || rule.platform;
const badge = (label,tone='') => `<span class="ib-badge ${tone}">${esc(label)}</span>`;

function ruleRow(rule,index,accounts) {
  const account = accounts.get(rule.destination_id);
  const target = rule.destination_id ? (account ? accountName(account) : 'Akun tidak tersedia') : 'Semua akun';
  const stats = rule.runs || {};
  return `<li class="ib-rule" data-rule="${index}" data-network="${esc(rule.platform)}" data-enabled="${Number(rule.enabled)}">
    <div class="ib-identity">
      <div>${platformIcon(rule.platform)}<strong>${esc(nameOf(rule))}</strong></div>
      <small>${esc(network(rule))} · ${esc(target)}</small>
      <small>${rule.post_id?'ID post '+esc(rule.post_id):'Semua post'}</small>
    </div>
    <div><span class="ib-keyword">${esc(rule.keyword)}</span><small>${esc(matches[rule.match_type])}</small></div>
    <div>${badge(rule.enabled?'Aktif':'Nonaktif',rule.enabled?'good':'')}
      ${rule.platform==='tiktok'?'<small>Balasan publik TikTok</small>':rule.public_reply_text?'<small>DM + balasan publik</small>':'<small>DM saja</small>'}</div>
    <div class="ib-totals"><strong>${number(stats.sent)} terkirim</strong><small>${number(stats.failed)} gagal · ${number(stats.processing)} diproses</small></div>
    <div class="ib-actions" role="group" aria-label="Kelola ${esc(nameOf(rule))}">
      ${button('Edit','data-edit aria-haspopup="dialog"')}${button('Uji kering','data-test aria-haspopup="dialog"')}${button('Riwayat','data-history')}
      <form method="post">${hidden('action','toggle')}${hidden('workspace_id',rule.workspace_id)}${hidden('id',rule.id)}${hidden('enabled',rule.enabled?'0':'1')}
        <button class="bk-button">${rule.enabled?'Nonaktifkan':'Aktifkan'}</button>
      </form>
      ${button('Hapus','data-delete aria-haspopup="dialog"')}
    </div>
  </li>`;
}

function historyPanel(runs,rules,time) {
  const byId = new Map(rules.map(r=>[r.id,r]));
  return `<section class="bk-card ib-panel" id="ib-history" aria-labelledby="ib-history-title">
    <div class="ib-pad ib-between"><div><h2 class="bk-heading" id="ib-history-title" tabindex="-1">Riwayat eksekusi</h2>
      <p class="bk-help">Maksimal 50 eksekusi terbaru · WIB</p></div>
      <button class="bk-button" type="button" id="ib-refresh">${icon('clock')} Muat ulang</button></div>
    <div class="ib-filters ib-pad">
      ${control('Aturan',`<select id="ib-run-rule" class="bk-input"><option value="">Semua aturan</option>${rules.map(r=>`<option value="${esc(r.id)}">${esc(nameOf(r))} · ${esc(network(r))}</option>`).join('')}</select>`)}
      ${control('Hasil',`<select id="ib-result" class="bk-input"><option value="">Semua hasil</option>${options(outcomes)}</select>`)}
    </div>
    <ol>${runs.map(run=>{
      const rule = byId.get(run.automation_id);
      const tone = run.status==='sent'?'good':run.status==='failed'?'bad':'';
      return `<li class="ib-run" data-run="${esc(run.automation_id)}" data-status="${esc(run.status)}">
        <div><strong>${esc(rule ? nameOf(rule) : 'Aturan tidak tersedia')}</strong><small>${esc(rule ? network(rule) : '—')} · ${esc(time(run.created_at))} WIB</small></div>
        <div>${esc(run.commenter_name || 'Pengomentar')}<small>ID post ${esc(run.post_id || '—')}</small></div>
        <div>${badge(outcomes[run.status] || run.status,tone)}
          ${run.error?`<details><summary>${run.status==='sent'?'Balasan publik gagal':'Detail kendala'}</summary><p>${esc(String(run.error).replace(/(access_token=|Bearer )[^&\s]+/gi,'$1[disembunyikan]'))}</p></details>`:''}</div>
      </li>`;
    }).join('')}</ol>
    <button type="button" id="ib-clear-runs" class="bk-button" hidden>Atur ulang filter riwayat</button>
    <p class="ib-empty" id="ib-run-empty" role="status" ${runs.length?'hidden':''}>${runs.length?'Tidak ada eksekusi sesuai filter.':'Belum ada eksekusi. Hasil pengiriman akan muncul di sini.'}</p>
  </section>`;
}

function dialogs(ws,accounts) {
  return `<dialog class="bk-modal" id="ib-editor" aria-labelledby="ib-title">
    <div class="ib-between ib-modal-head"><h2 class="bk-heading" id="ib-title">Buat aturan</h2>
      ${button(icon('x'),'data-dismiss aria-label="Tutup"')}</div>
    <form method="post" id="ib-form" class="bk-stack">
      ${hidden('action','create')}${hidden('id','')}${hidden('workspace_id',ws)}
      <div class="ib-section">
        <h3 class="bk-heading">Akun dan post</h3>
        ${control('Nama aturan (opsional)','<input class="bk-input" name="name" maxlength="100" placeholder="Contoh: Katalog produk">')}
        <div class="ib-fields">
          ${control('Platform',`<select class="bk-input" name="platform">${options(networks)}</select>`)}
          ${control('Akun',`<select class="bk-input" name="destination_id">
            <option value="">Semua akun di platform ini</option>
            ${accounts.map(a=>`<option value="${esc(a.id)}" data-platform="${esc(a.platform)}">${esc(accountName(a))}</option>`).join('')}</select>`)}
        </div>
        <p class="bk-help" id="ib-account-note"></p>
        ${control('ID post (opsional)','<input class="bk-input" name="post_id" placeholder="Kosongkan untuk semua post">')}
      </div>
      <div class="ib-section">
        <h3 class="bk-heading">Pemicu komentar</h3>
        <div class="ib-fields">
          ${control('Kata kunci','<input class="bk-input" name="keyword" maxlength="100" required placeholder="KATALOG">')}
          ${control('Jenis pencocokan',`<select class="bk-input" name="match_type" aria-describedby="ib-hint">${options(matches)}</select>`)}
        </div>
        <p class="bk-help" id="ib-hint"></p>
      </div>
      <div class="ib-section">
        <h3 class="bk-heading">Balasan</h3>
        ${control('Pesan pribadi (DM)','<textarea class="bk-input" name="dm_text" rows="4" required maxlength="1000" placeholder="Hai, terima kasih sudah tertarik. Ini katalog kami."></textarea>')}
        ${control('Tautan di akhir DM (opsional)','<input class="bk-input" name="link_url" type="url" placeholder="https://">')}
        ${control('Balasan publik (opsional)','<textarea class="bk-input" name="public_reply_text" rows="2" maxlength="1000" placeholder="Contoh: Cek DM, ya!"></textarea>')}
        <p class="bk-help">Balasan publik terlihat oleh semua orang. Untuk TikTok kolom ini wajib dan teks DM tidak pernah diterbitkan sebagai balasan publik.</p>
      </div>
      <section class="ib-section ib-sandbox" id="ib-sandbox" aria-label="Uji kering">
        <h3 class="bk-heading">Uji kering</h3>
        <p class="bk-help">Simulasi kata kunci dan isi pesan di perangkat ini. Tidak mengirim DM atau komentar, dan tidak memeriksa izin Meta.</p>
        ${control('Contoh komentar','<textarea class="bk-input" id="ib-comment" rows="2" placeholder="Mau katalog, dong!"></textarea>')}
        ${button('Uji komentar','id="ib-test"')}
        <div role="status" aria-live="polite" id="ib-preview"></div>
      </section>
      <div id="ib-activation">${control('Status awal','<select name="enabled" class="bk-input"><option value="0">Nonaktif</option><option value="1">Aktif</option></select>')}</div>
      <p class="bk-help" id="ib-edit-note" hidden></p>
      <div class="ib-actions ib-save">${button('Batal','data-dismiss')}<button class="bk-button bk-button--primary" id="ib-submit">Simpan aturan</button></div>
    </form>
  </dialog>
  <dialog class="bk-modal" id="ib-confirm" aria-labelledby="ib-confirm-title">
    <form method="post" class="bk-stack">
      <h2 id="ib-confirm-title" class="bk-heading">Hapus aturan?</h2>
      <p id="ib-warning"></p>
      ${hidden('workspace_id',ws)}${hidden('action','delete')}${hidden('id','')}
      <div class="ib-actions">${button('Batal','data-dismiss autofocus')}<button class="bk-button bk-button--primary bk-destructive">Hapus aturan</button></div>
    </form>
  </dialog>`;
}

export function inbox(model,time) {
  if (model.error || !model.rules || !model.runs) {
    const ws = model.rules?.workspace_id;
    const href = '/dashboard/inbox'+(ws?'?workspace_id='+encodeURIComponent(ws):'');
    return `<section class="bk-ui bk-card bk-stack"><h2 class="bk-heading">Permintaan belum selesai</h2>
      <p role="alert">${esc(model.error || 'Data otomasi belum tersedia.')}</p>
      <a class="bk-button" href="${href}">Kembali ke Kotak masuk</a></section>`;
  }
  const rules = model.rules.data || [], runs = model.runs.data || [];
  const accounts = model.automationAccounts || [];
  const byId = new Map(accounts.map(a=>[a.id,a]));
  const total = status => rules.reduce((n,r)=>n+Number(r.runs?.[status] || 0),0);
  const metrics = [['Aturan aktif',rules.filter(r=>r.enabled).length,'spark'],['DM terkirim',total('sent'),'check'],
    ['Diproses',total('processing'),'clock'],['Gagal',total('failed'),'alert']];
  const editable = rules.map(({id,name,keyword,platform,destination_id,match_type,dm_text,link_url,public_reply_text,post_id,enabled})=>
    ({id,name,keyword,platform,destination_id,match_type,dm_text,link_url,public_reply_text,post_id,enabled}));
  return `<div class="bk-ui bk-stack bk-inbox">
    <div class="ib-between"><div><h2 class="bk-heading">Otomasi komentar</h2>
      <p class="bk-help">Kirim DM Instagram/Facebook atau balasan publik TikTok saat komentar cocok dengan kata kunci.</p></div>
      ${button(icon('plus')+' Buat aturan','id="ib-new" aria-haspopup="dialog"').replace('class="bk-button"','class="bk-button bk-button--primary"')}</div>
    <noscript>Aktifkan JavaScript untuk mengelola dan menguji aturan.</noscript>
    ${model.ok?'<p class="bk-success" role="status">Perubahan aturan berhasil disimpan.</p>':''}
    <div class="ib-info">${icon('clock')}<div><strong>Webhook Meta belum terdaftar</strong>
      <p>Pemeriksaan komentar berjalan setiap 5 menit melalui polling. Balasan bisa tertunda hingga pemeriksaan berikutnya.</p></div></div>
    ${!accounts.length?'<div class="bk-card ib-between"><p>Hubungkan Instagram, Facebook, atau TikTok Business untuk menjalankan aturan.</p><a class="bk-button" href="/dashboard/accounts">Hubungkan akun</a></div>':''}
    <details class="ib-guide"><summary>Cara kerja pengiriman</summary>
      <p>Komentar dari akun sendiri dan komentar berusia lebih dari 7 hari dilewati. Setiap aturan mengirim maksimal 50 DM per jam. Pengomentar yang sama hanya menerima satu DM per aturan untuk post yang sama.</p>
      <p>Uji kering hanya memeriksa isi komentar. Hasil yang cocok belum menjamin pengiriman.</p>
    </details>
    <dl class="ib-metrics" aria-label="Statistik semua aturan yang tersimpan">${metrics.map(([title,n,glyph])=>`<div class="bk-card"><dt>${icon(glyph)}${title}</dt><dd>${number(n)}</dd></div>`).join('')}</dl>
    <section class="bk-card ib-panel" aria-labelledby="ib-list-title">
      <div class="ib-pad ib-between"><h2 class="bk-heading" id="ib-list-title">Daftar aturan</h2><span id="ib-count" class="bk-help" role="status">${number(rules.length)} aturan</span></div>
      <div class="ib-pad ib-filters" ${rules.length?'':'hidden'}>
        ${control('Cari aturan','<input class="bk-input" type="search" id="ib-search" placeholder="Nama, akun, atau kata kunci">')}
        ${control('Platform',`<select class="bk-input" id="ib-network"><option value="">Semua platform</option>${options(networks)}</select>`)}
        ${control('Status','<select class="bk-input" id="ib-status"><option value="">Semua status</option><option value="1">Aktif</option><option value="0">Nonaktif</option></select>')}
      </div>
      ${rules.length?'<div class="ib-columns" aria-hidden="true"><span>Aturan dan akun</span><span>Kata kunci</span><span>Status</span><span>Eksekusi</span></div>':''}
      <ul>${rules.map((rule,i)=>ruleRow(rule,i,byId)).join('')}</ul>
      <div class="ib-empty" id="ib-empty" ${rules.length?'hidden':''}>${rules.length?'Tidak ada aturan yang cocok. '+button('Hapus filter','id="ib-reset"'):'Belum ada aturan. Buat aturan pertama, lalu uji dengan contoh komentar.'}</div>
    </section>
    ${historyPanel(runs,rules,time)}
    ${dialogs(model.rules.workspace_id,accounts)}
    <script type="application/json" id="ib-data">${JSON.stringify(editable).replaceAll('<','\\u003c')}</script>
    <script>${inboxClient}</script>
  </div>`;
}
