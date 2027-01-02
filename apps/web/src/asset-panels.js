import { agencyClient } from './agency-client.js';
import { mediaClient } from './media-client.js';

const styles = `<style>
#agency,#webhooks,.assets :focus{scroll-margin-block:6rem}
#view .assets{display:grid;gap:1rem;min-width:0;overflow-wrap:anywhere}
#view .assets *{min-width:0;max-width:100%;box-sizing:border-box}
#view .assets [hidden]{display:none!important}
#view .assets :is(h2,h3,p,ul){margin:0}
#view .assets small{color:var(--bk-muted,var(--mut));font-size:.875rem;line-height:1.5}
#view .assets .pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:1rem;align-items:start}
#view .assets .flow{display:grid;gap:.75rem}
#view .assets .bar{display:flex;align-items:center;gap:.75rem;flex-wrap:wrap;justify-content:space-between}
#view .assets .rule{border-top:1px solid var(--bk-line,var(--border));padding-top:1rem}
#view .assets :is(button,input,select,a,summary,label){min-height:44px;white-space:normal;height:auto}
#view .assets :is(input:not([type=checkbox]),select,textarea,progress){width:100%;font-size:1rem}
#view .assets textarea{resize:vertical}
#view .assets .pick{display:flex;align-items:center;gap:.75rem;flex-direction:row;cursor:pointer}
#view .assets input[type=checkbox]{width:1.25rem;min-height:1.25rem;flex:none}
#view .assets button:disabled{opacity:.65;cursor:not-allowed}
#view .assets summary{cursor:pointer;line-height:1.5;padding-block:.625rem;color:var(--bk-action)}
#view .assets :focus-visible{outline:3px solid var(--bk-focus,var(--navy));outline-offset:3px}
#view .assets .warning{border-inline-start:3px solid var(--bk-action);padding-inline-start:.875rem}
#view .assets .issue{color:var(--bk-danger,#a52332)}
#view .assets [role=alert]:empty,#view .assets [role=status]:empty{display:none}
#view .assets ul{list-style:none;padding:0}
#view .assets .tile{padding:1rem;border-radius:.5rem;border:1px solid var(--bk-line,var(--border))}
#view .assets .tile:has(input:checked){border-color:var(--bk-action);background:var(--bk-tint)}
#view .assets progress{accent-color:var(--bk-action);height:.625rem}
</style>`;

function panel(name, path, content, client) {
  return styles + `<div id="assets" class="assets bk-ui">
    <p role="status" tabindex="-1" id="notice">Memuat data…</p>
    <div id="issue" class="issue" role="alert" tabindex="-1"></div>
    <button type="button" class="bk-button" hidden id="reload">Muat ulang data</button>
    <div id="tools" class="flow" hidden>${content}</div>
    <noscript>Aktifkan JavaScript untuk mengelola data ini.</noscript>
  </div>
  <script>(() => {
    const by = id => document.getElementById(id);
    const actor = encodeURIComponent(document.querySelector('head script[data-user]').dataset.user);
    const root = by('assets'), tools = by('tools'), notice = by('notice'), issue = by('issue');
    function node(tag, text, cls) {
      const child = document.createElement(tag);
      if (text != null) child.textContent = text;
      if (cls) child.className = cls;
      return child;
    }
    function button(text, run) {
      const el = node('button', text, 'bk-button');
      el.type = 'button';
      el.onclick = run;
      return el;
    }
    const errors = {
      invalid_redirect_origin:'Gunakan origin HTTPS tanpa jalur, kredensial, kueri, atau fragmen.',
      redirect_origin_limit_reached:'Batas 20 origin tercapai. Hapus origin yang tidak digunakan.',
      redirect_origin_not_found:'Origin sudah tidak tersedia. Muat ulang data.',
      invalid_redirect_url:'Periksa URL tujuan HTTPS. Jangan sertakan kredensial.',
      redirect_origin_not_allowed:'Daftarkan origin HTTPS tujuan terlebih dahulu.',
      invalid_state:'State memerlukan URL tujuan dan maksimal 512 karakter tanpa karakter kontrol.',
      invalid_brand_name:'Gunakan maksimal 80 karakter tanpa karakter kontrol.',
      workspace_not_found:'Profil tidak tersedia. Muat ulang daftar.',
      invalid_filename:'Nama file wajib diisi.',
      invalid_alt_text:'Teks alternatif maksimal 500 karakter.',
      invalid_media_dimension:'Dimensi harus bulat antara 1 dan 100.000 piksel.',
      not_found:'Aset tidak tersedia atau akses berubah.',
      media_not_ready:'Media belum siap. Muat ulang nanti.',
      media_in_use:'Masih dipakai post aktif. Lepaskan media dari post terlebih dahulu.',
      media_storage_error:'Penyimpanan gagal menghapus file. Periksa kembali nanti.',
      media_storage_unavailable:'R2 belum aktif. Hubungi pengelola penyimpanan.'
    };
    async function api(body, query = '') {
      const response = await fetch('${path}' + query, {
        method:body ? 'POST' : 'GET', credentials:'same-origin', mode:'same-origin',
        cache:'no-store', redirect:'error', signal:AbortSignal.timeout(30000),
        headers:{'X-BK-Actor':actor, ...(body ? {'Content-Type':'application/json','X-BK-Action':'${name}'} : {})},
        body:body ? JSON.stringify(body) : undefined
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) throw {
        hint:errors[data?.error] || ({
          401:'Sesi berakhir. Masuk kembali untuk melanjutkan.',
          403:'Permintaan ditolak. Muat ulang halaman dan periksa akses.',
          409:'Data atau sesi berubah. Muat ulang halaman sebelum melanjutkan.',
          429:'Terlalu banyak permintaan. Tunggu sebentar sebelum melanjutkan.'
        })[response.status]
      };
      return data;
    }
    let busy = false;
    async function run(task) {
      if (busy) return;
      const focus = document.activeElement;
      busy = true;
      issue.replaceChildren();
      by('reload').hidden = true;
      notice.textContent = 'Memproses…';
      tools.inert = true;
      let next;
      try {
        const result = await task();
        notice.textContent = result.message;
        tools.hidden = false;
        next = result.focus || focus;
      } catch (error) {
        notice.textContent = '';
        issue.textContent = error.hint || 'Hasil belum bisa dipastikan. Periksa koneksi dan muat ulang data sebelum mengulang tindakan.';
        by('reload').hidden = false;
        next = issue;
      } finally {
        tools.inert = false;
        busy = false;
        if (focus && root.contains(focus) && (document.activeElement === document.body || root.contains(document.activeElement))) {
          (next?.isConnected && !next.disabled ? next : notice).focus();
        }
      }
    }
    root.addEventListener('submit', event => event.preventDefault());
    ${client}
    by('reload').onclick = () => retry();
    run(() => refresh());
  })()</script>`;
}

export const agencyPanel = panel('agency','/dashboard/integrations/agency',`
  <p>Sesuaikan halaman sambung klien untuk seluruh profil milikmu.</p>
  <div class="pair">
    <form id="brandForm" class="flow tile" method="post" autocomplete="off">
      <label class="bk-field">Nama brand<input class="bk-input" id="brand" maxlength="80" aria-describedby="brandHelp"></label>
      <small id="brandHelp">Nama ini terlihat pada undangan klien. Kosongkan untuk menghapusnya.</small>
      <button class="bk-button">Simpan nama brand</button>
    </form>
    <div class="flow tile">
      <form id="originForm" method="post" class="flow" autocomplete="off">
        <label class="bk-field">Origin pengalihan HTTPS<input id="origin" type="url" class="bk-input" required pattern="https://.+" placeholder="https://app.contoh.id" aria-describedby="originHelp"></label>
        <small id="originHelp" class="warning">Daftarkan hanya domain yang kamu kendalikan, tanpa jalur. Tujuan ini dapat menerima ID profil, ID akun, status, platform, dan state.</small>
        <button class="bk-button">Tambah origin</button>
      </form>
      <ul class="flow" id="origins" aria-label="Origin terdaftar"></ul>
    </div>
  </div>
  <form method="post" class="flow rule" id="linkForm" autocomplete="off">
    <h3>Tautan sambung profil</h3>
    <div class="pair">
      <label class="bk-field">Profil workspace<select class="bk-input" id="profile" required></select></label>
      <label class="bk-field">Platform<select class="bk-input" id="platform" required></select></label>
      <label class="bk-field">URL tujuan setelah tersambung (opsional)<input class="bk-input" id="redirect" type="url" pattern="https://.+" placeholder="https://app.contoh.id/selesai" aria-describedby="redirectHelp"></label>
      <label class="bk-field">State (opsional)<input class="bk-input" id="state" maxlength="512" disabled aria-describedby="redirectHelp"></label>
    </div>
    <small id="redirectHelp">Gunakan origin terdaftar. State dikembalikan lewat URL tujuan. Hindari token, data pribadi, dan rahasia di kedua kolom.</small>
    <div class="bar"><small>Sekali pakai · Berlaku 30 menit</small><button id="make" class="bk-button bk-button--primary">Buat tautan sambung</button></div>
  </form>
  <div id="result" class="tile flow" hidden>
    <label class="bk-field">Tautan pribadi untuk klien<input class="bk-input" id="secret" readonly autocomplete="off" aria-describedby="expiry"></label>
    <p id="expiry"></p>
    <div class="bar"><button type="button" class="bk-button" id="copyLink">Salin tautan</button><button type="button" class="bk-button" id="dismiss">Tutup hasil</button></div>
  </div>`, agencyClient);

export const mediaPanel = panel('media','/dashboard/media/items',`
  <section class="block flow" aria-label="Penyimpanan akun">
    <h2>Penyimpanan akun</h2>
    <strong id="capacity"></strong>
    <progress id="usage" aria-label="Kuota akun terpakai"></progress>
    <p id="counts"></p><small class="warning" id="storage"></small>
  </section>
  <section class="block flow" aria-label="Pustaka media">
    <h2>Pustaka media</h2>
    <p>Media pribadi dan workspace yang bisa kamu akses. Aset pengguna lain hanya bisa dilihat.</p>
    <div id="batch" class="bar">
      <label class="pick"><input type="checkbox" id="allMedia">Pilih semua milikku di halaman ini</label>
      <button class="bk-button bk-destructive" id="removeMedia" type="button" disabled>Hapus pilihan</button>
    </div>
    <div class="flow issue" id="failures" tabindex="-1" role="alert"></div>
    <ul id="assetsList" class="flow" aria-label="Daftar media"></ul>
    <div class="bar"><button class="bk-button" id="prevMedia" type="button">Sebelumnya</button>
      <span id="position"></span><button class="bk-button" id="nextMedia" type="button">Berikutnya</button>
    </div>
  </section>`, mediaClient);
