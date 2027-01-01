import { escapeUI as esc } from '../../../packages/ui/src/ui-system.js';
import { plans } from './plan-catalog.js';
import { QRIS_PERIOD_DISCOUNTS, QRIS_UNIQUE_CODE_MIN,
  QRIS_UNIQUE_CODE_MAX } from '../../api/src/qris-payments.js';
import { PLAN_ACCOUNT_LIMITS } from '../../api/src/accounts.js';
import { billingClient } from './billing-client.js';
import { billingStyles } from './billing-styles.js';

const price = amount => 'Rp'+amount.toLocaleString('id-ID');
const button = (id,label,primary=false) => `<button type="button" id="bi-${id}" class="bk-button${primary?' bk-button--primary':''}">${label}</button>`;

function planCard({id,amount,name,accounts,storage,totals:prices}) {
  const totals = Object.keys(prices).map(months=>
    `data-m${months}="${prices[months]}"`).join(' ');
  return `<label class="bi-plan">
    <span class="bi-row"><strong>${esc(name)}</strong>
      <input type="radio" name="plan" required value="${esc(id)}" data-rate="${amount}" ${totals}></span>
    <span><b>${price(amount)}</b> / bulan</span>
    <small>${accounts} akun · ${storage} GB</small>
  </label>`;
}

function status(user) {
  if (user.permanent || Number(user.is_admin) === 1) {
    return `<section class="bk-card bi-current">
    <div><h2 class="bk-heading">Paket saat ini</h2>
      <strong id="bi-current" role="status">Agency · Pemilik permanen</strong>
      <p id="bi-usage" role="status">Tanpa masa trial, tanpa tanggal berakhir, dan tanpa pembayaran.</p><a href="/dashboard/accounts">Lihat akun sosial</a>
    </div>
    <div><h2 class="bk-heading">Masa uji coba</h2>
      <strong>Tidak berlaku untuk akun pemilik</strong>
    </div>
  </section>`;
  }
  const end = Date.parse(user.trial_ends_at);
  const date = Number.isFinite(end) ? new Date(end).toLocaleDateString('id-ID',{
    day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Jakarta'
  }) : '';
  return `<section class="bk-card bi-current">
    <div><h2 class="bk-heading">Paket saat ini</h2>
      <strong id="bi-current" role="status">Memuat paket…</strong>
      <p id="bi-usage" role="status"></p><a href="/dashboard/accounts">Lihat akun sosial</a>
    </div>
    <div><h2 class="bk-heading">Masa uji coba</h2>
      <strong>${user.trial_active?'Pro Trial · '+esc(user.trial_days_left)+' hari tersisa':date?'Sudah berakhir':'Tidak aktif'}</strong>
      ${date?`<p>${user.trial_active?'Berakhir pada':'Berakhir'} ${esc(date)} (WIB)</p>`:''}
    </div>
  </section>`;
}

export function billingView(user={},qrReady=false) {
  const owner = user.permanent || Number(user.is_admin) === 1;
  return `<style>${billingStyles}</style><div class="bk-ui bk-stack" id="bi" data-qr-ready="${qrReady ? '1' : '0'}">
    <noscript>Aktifkan JavaScript untuk melihat paket${owner ? '' : ', membuat invoice, dan memeriksa pembayaran'}.</noscript>
    ${status(user)}${owner ? `
    <section class="bk-card"><h2 class="bk-heading">Tidak perlu membayar</h2><p>Paket Agency akun pemilik berlaku permanen. Formulir invoice disembunyikan agar tidak ada pembayaran yang tidak diperlukan; riwayat invoice lama, bila ada, tetap dapat dilihat di bawah.</p></section>` : ''}
    <form id="bi-order" class="bk-card" method="post"${owner ? ' hidden aria-hidden="true"' : ''}>
      <div class="bi-row"><h2 class="bk-heading">Pilih paket</h2><a href="#bi-history">Riwayat invoice</a></div>
      <fieldset class="bi-plans"><legend class="sr-only">Paket bulanan</legend>
        ${plans.map(planCard).join('')}
      </fieldset>
      <p>Paket Gratis mencakup ${PLAN_ACCOUNT_LIMITS.free} akun, 30 post per bulan, dan 1 GB penyimpanan.</p>
      <div class="bi-checkout">
        <div class="bi-fields">
          <label class="bk-field">Periode langganan
            <select name="months" class="bk-input">${Object.entries(QRIS_PERIOD_DISCOUNTS).map(([months,discount])=>
              `<option value="${months}">${months} bulan${discount?' · hemat '+discount+'%':''}</option>`).join('')}</select>
          </label>
          <div><label for="bi-code">Kode voucher (opsional)</label>
            <div class="bi-code"><input class="bk-input" id="bi-code" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="bi-quote" placeholder="Masukkan kode">
              ${button('apply','Terapkan')}</div>
            <p id="bi-quote" role="status"></p>
          </div>
        </div>
        <div class="bi-box">
          <h3>Ringkasan biaya</h3>
          <div id="bi-cost" aria-live="polite">Pilih paket untuk melihat biaya.</div>
          <p>${qrReady ? 'Periksa QRIS dan nama merchant di detail invoice. Jika QR tidak tersedia atau nama berbeda, jangan bayar.' : 'QR merchant belum tersedia di sini. Tunda pembayaran dan buka panduan sebelum membuat invoice.'} <a href="/docs/bantuan">Panduan pembayaran</a></p>
          <p>Kode unik ${price(QRIS_UNIQUE_CODE_MIN)}–${price(QRIS_UNIQUE_CODE_MAX)} ditambahkan saat invoice dibuat. Bayar sesuai nominal akhir di invoice.</p>
          <button class="bk-button bk-button--primary" id="bi-create" type="submit" disabled>Buat invoice QRIS</button>
          <p role="alert" id="bi-error"></p>
        </div>
      </div>
    </form>
    <section class="bk-card" id="bi-history" tabindex="-1">
      <div class="bi-row"><h2 class="bk-heading">Riwayat invoice</h2>${button('reload','Muat ulang')}</div>
      <p id="bi-list-state" role="status">Memuat invoice…</p>
      <ul id="bi-list" aria-label="Invoice terbaru"></ul>
      ${button('more','Tampilkan lainnya')}
    </section>
    <dialog class="bk-card" id="bi-dialog" aria-labelledby="bi-title">
      <div class="bi-row"><h2 class="bk-heading" id="bi-title" tabindex="-1">Detail invoice</h2>
        ${button('close','Tutup')}</div>
      <p role="status" id="bi-notice"></p>
      <div id="bi-detail"></div>
      <p role="alert" id="bi-problem"></p>
      <div class="bi-row" id="bi-actions">${button('cancel','Batalkan invoice')}${button('refresh','Cek status',true)}</div>
      <div id="bi-confirm" role="group" aria-labelledby="bi-cancel-heading" hidden>
        <h3 id="bi-cancel-heading">Batalkan invoice ini?</h3>
        <p>Jika sudah membayar, kembali dan cek status. Pembatalan melepaskan kuota voucher dan invoice tidak dapat digunakan lagi.</p>
        <div class="bi-row">${button('back','Kembali')}${button('void','Ya, batalkan')}</div>
      </div>
    </dialog>
    <script>${billingClient}</script>
  </div>`;
}
