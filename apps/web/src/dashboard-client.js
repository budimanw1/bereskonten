import { shellClient } from '../../../packages/ui/src/shell.js';
// Static browser code. All user-supplied values live in escaped HTML, never in this script.
export const dashboardClient = String.raw`
(() => {
  const $ = id => document.getElementById(id);
  const rows = Array.from(document.querySelectorAll('tbody tr'));
  const today = document.body.dataset.today;
  ${shellClient}
  const popup = $('popup');
  const panels = $('panels');
  const fields = ['query','status','platform','day'].map($);
  const perPage = 6;
  let month = new Date(today.slice(0,7) + '-01T00:00:00Z');
  let activePanel = null;
  let lastTrigger = null;

  function render(page = 0) {
    const [query, status, platform, day] = fields.map(el => el.value.trim().toLowerCase());
    const matches = rows.filter(row =>
      (!status || row.dataset.status === status) &&
      (!day || row.dataset.day === day) &&
      (!platform || row.dataset.platform.split(' ').includes(platform)) &&
      (!query || (row.querySelector('td').textContent + ' ' +
        row.querySelector('template').content.textContent).toLowerCase().includes(query))
    );
    const start = page * perPage;
    const visible = matches.slice(start, start + perPage);
    rows.forEach(row => row.hidden = !visible.includes(row));
    $('empty').hidden = matches.length > 0;
    $('range').textContent = matches.length
      ? (start + 1) + '–' + (start + visible.length) + ' dari ' + matches.length + ' konten' : '0 konten';
    $('pages').replaceChildren();
    if (matches.length > perPage) {
      for (let i = 0; i < Math.ceil(matches.length / perPage); i++) {
        const b = document.createElement('button');
        b.className = 'ico' + (i === page ? ' active' : '');
        b.textContent = i + 1;
        b.setAttribute('aria-label', 'Halaman ' + (i + 1));
        if (i === page) b.setAttribute('aria-current', 'page');
        b.onclick = () => { render(i); $('pages').children[i].focus(); };
        $('pages').append(b);
      }
    }
    document.querySelectorAll('.stat').forEach(a => {
      const selected = a.dataset.filter === status;
      a.classList.toggle('active', selected);
      if (selected) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    const active = fields.filter(f => f.value);
    $('filter-toggle').classList.toggle('filtered', active.length > 0);
    $('empty-reset').hidden = !active.length;
    const summary = $('filter-summary');
    summary.replaceChildren();
    summary.hidden = !active.length || !$('filters').hidden;
    active.forEach(field => {
      const value = field.selectedOptions?.[0]?.textContent || field.value;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tiny remove-filter';
      button.textContent = value + ' ×';
      button.setAttribute('aria-label', 'Hapus filter ' + value);
      button.onclick = () => {
        field.value = '';
        field.dispatchEvent(new Event('input'));
        $('filter-toggle').focus();
      };
      summary.append(button);
    });
    const note = $('day-note');
    note.hidden = !day;
    note.textContent = day ? day + ' · ' + matches.length + ' post sesuai filter' : '';
    if ($('date-from-grid')) {
      $('date-from-grid').hidden = !day || day < today;
      $('date-from-grid').textContent = 'Pakai tanggal ' + day;
    }
  }

  function filters(open) {
    $('filters').hidden = !open;
    $('filter-summary').hidden = open || !fields.some(field => field.value);
    $('filter-toggle').setAttribute('aria-expanded', String(open));
  }
  function filterStatus(value) {
    fields.forEach(el => el.value = '');
    $('status').value = value;
    filters(Boolean(value));
    render();
    calendar();
  }
  $('filter-toggle').onclick = () => filters($('filters').hidden);
  $('reset').onclick = $('empty-reset').onclick = () => {
    filterStatus('');
    $('filter-toggle').focus();
  };
  fields.forEach(el => el.addEventListener('input', () => {
    if (el === $('day')) {
      if (el.value) month = new Date(el.value.slice(0,7) + '-01T00:00:00Z');
      calendar();
    }
    render();
  }));
  function search() {
    filters(true);
    $('query').focus();
  }
  $('find').onclick = search;
  document.addEventListener('keydown', e => {
    if (popup.open || document.body.classList.contains('open')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      search();
    }

  });

  // Date keys already refer to WIB. UTC arithmetic avoids shifting them in other browser timezones.
  function selectDay(key) {
    $('day').value = key;
    filters(true);
    calendar();
    render();
    if (matchMedia('(max-width:905px)').matches) $('queue-title').focus();
  }
  function calendar() {
    $('month').textContent = month.toLocaleString('id-ID', {month:'long', year:'numeric', timeZone:'UTC'});
    const start = (month.getUTCDay() + 6) % 7;
    const end = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
    const grid = $('week');
    grid.replaceChildren();
    for (const name of ['Sen','Sel','Rab','Kam','Jum','Sab','Min']) {
      const el = document.createElement('small');
      el.textContent = name;
      grid.append(el);
    }
    for (let i = 0; i < Math.ceil((start + end) / 7) * 7; i++) {
      const d = new Date(month.getTime() + (i - start) * 86400000);
      const key = d.toISOString().slice(0,10);
      const list = rows.filter(row => row.dataset.day === key);
      const selected = key === $('day').value;
      const b = document.createElement('button');
      b.className = 'day';
      b.dataset.key = key;
      b.classList.toggle('other', i < start || i >= start + end);
      b.classList.toggle('today', key === today);
      b.classList.toggle('mark', selected || (!$('day').value && key === today));
      b.setAttribute('aria-pressed', String(selected));
      if (key === today) b.setAttribute('aria-current', 'date');
      const states = list.map(row => row.querySelector('.tag').textContent);
      b.setAttribute('aria-label', key + ' · ' + list.length + ' konten ' + states.join(', '));
      b.textContent = d.getUTCDate();
      const dots = document.createElement('span');
      dots.className = 'dots';
      list.slice(0,3).forEach(row => {
        const dot = document.createElement('i');
        dot.className = row.querySelector('.tag').classList[1];
        dots.append(dot);
      });
      b.append(dots);
      b.onclick = () => {
        month = new Date(key.slice(0,7) + '-01T00:00:00Z');
        selectDay(selected ? '' : key);
        if (!matchMedia('(max-width:905px)').matches) grid.querySelector('[data-key="' + key + '"]')?.focus();
      };
      grid.append(b);
    }
  }
  $('prev').onclick = () => { month.setUTCMonth(month.getUTCMonth()-1); calendar(); };
  $('next').onclick = () => { month.setUTCMonth(month.getUTCMonth()+1); calendar(); };
  $('today').onclick = () => {
    month = new Date(today.slice(0,7) + '-01T00:00:00Z');
    selectDay(today);
  };
  $('all-days').onclick = () => selectDay('');

  function restore() {
    if (activePanel) panels.append(activePanel);
    activePanel = null;
    $('content').replaceChildren();
  }
  function show(panel, title, wide = false) {
    if (!popup.open) lastTrigger = document.activeElement;
    restore();
    if (panel.classList.contains('panel')) activePanel = panel;
    $('content').append(panel);
    popup.classList.toggle('large', wide);
    popup.setAttribute('aria-label', title);
    if (!popup.open) popup.showModal();
    popup.scrollTop = 0;
    $('close').focus({preventScroll:true});
  }
  $('close').onclick = () => popup.close();
  popup.onclose = () => {
    if (popup.open) return;
    restore();
    if (lastTrigger?.isConnected && !lastTrigger.closest('[inert]')) lastTrigger.focus();
    else toggle.focus();
  };
  function navigate(key) {
    if (mobile.matches) menu(false);
    const target = $(key);
    if (target?.classList.contains('panel')) {
      show(target, target.querySelector('h2').textContent, ['buat-post','media','linimasa'].includes(key));
      return;
    }
    if (popup.open) popup.close();
    document.querySelectorAll('#side .nav').forEach(a => {
      const active = a.hash === '#' + key && a.pathname === location.pathname;
      a.classList.toggle('on', active);
      if (active) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    if (['dasbor','post-terakhir'].includes(key)) filterStatus('');
    if (key === 'dasbor') window.scrollTo(0, 0);
    else if (key === 'post-terakhir') $('queue-title').focus();
    else if (key === 'kalender') {
      $('kalender').scrollIntoView({block:'nearest'});
      $('week').querySelector('.mark')?.focus({preventScroll:true});
    } else target?.scrollIntoView({block:'nearest'});
  }
  for (const search of document.querySelectorAll('[data-library-search]')) {
    const panel = search.closest('.panel');
    const items = [...panel.querySelectorAll('.asset-row,.link-item')];
    if (!items.length) search.closest('label').hidden = true;
    search.oninput = () => {
      const keyword = search.value.trim().toLowerCase();
      let count = 0;
      for (const item of items) {
        item.hidden = !(item.dataset.media || item.textContent).toLowerCase().includes(keyword);
        if (!item.hidden) count++;
      }
      panel.querySelector('[data-library-count]').textContent = count ? count + ' hasil' : 'Tidak ada hasil yang cocok.';
    };
  }
  async function copyContent(el) {
    const root = el.closest('.link-item,.stack');
    const source = root.querySelector('a[href],.caption');
    const status = root.querySelector('[role="status"]');
    const value = el.hasAttribute('data-copy-link') ? source.href : root.querySelector('.caption').textContent;
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = 'Berhasil disalin.';
    } catch {
      const field = document.createElement('textarea');
      field.readOnly = true;
      field.value = value;
      field.setAttribute('aria-label', 'Teks untuk disalin');
      status.replaceChildren('Pilih Salin pada perangkatmu.', field);
      field.focus();
      field.select();
    }
  }
  document.addEventListener('click', e => {
    const el = e.target.closest('a,button');
    if (!el || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (el.hasAttribute('data-filter')) {
      e.preventDefault();
      filterStatus(el.classList.contains('active') ? '' : el.dataset.filter);
      $('post-terakhir').scrollIntoView({block:'nearest'});
    } else if (el.matches('[data-copy-link],[data-copy-text]')) {
      copyContent(el);
    } else if (el.matches('[data-detail],[data-row]')) {
      const row = el.closest('tr') || rows[Number(el.dataset.row)];
      const detail = document.createElement('div');
      detail.className = 'box pad stack';
      const h = document.createElement('h2');
      h.textContent = 'Detail konten';
      detail.append(h, row.querySelector('template').content.cloneNode(true));
      if (activePanel?.id === 'linimasa') {
        const back = document.createElement('a');
        back.href = '#linimasa';
        back.textContent = 'Kembali ke linimasa';
        detail.append(back);
      }
      show(detail, h.textContent);
    } else if (el.hasAttribute('data-dismiss')) popup.close();
    else if (el.matches('[data-caption],[data-media]')) {
      const field = $(el.hasAttribute('data-caption') ? 'f-caption' : 'f-media');
      if (field && field.value && !confirm('Ganti isian di post yang sedang dibuat?')) return;
      if (field) {
        field.value = el.dataset.media || el.textContent;
        field.dispatchEvent(new Event('input', {bubbles:true}));
        field.dispatchEvent(new Event('change'));
      }
      navigate('buat-post');
    } else if (el.matches('a[href^="#"]') && el.hash !== '#konten') {
      e.preventDefault();
      navigate(el.hash.slice(1));
    }
  });
  document.querySelectorAll('.thumb img').forEach(img => {
    img.onerror = () => img.remove();
    if (img.complete && !img.naturalWidth) img.remove();
  });

  const form = $('schedule');
  if (form) {
    const text = $('f-caption'), media = $('f-media'), when = $('f-jadwal'), img = $('preview-image');
    const selectedDay = $('date-from-grid');
    selectedDay.onclick = () => {
      const date = $('day').value;
      if (!date) return;
      const current = new Date(Date.now() + 7 * 3600000);
      const nextHour = new Date(current.getTime() + 3600000).toISOString().slice(0,16);
      const slot = date + 'T' + (when.value.slice(11,16) || '09:00');
      if (slot <= current.toISOString().slice(0,16) && nextHour.slice(0,10) !== date) {
        when.focus();
        $('when-hint').textContent = 'Pilih jam yang masih tersedia hari ini atau gunakan tanggal lain.';
        return;
      }
      when.value = slot > current.toISOString().slice(0,16) ? slot : nextHour;
      when.dispatchEvent(new Event('input', {bubbles:true}));
      when.focus();
    };
    $('clear-time').onclick = () => {
      when.value = '';
      when.dispatchEvent(new Event('input', {bubbles:true}));
      when.focus();
    };
    function preview() {
      $('clear-time').hidden = !when.value;
      const now = new Date(Date.now() + 7 * 3600000).toISOString().slice(0,16);
      const past = when.value && when.value <= now;
      when.setCustomValidity(past ? 'Pilih waktu mendatang dalam WIB.' : '');
      $('when-hint').textContent = past ? 'Waktu ini sudah lewat. Pilih jam berikutnya atau kosongkan jadwal.' :
        'Tanpa jadwal, post langsung masuk antrean. Waktu mengikuti WIB.';
      $('preview-account').textContent = $('f-tujuan').selectedOptions[0]?.textContent || '';
      $('length').textContent = text.value.length + ' / 2200 karakter';
      text.setCustomValidity(text.value.length > 2200 ? 'Persingkat caption hingga 2200 karakter.' :
        text.value && !text.value.trim() ? 'Isi caption terlebih dahulu.' : '');
      $('preview-caption').textContent = text.value || 'Caption akan tampil di sini.';
      $('preview-date').textContent = when.value ? when.value.replace('T', ' ') + ' WIB' : 'Masuk antrean secepatnya';
      $('send').querySelector('span').textContent = when.value ? 'Jadwalkan' : 'Antrekan sekarang';

    }
    function previewMedia() {
      img.hidden = true;
      img.removeAttribute('src');
      $('preview-note').textContent = media.value ? 'Pratinjau tersedia untuk gambar HTTPS.' : '';
      try {
        const url = new URL(media.value);
        if (url.protocol !== 'https:' || url.username || url.password || /\.(mp4|mov|webm)$/i.test(url.pathname)) return;
        const requested = media.value.trim();
        img.onload = () => {
          if (media.value.trim() === requested) {
            img.hidden = false;
            $('preview-note').textContent = '';
          }
        };
        img.onerror = () => { img.hidden = true; $('preview-note').textContent = 'Gambar tidak bisa ditampilkan. Periksa URL media.'; };
        img.src = url.href;
      } catch { /* A partial URL is still being typed. */ }
    }
    form.oninput = preview;
    form.onchange = preview;
    media.onchange = previewMedia;
    media.oninput = () => { img.hidden = true; $('preview-note').textContent = ''; };
    form.onsubmit = e => {
      preview();
      if (!form.reportValidity()) { e.preventDefault(); return; }
      if ($('send').disabled) { e.preventDefault(); return; }
      $('send').disabled = true;
      $('send').querySelector('span').textContent = 'Memproses…';
    };
    window.addEventListener('pageshow', () => { $('send').disabled = false; preview(); });
    preview();
  }
  panels.hidden = true;
  render();
  calendar();
  const deepLink = location.hash.slice(1);
  navigate($(deepLink) || deepLink === 'linimasa' ? deepLink : 'dasbor');
  window.addEventListener('hashchange', () => navigate(location.hash.slice(1) || 'dasbor'));
})();
`;

