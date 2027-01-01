import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { icon, platformIcon } from '../../../packages/ui/src/dashboard-icons.js';

const platforms = {
  instagram:'Instagram', facebook:'Facebook', threads:'Threads', tiktok:'TikTok',
  linkedin:'LinkedIn', youtube:'YouTube', pinterest:'Pinterest', telegram:'Telegram',
  x:'X', discord:'Discord'
};
const format = n => n == null ? '—' : Number(n).toLocaleString('id-ID');
const statusText = (key, labels) => Object.hasOwn(labels,key) ? labels[key] : key || 'Belum diketahui';

function targetRow(target, labels) {
  const key = String(target.platform || '').toLowerCase();
  const platform = Object.hasOwn(platforms,key) ? platforms[key] : target.platform;
  const handle = String(target.username || '').trim().replace(/^@/,'');
  const name = target.name || (handle ? '@'+handle : 'Akun tidak tersedia');
  const extra = handle && name.replace(/^@/,'') !== handle ? ' · @'+handle : '';
  const delivery = target.status==='unknown'?' · Hasil belum pasti':target.status ? ' · '+statusText(target.status,labels) : '';
  return `<li><span class="q-icon" aria-hidden="true">${platformIcon(key)}</span>
    <div><strong>${esc(name)}</strong><small>${esc(platform && platform !== '—' ? platform : 'Platform tidak tersedia')}${esc(extra+delivery)}</small></div></li>`;
}

function postRow(post, labels, time, history) {
  const targets = post.targets || [];
  const published = history && post.status === 'published' && post.published_at;
  const stamp = published || post.scheduled_at || post.created_at;
  const when = published ? 'Tayang' : post.scheduled_at ? 'Jadwal' : 'Dibuat';
  const valid = stamp && Number.isFinite(Date.parse(stamp));
  const tone = post.status === 'published' ? 'success' :
    ['failed','action_required','partially_published'].includes(post.status) ? 'danger' : 'neutral';
  const caption = String(post.text || '').trim();
  const content = caption.length > 180
    ? `<details><summary><span class="q-preview">${esc(Array.from(caption).slice(0,150).join(''))}… </span><span class="q-more">Selengkapnya</span><span class="q-less">Ringkas</span></summary><p>${esc(caption)}</p></details>`
    : `<p>${esc(caption || 'Post tanpa caption')}</p>`;
  return `<li class="q-row">
    <div class="q-content">${content}${targets.some(t=>t.status==='unknown')?'<p><strong>Periksa hasil di platform.</strong> Jangan kirim ulang sebelum ada kepastian.</p>':''}</div>
    <div class="q-targets">${targets.length
      ? `<ul aria-label="Akun dan platform">${targets.map(target=>targetRow(target,labels)).join('')}</ul>`
      : '<small>Akun tujuan tidak tersedia</small>'}</div>
    <div class="q-date">${valid ? `<small>${when}</small><time datetime="${esc(stamp)}">${esc(time(stamp))} WIB</time>` : 'Waktu tidak tersedia'}</div>
    <span class="q-state" data-tone="${tone}">${esc(statusText(post.status,labels))}</span>
  </li>`;
}

export function queue(model, labels, time) {
  const {posts=[],queueCounts={},number=1,pages=1,error,ok} = model;
  const history = model.queueView === 'history';
  const view = history ? 'history' : 'scheduled';
  const url = page => `/dashboard/queue?view=${view}&amp;page=${page}`;
  const tab = (key,label) => `<a href="/dashboard/queue?view=${key}"${key===view?' aria-current="page"':''}>
    ${label} <span>${format(queueCounts[key])}</span></a>`;
  const switcher = `<nav class="q-switch" aria-label="Jenis antrean">${tab('scheduled','Terjadwal')}${tab('history','Riwayat')}</nav>`;
  const pager = pages > 1 ? `<nav class="q-pages" aria-label="Halaman antrean">
    ${number>1?`<a class="bk-button" rel="prev" href="${url(number-1)}">${icon('left')} Sebelumnya</a>`:''}
    <span>Halaman ${format(number)} dari ${format(pages)}</span>
    ${number<pages?`<a class="bk-button" rel="next" href="${url(number+1)}">Berikutnya ${icon('right')}</a>`:''}</nav>` : '';
  let body;
  if (error || number>pages || (!posts.length && queueCounts[view]>0)) {
    body = `<div class="q-empty" role="alert"><p>${esc(error || 'Halaman ini tidak lagi tersedia. Kembali ke halaman pertama untuk melihat antrean terbaru.')}</p>
      <a class="bk-button" href="${url(1)}">Muat halaman pertama</a></div>`;
  } else if (!posts.length) {
    body = `<div class="q-empty">${icon(history?'clock':'calendar')}
      <h2 class="bk-heading">${history?'Belum ada riwayat post':'Belum ada post terjadwal'}</h2>
      <p class="bk-help">${history?'Post yang tayang, gagal, atau dibatalkan akan muncul di sini.':'Buat post dan pilih waktu tayang untuk mengisi antrean.'}</p>
      <a class="bk-button bk-button--primary" href="/dashboard/compose">Buat post</a></div>`;
  } else {
    body = `<div class="q-row q-head" aria-hidden="true"><span>Konten</span><span>Akun dan platform</span><span>Waktu (WIB)</span><span>Status post</span></div>
      <ol aria-label="${history?'Riwayat post':'Antrean terjadwal'}">${posts.map(p=>postRow(p,labels,time,history)).join('')}</ol>${pager}`;
  }
  return `<div class="bk-ui bk-stack bk-queue">${switcher}
    ${ok && !error?'<p role="status" class="bk-success">Konten terjadwal.</p>':''}
    <div class="bk-card q-panel">${body}</div></div>`;
}
