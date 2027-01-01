import { callbackCleanup } from './callback-cleanup.js';
import { A11Y_CSS } from './a11y-css.js';
import { AUTH_CSS, AUTH_BRAND_HTML } from './auth-css.js';
import { publicBoot } from './public-theme.js';
import { escapeUI as esc } from './ui-system.js';

const assist = `<script>(() => {
  const password = document.getElementById('f-password');
  if (password) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'visibility';
    toggle.textContent = 'Tampilkan kata sandi';
    toggle.setAttribute('aria-controls', password.id);
    toggle.onclick = () => {
      password.type = password.type === 'password' ? 'text' : 'password';
      toggle.textContent = password.type === 'password' ? 'Tampilkan kata sandi' : 'Sembunyikan kata sandi';
    };
    password.after(toggle);
    addEventListener('pagehide', () => {
      password.type = 'password';
      toggle.textContent = 'Tampilkan kata sandi';
    });
  }
  for (const form of document.querySelectorAll('main form[method=post]')) {
    const note = document.createElement('p');
    note.setAttribute('role','status');
    form.after(note);
    const clear = () => { form.removeAttribute('aria-busy'); note.textContent = ''; };
    addEventListener('pageshow', clear);
    form.addEventListener('submit', e => {
      if (e.defaultPrevented) return;
      if (form.hasAttribute('aria-busy')) return e.preventDefault();
      if (!navigator.onLine) {
        note.textContent = 'Kamu offline. Sambungkan internet, lalu coba lagi.';
        return e.preventDefault();
      }
      form.setAttribute('aria-busy','true');
      note.textContent = 'Memproses…';
      setTimeout(clear, 20000);
    });
  }
})();</script>`;

export function authDocument({title, sub, inner, split = false, login = false}) {
  return `<!doctype html><html lang="id"><head>${callbackCleanup}<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title.replace(/ (?:ke )?BeresKonten$/, ''))} | BeresKonten</title>
${login ? '<meta name="description" content="Masuk ke BeresKonten dengan Google atau email. Konten tayang, urusan beres.">' : ''}<link rel="icon" href="/favicon.ico">
<script>${publicBoot}</script><style>${A11Y_CSS}${AUTH_CSS}
main.card .visibility{min-height:2.75rem;padding:.5rem;background:transparent;color:var(--bk-link);border:0;text-decoration:underline;cursor:pointer}
main.card .logo{display:block;text-decoration:none}
main.card #wiz .google{height:auto;white-space:normal;text-align:center}
main.card #wiz [data-step] h2:focus{outline:2px solid var(--bk-focus);outline-offset:3px}
main.card .btn.ghost{color:var(--bk-ink);background:var(--bk-paper);border:1px solid var(--bk-control)}
</style></head><body>${split ? `<div class="auth-split">${AUTH_BRAND_HTML}` : ''}
<main class="card" id="utama" tabindex="-1">${split ? '' : '<a class="logo" href="/" aria-label="BeresKonten, beranda">Beres<span>Konten</span></a><p class="tagline">Konten tayang, urusan beres.</p>'}
${split ? '<a class="back" href="/">← Kembali ke beranda</a>' : ''}
<h1>${esc(title)}</h1><p class="sub">${esc(sub)}</p>${inner}
<p class="legal">Dengan ${login ? 'masuk' : split ? 'mendaftar' : 'melanjutkan'}, kamu menyetujui <a href="/terms">Syarat Layanan</a> dan <a href="/privacy">Kebijakan Privasi</a> BeresKonten.</p>
</main>${split ? '</div>' : assist}</body></html>`;
}
