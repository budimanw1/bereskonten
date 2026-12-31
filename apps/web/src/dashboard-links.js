import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { icon } from '../../../packages/ui/src/dashboard-icons.js';
import { linksClient } from './dashboard-links-client.js';

const num = n => n==null || !Number.isFinite(Number(n)) ? '—' : Number(n).toLocaleString('id-ID');
const date = day => new Date(day+'T00:00:00Z').toLocaleDateString('id-ID',{day:'numeric',month:'short',timeZone:'UTC'});
const path = ws => '/dashboard/links?workspace_id='+encodeURIComponent(ws);
const hidden = (key,value) => `<input type="hidden" name="${key}" value="${esc(value || '')}">`;
const copy = key => `<button class="bk-button" type="button" data-copy="short-${key}" aria-describedby="copy-${key}">Salin tautan</button>`;
const feedback = key => `<small id="copy-${key}" role="status" class="bk-help"></small>`;

function statistics(detail,ws) {
  const {link,daily,total_clicks}=detail;
  if (!Array.isArray(daily) || daily.some(d=>d.clicks==null || !Number.isFinite(Number(d.clicks)))) {
    return `<section class="bk-card"><h2 class="bk-heading">Statistik klik · /l/${esc(link.slug)}</h2>
      <p role="status">Rincian harian belum lengkap. Total klik tercatat: ${num(total_clicks)}.</p>
      <a href="${path(ws)}">Kembali ke daftar</a></section>`;
  }
  const period=daily.reduce((n,d)=>n+Number(d.clicks),0);
  const peak=Math.max(1,...daily.map(d=>d.clicks));
  return `<section class="bk-card sl-stats" aria-labelledby="sl-stats-title">
    <div class="sl-row"><h2 class="bk-heading" id="sl-stats-title">Statistik klik · /l/${esc(link.slug)}</h2>
      <a class="bk-button" href="${path(ws)}">Tutup statistik</a></div>
    <div class="sl-row"><span><strong>${num(total_clicks)}</strong> sepanjang waktu</span>
      <span><strong>${num(period)}</strong> dalam 30 hari</span></div>
    ${period?`<div class="sl-chart" role="img" aria-label="Grafik klik harian. Tertinggi ${num(peak)} klik. Rincian tersedia di bawah.">
      ${daily.map(d=>`<span title="${esc(d.day)} · ${num(d.clicks)} klik"><i style="height:${100*d.clicks/peak}%"></i></span>`).join('')}</div>
      <div class="sl-row bk-help"><span>${date(daily[0].day)}</span><span>${date(daily[daily.length-1].day)}</span></div>`:
      '<p class="bk-help">Belum ada klik dalam 30 hari terakhir.</p>'}
    <details><summary>Rincian harian (UTC)</summary>
      <div class="sl-days">${daily.slice().reverse().map(d=>`<div><time datetime="${esc(d.day)}">${esc(d.day)}</time> <b>${num(d.clicks)} klik</b></div>`).join('')}</div>
    </details></section>`;
}

function row(link,index,ws,selected) {
  return `<li class="sl-item" data-id="${esc(link.id)}" data-slug="${esc(link.slug)}" data-title="${esc(link.title || '')}" data-url="${esc(link.url)}">
    <div class="sl-name"><strong>${esc(link.title || link.slug)}</strong>
      <a href="${esc(link.short_url)}" id="short-${index}" target="_blank" rel="noopener noreferrer" aria-label="${esc(link.short_url)} (buka tab baru)">${esc(link.short_url)}</a>
      <small class="bk-help">Tujuan · ${esc(link.url)}</small></div>
    <div class="sl-count"><strong>${num(link.clicks)}</strong> klik
      <a href="${path(ws)}&amp;link=${encodeURIComponent(link.id)}" ${selected?'aria-current="true"':''}>${icon('chart')} Statistik</a></div>
    <div class="sl-actions" role="group" aria-label="Kelola ${esc(link.slug)}">
      ${copy(index)}<button class="bk-button" data-edit aria-haspopup="dialog">Edit</button>
      <button class="bk-button" data-delete aria-haspopup="dialog">Hapus</button>${feedback(index)}
    </div>
  </li>`;
}

function editor(ws,values,error) {
  const editing=Boolean(values?.id);
  return `<dialog class="bk-modal" id="sl-editor" aria-labelledby="sl-heading" ${values?'data-retry':''}>
    <form method="post" action="${path(ws)}" class="bk-stack" id="sl-form">
      <h2 class="bk-heading" id="sl-heading">${editing?'Edit tautan':'Buat tautan singkat'}</h2>
      ${error?`<p role="alert" class="bk-error">${esc(error)}</p>`:''}
      ${hidden('workspace_id',ws)}${hidden('action',editing?'update':'create')}${hidden('id',values?.id)}
      <label class="bk-field">URL tujuan (wajib)<input class="bk-input" type="url" name="url" required placeholder="https://contoh.id/katalog" value="${esc(values?.url || '')}"></label>
      <label class="bk-field">Judul (opsional)<input class="bk-input" name="title" maxlength="120" placeholder="Katalog produk" value="${esc(values?.title || '')}"></label>
      <label class="bk-field"><span id="sl-label">Slug</span>
        <input class="bk-input" name="slug" minlength="2" maxlength="60" autocapitalize="none" spellcheck="false" placeholder="katalog-baru" aria-describedby="sl-help sl-preview" value="${esc(values?.slug || '')}">
      </label>
      <p id="sl-help" class="bk-help">Gunakan 2–60 karakter berupa huruf kecil, angka, tanda hubung atau garis bawah. Awali dengan huruf atau angka.</p>
      <output id="sl-preview"></output>
      <p id="sl-warning" class="bk-error" hidden>Jika slug diganti, tautan lama tidak lagi mengarah ke tujuan ini.</p>
      <div class="sl-actions"><button class="bk-button" type="button" data-close>Batal</button>
        <button class="bk-button bk-button--primary" type="submit" id="sl-save">Simpan</button></div>
    </form>
  </dialog>`;
}

export function links({links,detail,linkForm,linkResult,savedLink,error,ok}) {
  const ws=links?.workspace_id || linkForm?.workspace_id || '';
  if (!Array.isArray(links?.data)) return `<div class="bk-ui bk-stack bk-card sl-ui">
    <p role="alert" class="bk-error">${esc(error || 'Daftar tautan gagal dimuat.')}</p>
    <a href="${path(ws)}" class="bk-button">Kembali ke daftar</a>
    ${linkForm ? editor(ws,linkForm,error)+'<script>'+linksClient+'</script>' : ''}</div>`;
  const list=links.data;
  const saved=list.find(l=>l.id===savedLink);
  const total=list.some(l=>l.clicks==null) ? null : list.reduce((n,l)=>n+Number(l.clicks),0);
  return `<div class="bk-ui bk-stack sl-ui">
    <div class="sl-row"><p class="bk-help">${num(list.length)} tautan · ${total==null?'total klik belum lengkap':num(total)+' klik keseluruhan'}</p>
      <button type="button" class="bk-button bk-button--primary" id="sl-new" aria-haspopup="dialog">${icon('plus')} Buat tautan</button></div>
    ${error?`<p role="alert" class="bk-error">${esc(error)} <a href="${path(ws)}">Kembali ke daftar</a></p>`:''}
    ${ok && saved ? `<div class="bk-card sl-row"><div><p role="status" class="bk-success">Tautan berhasil ${linkResult==='create'?'dibuat':'diperbarui'}.</p>
      <span id="short-saved">${esc(saved.short_url)}</span></div><div>${copy('saved')}${feedback('saved')}</div></div>` :
      ok && linkResult==='delete'?'<p role="status" class="bk-success">Tautan dan riwayat klik dihapus.</p>':''}
    ${detail?statistics(detail,ws):''}
    <section class="bk-card sl-panel" aria-labelledby="sl-list">
      <div class="sl-row"><h2 class="bk-heading" id="sl-list">Daftar tautan</h2>
        ${list.length?'<input class="bk-input" type="search" id="sl-search" aria-label="Cari judul, slug, atau URL" placeholder="Cari judul, slug, atau URL"><button type="button" id="sl-clear" class="bk-button" hidden>Hapus pencarian</button>':''}</div>
      <ul>${list.map((l,i)=>row(l,i,ws,detail?.link.id===l.id)).join('')}</ul>
      <p class="sl-empty bk-help" role="status" id="sl-empty" ${list.length?'hidden':''}>${list.length?'Tidak ada tautan yang cocok.':'Buat tautan pertama untuk mulai melacak klik.'}</p>
    </section>
    ${editor(ws)}
    <dialog class="bk-modal" id="sl-confirm" aria-labelledby="sl-confirm-heading">
      <form class="bk-stack" method="post" action="${path(ws)}">
        <h2 class="bk-heading" id="sl-confirm-heading">Hapus tautan?</h2>
        ${hidden('workspace_id',ws)}${hidden('action','delete')}${hidden('id','')}
        <p id="sl-question"></p>
        <div class="sl-actions"><button type="button" class="bk-button" data-close autofocus>Batal</button>
          <button type="submit" class="bk-button bk-button--primary bk-destructive">Hapus tautan</button></div>
      </form>
    </dialog>
    <script>${linksClient}</script>
  </div>`;
}
