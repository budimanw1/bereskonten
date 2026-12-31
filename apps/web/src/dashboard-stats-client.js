export const statsClient = `
document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('.bk-stats .st-filters');
  if (!form) return;
  const platform = form.elements.namedItem('platform');
  const account = form.elements.namedItem('account');
  function syncAccounts() {
    for (const opt of account.options) {
      const excluded = !!(platform.value && opt.value && platform.value !== opt.dataset.network);
      if (excluded && opt.selected) account.value = '';
      opt.hidden = opt.disabled = excluded;
    }
  }
  platform.addEventListener('change', syncAccounts);
  window.addEventListener('pageshow', syncAccounts);
  syncAccounts();

  const panel = document.querySelector('.bk-stats .st-native');
  if (!panel) return;
  const { platform: network, account: id, from, to } = panel.dataset;
  const input = panel.querySelector('input');
  const button = panel.querySelector('button');
  const output = panel.querySelector('.st-response');
  function endpoint() {
    const dest = encodeURIComponent(id);
    if (!id) return '/v1/insights/summary';
    if (network === 'youtube') return '/v1/youtube/insights?destination_id='+dest+'&start_date='+from+'&end_date='+to;
    if (network === 'linkedin') return '/v1/linkedin/insights?destination_id='+dest;
    return '/v1/accounts/'+dest+'/insights';
  }
  function render(data) {
    const grid = document.createElement('dl');
    grid.className = 'st-grid';
    const add = (label, value) => {
      if (!Number.isFinite(value)) return;
      const box = document.createElement('div');
      const title = document.createElement('dt');
      const number = document.createElement('dd');
      title.textContent = label;
      number.textContent = value.toLocaleString('id-ID');
      box.append(title,number);
      grid.append(box);
    };
    const labels = { views:'Tayangan', likes:'Suka', comments:'Komentar', shares:'Dibagikan',
      reach:'Jangkauan', profile_views:'Kunjungan profil', accounts_engaged:'Akun yang berinteraksi',
      total_interactions:'Interaksi', replies:'Balasan', reposts:'Posting ulang', quotes:'Kutipan', followers_count:'Pengikut' };
    let scope = '';
    if (!id) {
      const platforms = Object.entries(data.deliveries_by_platform || {});
      if (Number.isFinite(data.posts) || Number.isFinite(data.destinations) || platforms.length) {
        add('Akun',data.destinations);
        add('Post',data.posts);
        for (const [name, row] of platforms) {
          const prefix = name === 'unknown' ? 'Platform tak diketahui' : name;
          add(prefix+' · pengiriman',row.total);
          add(prefix+' · tayang',row.published);
        }
      }
    } else if (network === 'youtube') {
      const rows = data.rows || [];
      scope = 'Total dari '+rows.length+' hari yang dilaporkan YouTube dalam periode pilihan.';
      for (const key of ['views','likes','comments','shares']) {
        const col = data.column_headers.findIndex(h => h.name === key);
        if (rows.length && rows.every(row => Number.isFinite(row[col]))) {
          add(labels[key],rows.reduce((sum,row) => sum+row[col],0));
        }
      }
    } else if (network === 'facebook') {
      scope = 'Pengikut saat ini dan interaksi post dalam periode pilihan, dari maksimal 25 post terbaru.';
      add('Pengikut',data.page?.followers_count);
      const posts = (data.posts || []).filter(post => {
        const time = Date.parse(post.created_time);
        if (!Number.isFinite(time)) return false;
        const day = new Date(time + 25200000).toISOString().slice(0,10);
        return day >= from && day <= to;
      });
      if (!posts.length) scope += ' Belum ada post yang cocok dalam hasil ini.';
      for (const key of ['likes','comments','shares']) {
        if (posts.length && posts.every(post => Number.isFinite(post[key]))) {
          add(labels[key],posts.reduce((sum,post) => sum+post[key],0));
        }
      }
    } else if (network === 'linkedin') {
      scope = 'Akumulasi organisasi LinkedIn untuk semua periode.';
      const totals = data.statistics?.[0]?.totalShareStatistics;
      if (data.available !== false && totals) {
        add('Impresi',totals.impressionCount);
        add('Klik',totals.clickCount);
        add('Suka',totals.likeCount);
        add('Komentar',totals.commentCount);
        add('Dibagikan',totals.shareCount);
      }
    } else {
      scope = 'Nilai terakhir yang dilaporkan platform per metrik, di luar filter periode.';
      add('Pengikut profil',data.profile?.followers_count);
      for (const item of data.insights || []) {
        const last = item.values?.at(-1);
        const date = last?.end_time?.slice(0,10);
        add((labels[item.name] || item.name)+(date?' · '+date:''),last?.value ?? item.total_value?.value);
      }
    }
    output.textContent = grid.childElementCount ? scope : 'Belum ada metrik yang tersedia untuk cakupan ini.';
    if (grid.childElementCount) output.append(grid);
    if (data.insights_error || data.page_insights_error) output.append(' Sebagian metrik tidak dapat dimuat. Periksa izin akun.');
  }
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    const key = input.value.trim();
    input.value = '';
    if (!key) {
      output.textContent = 'Masukkan kunci API dengan izin baca.';
      input.focus();
      return;
    }
    input.disabled = button.disabled = true;
    button.setAttribute('aria-busy','true');
    output.textContent = 'Memuat insights…';
    try {
      const response = await fetch(endpoint(), {
        headers:{Authorization:'Bearer '+key}, redirect:'error', cache:'no-store', credentials:'omit', mode:'same-origin'
      });
      if (response.status === 401 || response.status === 403) {
        output.textContent = 'Akses ditolak. Periksa kunci API dan izin baca akun.';
      } else if (!response.ok) {
        output.textContent = 'Insights tidak dapat dimuat. Periksa koneksi akun dan coba lagi.';
      } else {
        render(await response.json());
      }
    } catch {
      output.textContent = 'Insights belum dimuat. Periksa koneksi, lalu masukkan kembali kunci API untuk mencoba lagi.';
    } finally {
      input.disabled = button.disabled = false;
      button.removeAttribute('aria-busy');
      if (panel.open && document.activeElement===document.body) button.focus();
    }
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); button.click(); }
  });
  panel.addEventListener('toggle', () => { if (!panel.open) input.value = ''; });
}, {once:true});
`;
