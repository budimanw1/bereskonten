export const mediaClient = String.raw`
  const list = by('assetsList'), failures = by('failures');
  const all = by('allMedia'), remove = by('removeMedia');
  let page, picks = [], dirty = new Set();
  const bytes = count => count == null ? 'Ukuran tidak tersedia' :
    Number(count).toLocaleString('id-ID') + ' byte';
  function usage(data) {
    const meter = by('usage');
    by('capacity').textContent = bytes(data.total_used_bytes) + ' dari ' + bytes(data.quota_bytes);
    meter.closest('section').hidden = false;
    meter.hidden = !data.quota_bytes;
    if (!meter.hidden) {
      meter.max = data.quota_bytes;
      meter.value = data.total_used_bytes;
      meter.setAttribute('aria-valuetext',by('capacity').textContent);
    }
    by('counts').textContent = data.asset_count + ' unggahan · ' + data.external_asset_count +
      ' URL eksternal · Sisa ' + bytes(data.remaining_bytes) + '. URL eksternal tidak memakai kuota.';
    by('storage').textContent = (data.storage_configured
      ? 'R2 terpasang. Unggah file tersedia melalui API multipart.'
      : 'R2 belum aktif. Unggah file belum tersedia. Media dari URL tetap dapat didaftarkan lewat API.') +
      ' Unggah bertahap (chunked) belum tersedia.';
  }
  function sync() {
    const count = picks.filter(p => p.checked).length;
    all.checked = !!count && count === picks.length;
    all.indeterminate = !!count && count < picks.length;
    remove.disabled = !count;
    remove.textContent = count ? 'Hapus pilihan (' + count + ')' : 'Hapus pilihan';
  }
  all.onchange = () => {
    for (const pick of picks) pick.checked = all.checked;
    sync();
  };
  function editor(item) {
    const details = node('details');
    const summary = node('summary','Edit metadata');
    summary.setAttribute('aria-label','Edit metadata ' + item.filename);
    const form = node('form',null,'flow');
    form.method = 'post';
    form.autocomplete = 'off';
    const fields = new Map();
    function field(key,title,type) {
      const label = node('label',title,'bk-field');
      const control = node(type === 'textarea' ? 'textarea' : 'input',null,'bk-input');
      if (type === 'number') Object.assign(control,{ type, min:1, max:100000, step:1 });
      if (key === 'filename') control.required = true;
      if (key === 'alt_text') { control.maxLength = 500; control.rows = 3; }
      control.value = item[key] ?? '';
      fields.set(key,control);
      label.append(control);
      return label;
    }
    const pair = node('div',null,'pair');
    pair.append(field('width','Lebar (px)','number'),field('height','Tinggi (px)','number'));
    const save = node('button','Simpan metadata','bk-button bk-button--primary');
    const cancel = button('Batal',() => {
      for (const [key,control] of fields) control.value = item[key] ?? '';
      dirty.delete(item.id);
      details.open = false;
      summary.focus();
    });
    const actions = node('div',null,'bar');
    actions.append(save,cancel);
    form.append(field('filename','Nama file (wajib)','text'),
      node('small','Ekstensi mengikuti jenis file. Mengubah dimensi hanya memperbarui metadata.'),
      field('alt_text','Teks alternatif (maksimal 500 karakter)','textarea'),pair,actions);
    function patch() {
      const changes = {};
      for (const [key,control] of fields) {
        if (control.value === String(item[key] ?? '')) continue;
        changes[key] = control.type === 'number' ? (control.value ? Number(control.value) : null) : control.value;
      }
      return changes;
    }
    form.oninput = () => Object.keys(patch()).length ? dirty.add(item.id) : dirty.delete(item.id);
    form.onsubmit = () => {
      const changes = patch();
      if (!Object.keys(changes).length) { notice.textContent = 'Belum ada perubahan.'; return; }
      run(async () => {
        const saved = await api({ action:'edit', id:item.id, patch:changes });
        Object.assign(item,saved.metadata);
        dirty.delete(item.id);
        const row = details.closest('li');
        row.querySelector('strong').textContent = item.filename;
        const next = editor(item);
        details.replaceWith(next);
        return { message:'Metadata disimpan.', focus:next.querySelector('summary') };
      });
    };
    details.append(summary,form);
    return details;
  }
  function render(data) {
    page = data;
    usage(data.usage);
    picks = [];
    dirty.clear();
    list.replaceChildren();
    for (const item of data.items) {
      const row = node('li',null,'tile flow');
      const title = node('strong',item.filename || item.id);
      if (item.mine) {
        const pick = node('input');
        pick.type = 'checkbox';
        pick.value = item.id;
        pick.onchange = sync;
        picks.push(pick);
        const label = node('label',null,'pick');
        label.append(pick,title);
        row.append(label);
      } else row.append(title);
      row.append(node('small',[item.workspace || 'Pribadi', item.source === 'external' ? 'URL eksternal' : 'Unggahan',
        item.type, bytes(item.size), item.mine ? 'Milikmu' : 'Hanya baca'].filter(Boolean).join(' · ')));
      if (item.mine && item.status === 'ready') row.append(editor(item));
      else if (item.status !== 'ready') row.append(node('small','Metadata belum dapat diubah · ' + item.status));
      list.append(row);
    }
    if (!data.items.length) list.append(node('li',data.offset ? 'Halaman ini kosong. Kembali ke halaman sebelumnya.' :
      'Belum ada media. Aset yang ditambahkan lewat API akan muncul di sini.'));
    by('batch').hidden = !picks.length;
    by('prevMedia').disabled = !data.offset;
    by('nextMedia').disabled = !data.more;
    by('position').textContent = 'Halaman ' + (1 + data.offset / data.limit);
    sync();
  }
  async function refresh(offset = page?.offset || 0) {
    const data = await api(null,'?offset=' + offset);
    render(data);
    return { message:data.items.length + ' aset di halaman ini.', focus:notice };
  }
  const retry = () => move(page?.offset || 0);
  function move(offset) {
    if ((dirty.size || picks.some(p => p.checked)) &&
        !confirm('Lanjutkan dan buang pilihan serta perubahan yang belum disimpan?')) return;
    run(() => refresh(offset));
  }
  by('prevMedia').onclick = () => move(Math.max(0,page.offset - page.limit));
  by('nextMedia').onclick = () => move(page.offset + page.limit);
  remove.onclick = () => {
    const selected = new Set(picks.filter(p => p.checked).map(p => p.value));
    const items = page.items.filter(item => selected.has(item.id));
    if (!items.length || !confirm('Hapus permanen ' + items.length + ' aset dari pustaka? File unggahan ikut dihapus. Tindakan ini tidak dapat dibatalkan.' +
        (dirty.size ? ' Perubahan yang belum disimpan akan hilang.' : '') +
        '\n\n' + items.map(item => item.filename || item.id).join('\n'))) return;
    run(async () => {
      // Each existing delete inspects active posts. Bound D1 work and never replay an uncertain batch.
      const results = [];
      const ids = [...selected];
      for (let i = 0; i < ids.length; i += 2) {
        notice.textContent = 'Menghapus pilihan · ' + i + ' dari ' + ids.length + ' diproses…';
        const batch = ids.slice(i, i + 2);
        try {
          const data = await api({ action:'delete', ids:batch });
          results.push(...data.results);
        } catch (error) {
          for (const id of batch) results.push({ id, reason:error.hint || 'Hasil belum pasti. Periksa daftar sebelum mengulang.' });
          for (const id of ids.slice(i + 2)) results.push({ id, reason:'Belum diproses.' });
          break;
        }
      }
      const deleted = results.filter(r => r.deleted).length;
      failures.replaceChildren();
      for (const result of results.filter(r => !r.deleted)) {
        const item = items.find(i => i.id === result.id);
        failures.append(node('p',(item?.filename || result.id) + ' — ' + (result.reason || errors[result.code] || 'Gagal dihapus. Periksa kembali aset.')));
      }
      const message = deleted + ' dihapus · ' + (items.length - deleted) + ' belum terhapus atau perlu diperiksa.';
      if (deleted || results.some(r => r.reason)) {
        tools.hidden = true;
        try {
          await refresh(deleted === page.items.length ? Math.max(0,page.offset - page.limit) : page.offset);
        } catch {
          tools.hidden = false;
          by('batch').hidden = true;
          list.replaceChildren();
          dirty.clear();
          picks = [];
          by('usage').closest('section').hidden = true;
          throw { hint:message + ' Muat ulang untuk melihat data terbaru.' };
        }
      }
      return { message, focus:failures.childElementCount ? failures : notice };
    });
  };
`;
