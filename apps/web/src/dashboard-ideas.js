import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { icon } from '../../../packages/ui/src/dashboard-icons.js';
import { ideasClient } from './dashboard-ideas-client.js';

const messages = {
  add:'Ide ditambahkan.', edit:'Perubahan ide disimpan.', move:'Ide dipindahkan.',
  delete:'Ide dihapus.', draft:'Draf dibuat. Post belum dijadwalkan atau diterbitkan.',
  column:'Kolom ditambahkan.'
};
const button = (action,label,extra='') => `<button type="button" class="bk-button ${extra}" data-task="${action}" aria-haspopup="dialog">${label}</button>`;

function ideaCard(idea) {
  const stamp = new Date(idea.updated_at || idea.created_at);
  const updated = Number.isFinite(stamp.getTime()) ? stamp.toLocaleDateString('id-ID',{
    day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'
  }) : '';
  return `<li class="bk-card idea-item" data-id="${esc(idea.id)}">
    <div class="idea-meta"><small>${esc(updated)}</small>
      ${idea.post_id?'<span class="idea-linked">Draf sudah dibuat</span>':''}
    </div>
    <p class="idea-text" ${idea.text.length>240?'tabindex="0"':''}>${esc(idea.text)}</p>
    <div class="idea-actions">
      ${button('edit','Edit')}${button('move','Pindahkan')}${button('delete','Hapus')}
    </div>
    ${idea.post_id ? '<a class="bk-button" href="/dashboard/queue?view=scheduled">Buka antrean</a>' :
      button('draft',icon('edit')+' Buat draf post','idea-convert')}
  </li>`;
}

function column(col,index) {
  return `<section class="idea-column" data-column="${esc(col.id)}" aria-labelledby="idea-col-${index}">
    <div class="idea-head"><h2 class="bk-heading" id="idea-col-${index}">${esc(col.name)}</h2>
      <span class="idea-count">${col.ideas.length}</span>
      <button type="button" data-task="add" class="bk-button" aria-label="Tambah ide di ${esc(col.name)}" aria-haspopup="dialog">${icon('plus')}</button>
    </div>
    <ul>${col.ideas.map(ideaCard).join('')}</ul>
    <p class="idea-empty bk-help" ${col.ideas.length?'hidden':''}>Belum ada ide di kolom ini.</p>
  </section>`;
}

export function ideas({board,destinations=[],error,ok,ideaResult}) {
  if (error || !Array.isArray(board?.columns) || board.columns.some(col=>!Array.isArray(col.ideas))) return `<div class="bk-ui bk-card bk-stack">
    <p role="alert">${esc(error || 'Papan ide belum dapat dimuat.')}</p>
    <a href="/dashboard/ideas" class="bk-button">Kembali ke papan</a></div>`;
  const {columns,workspace_id:ws}=board;
  const options = columns.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  const total = columns.reduce((sum,c)=>sum+c.ideas.length,0);
  return `<div class="bk-ui bk-stack ideas-ui">
    <div class="idea-tools">
      <label class="bk-field">Cari ide<input class="bk-input" type="search" id="idea-search" placeholder="Cari berdasarkan isi ide"></label>
      <label class="bk-field">Kolom<select class="bk-input" id="idea-filter"><option value="">Semua kolom</option>${options}</select></label>
      <button class="bk-button" type="button" id="idea-reset" hidden>Atur ulang filter</button>
      <span class="bk-help" role="status" id="idea-total">${total} ide</span>
      ${button('column','Tambah kolom')}
      ${button('add',icon('plus')+' Tambah ide','bk-button--primary')}
    </div>
    ${ok && Object.hasOwn(messages,ideaResult) ? `<div class="idea-notice" role="status">${icon('check')} ${messages[ideaResult]}
      ${ideaResult==='draft'?'<a href="/dashboard/queue?view=scheduled">Buka antrean</a>':''}</div>` : ''}
    ${columns.length<2?`<p class="bk-help">${columns.length?'Tambahkan kolom lain untuk memindahkan ide.':'Belum ada kolom. Pilih Tambah kolom untuk mulai menyusun ide.'}</p>`:''}
    <div class="idea-board">${columns.map(column).join('')}</div>
    <dialog class="bk-modal" id="idea-dialog" aria-labelledby="idea-title">
      <div class="idea-head"><h2 id="idea-title" class="bk-heading"></h2>
        <button type="button" class="bk-button" data-cancel aria-label="Tutup">${icon('x')}</button></div>
      <form method="post" class="bk-stack" id="idea-form">
        <input type="hidden" name="workspace_id" value="${esc(ws)}">
        <input type="hidden" name="action"><input type="hidden" name="id">
        <p id="idea-note" class="bk-help"></p>
        <label class="bk-field" data-for="column">Nama kolom (wajib)<input class="bk-input" name="name" maxlength="60" required></label>
        <label class="bk-field" data-for="add edit draft"><span id="idea-label">Isi ide</span>
          <textarea required rows="6" class="bk-input" name="text" maxlength="5000" aria-describedby="idea-length"></textarea>
          <small class="bk-help" id="idea-length"></small>
        </label>
        <label class="bk-field" data-for="add edit move">Kolom tujuan<select class="bk-input" name="column_id" required>${options}</select></label>
        <fieldset data-for="draft"><legend>Akun tujuan (opsional)</legend>
          ${destinations.map(d=>`<label class="idea-choice"><input type="checkbox" name="destination_ids" value="${esc(d.id)}">
            ${esc(d.name || d.username || d.id)} · ${esc(d.platform)}</label>`).join('') || '<p class="bk-help">Kamu bisa menyimpan draf tanpa akun.</p>'}
        </fieldset>
        <div class="idea-actions"><button class="bk-button" data-cancel type="button">Batal</button>
          <button class="bk-button bk-button--primary" type="submit" id="idea-save"></button></div>
      </form>
    </dialog>
    <noscript>Aktifkan JavaScript untuk mengelola ide.</noscript>
    <script>${ideasClient}</script>
  </div>`;
}
