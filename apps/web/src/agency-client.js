export const agencyClient = String.raw`
  let origins = [];
  const redirect = by('redirect'), state = by('state'), result = by('result');
  const origin = by('origin'), secret = by('secret');
  function showOrigins() {
    redirect.setCustomValidity('');
    const list = by('origins');
    list.replaceChildren();
    if (!origins.length) list.append(node('li','Belum ada origin. Tautan tanpa pengalihan tetap bisa dibuat.'));
    for (const entry of origins) {
      const row = node('li',null,'bar rule');
      const remove = button('Hapus', () => {
        if (!confirm('Hapus ' + entry.origin + '? Pengalihan ke origin ini akan berhenti, termasuk untuk tautan yang sudah dibagikan.')) return;
        run(async () => {
          await api({ action:'remove', id:entry.id });
          origins = origins.filter(item => item.id !== entry.id);
          showOrigins();
          return { message:'Origin dihapus.', focus:origin };
        });
      });
      remove.setAttribute('aria-label','Hapus origin ' + entry.origin);
      row.append(node('span',entry.origin),remove);
      list.append(row);
    }
  }
  const retry = () => run(refresh);
  async function refresh() {
    const data = await api();
    if (tools.hidden) by('brand').value = data.brand || '';
    origins = data.origins;
    showOrigins();
    for (const key of ['profile','platform']) {
      const select = by(key);
      const previous = select.value;
      const options = data[key + 's'];
      select.replaceChildren(new Option(key === 'profile' ? 'Pilih profil' : 'Pilih platform',''));
      for (const item of options) select.add(new Option(item.name,item.id));
      if (options.some(item => item.id === previous)) select.value = previous;
    }
    by('make').disabled = !data.profiles.length || !result.hidden;
    return { message:data.profiles.length ? (tools.hidden ? 'Konfigurasi akun dimuat.' : 'Daftar dimuat ulang. Periksa isian sebelum menyimpan.') : 'Buat workspace terlebih dahulu untuk mendapatkan profil.' };
  }
  by('brandForm').onsubmit = () => run(async () => {
    const brand = by('brand');
    const saved = await api({ action:'brand', brand_name:brand.value });
    brand.value = saved.brand_name || '';
    return { message:brand.value ? 'Nama brand disimpan.' : 'Nama brand dihapus.' };
  });
  by('originForm').onsubmit = () => {
    if (!/^https:\/\/[^/?#@\\\s]+\/?$/i.test(origin.value)) {
      origin.setCustomValidity(errors.invalid_redirect_origin);
      origin.reportValidity();
      return;
    }
    let value;
    try { value = new URL(origin.value).origin; }
    catch { origin.setCustomValidity(errors.invalid_redirect_origin); origin.reportValidity(); return; }
    if (!confirm('Izinkan ' + value + ' menerima hasil sambungan klien? Pastikan kamu mengendalikan domain ini.')) return;
    run(async () => {
      const added = await api({ action:'add', origin:value });
      if (!origins.some(entry => entry.id === added.origin.id)) origins.push(added.origin);
      showOrigins();
      origin.value = '';
      return { message:added.created ? 'Origin ditambahkan.' : 'Origin sudah terdaftar.', focus:origin };
    });
  };
  origin.oninput = () => origin.setCustomValidity('');
  redirect.oninput = () => {
    redirect.setCustomValidity('');
    state.disabled = !redirect.value;
  };
  function clearResult() {
    secret.value = '';
    result.hidden = true;
    by('make').disabled = by('profile').options.length < 2;
  }
  by('dismiss').onclick = () => {
    clearResult();
    notice.textContent = 'Hasil ditutup. Tautan tidak dicabut.';
    by('make').focus();
  };
  addEventListener('pagehide', () => {
    clearResult();
    state.value = redirect.value = '';
    state.disabled = true;
  });
  by('linkForm').onsubmit = () => {
    if (!result.hidden) return;
    if (redirect.value) {
      let dest;
      try { dest = new URL(redirect.value); }
      catch { redirect.setCustomValidity(errors.invalid_redirect_url); redirect.reportValidity(); return; }
      if (dest.username || dest.password || !origins.some(item => item.origin === dest.origin)) {
        redirect.setCustomValidity(dest.username || dest.password ? errors.invalid_redirect_url : errors.redirect_origin_not_allowed);
        redirect.reportValidity();
        return;
      }
    }
    run(async () => {
      const link = await api({ action:'link', profile:by('profile').value, platform:by('platform').value,
        redirect_url:redirect.value, state:state.disabled ? '' : state.value });
      secret.value = link.url;
      state.value = '';
      by('expiry').textContent = by('profile').selectedOptions[0].text + ' · ' + by('platform').selectedOptions[0].text +
        ' · Berakhir ' + new Date(link.expires).toLocaleString('id-ID') + '. Salin sekarang. Hanya bagikan kepada klien yang dituju.';
      result.hidden = false;
      by('make').disabled = true;
      return { message:'Tautan dibuat. Tutup hasil untuk membuat tautan lain.', focus:secret };
    });
  };
  by('copyLink').onclick = async () => {
    try {
      await navigator.clipboard.writeText(secret.value);
      notice.textContent = 'Tautan disalin.';
    } catch {
      secret.focus();
      secret.select();
      notice.textContent = 'Salin teks yang dipilih secara manual.';
    }
  };
`;
