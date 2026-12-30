// One shared card for login, registration, verification and welcome.
// Auto-height keeps every control reachable on small screens, zoom and large text.
export const AUTH_CSS = `
*{box-sizing:border-box;margin:0}
body{font:1rem/1.5 var(--bk-font);color:var(--bk-ink);background:var(--bk-page);display:grid;place-items:center;min-height:100vh;min-height:100dvh;padding:clamp(.5rem,2dvh,1.5rem) 1rem}
.auth-split{display:grid;width:min(100%,29rem);min-width:0;box-shadow:0 16px 48px #1c2c5012;border-radius:22px}
.brand-panel{background:var(--bk-navy);color:white;border-radius:20px 20px 0 0;padding:.75rem 1rem;min-width:0}
.brand-top{display:flex;gap:.7rem;align-items:center;color:white;text-decoration:none}
.brand-top img{width:2.6rem;height:2.6rem;border-radius:12px}
.brand-name{font-weight:800;letter-spacing:-.04em;font-size:1.4rem;line-height:1.2}
.brand-name span{color:#ff90b9}
.brand-tag{display:block;color:#e1e8f6;font-size:.85rem}
.brand-lead,.brand-points,.brand-platforms{display:none}
main.card{width:min(100%,32rem);min-width:0;padding:clamp(1rem,3.2dvh,2rem) clamp(1rem,4vw,2rem);border:1px solid var(--bk-line);background:white;border-radius:var(--bk-radius);box-shadow:var(--bk-shadow)}
.auth-split main.card{width:100%;border-radius:0 0 20px 20px}
.logo,.tagline,.sub,.trial,.legal,.links,.auth-foot,h1{text-align:center}
.logo{font-size:1.4rem;font-weight:800;letter-spacing:-.04em}
.logo span{color:var(--bk-action)}
.tagline{font-size:.85rem;margin-bottom:1rem}
h1{letter-spacing:-.035em;font-size:clamp(1.3rem,3.2dvh,1.65rem);line-height:1.2}
.sub,.trial,.links{font-size:.9rem;line-height:1.45}
.sub{margin-top:.35rem}
.banner{margin-top:.7rem;padding:.6rem .85rem;border-radius:10px;color:#714500;background:#fff4d7;border:1px solid #ebd198;font-size:.9rem}
.banner.ok{color:var(--bk-success);background:#e4f7ee;border-color:#94ceb6}
a,.legal a,.back{color:var(--bk-action);font-weight:650;text-underline-offset:3px}
a:hover{text-decoration-thickness:2px}
.google,.google-btn,.btn{display:flex;align-items:center;justify-content:center;text-align:center;gap:.6rem;min-height:44px;width:100%;padding:.55rem .85rem;font:650 .97rem/1.4 var(--bk-font);border-radius:var(--bk-field);cursor:pointer;text-decoration:none;margin-top:clamp(.65rem,1.9dvh,1.2rem)}
.google,.google-btn{background:white;border:1px solid var(--bk-control);color:var(--bk-navy)}
.google:hover,.google-btn:hover{background:var(--bk-page)}
.google svg,.google-btn svg{width:1.25rem;height:1.25rem;flex:none}
.btn{border:1px solid transparent}
.btn.ghost{border-color:var(--bk-action)}
.divider{display:flex;align-items:center;gap:.8rem;color:var(--bk-muted);font-size:.85rem;margin:.65rem 0}
.divider::before,.divider::after{content:"";flex:1;border-top:1px solid var(--bk-line)}
.auth-form,.field{display:grid;gap:.7rem;grid-template-columns:minmax(0,1fr)}
.field{gap:.25rem}
label{display:grid;align-content:center;font-size:.9rem;font-weight:650;min-height:0}
.field label{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.3rem}
.field small{font-weight:500;font-size:.81rem}
input{width:100%;min-width:0;background:white;padding:.6rem .8rem;font:inherit;border-radius:var(--bk-field);border:1px solid var(--bk-control);min-height:44px}
.auth-form .btn{margin-top:.15rem}
.trial,.links{margin-top:.75rem}
.switch a,.back{display:inline-flex;align-items:center;min-height:32px}
.switch a{padding:0 .2rem}
.back{font-size:.86rem}
.legal{font-size:.8rem;line-height:1.5;margin-top:.6rem}
.legal a{display:inline-block;min-height:24px}
.password-control{position:relative;min-width:0}
.password-control input{padding-inline-end:3.2rem}
.password-control button{position:absolute;right:.2rem;top:50%;transform:translateY(-50%);display:grid;place-items:center;padding:0;width:2.65rem;height:2.5rem;border:0;border-radius:8px;background:transparent;color:var(--bk-muted);cursor:pointer}
.password-control button:hover{color:var(--bk-action);background:var(--bk-tint)}
.password-control button[aria-pressed=false] .hide-line{display:none}
.password-control svg{width:1.3rem;height:1.3rem}
.auth-form .caps{font-size:.85rem;color:#754103;line-height:1.4}
.auth-form .caps:empty{display:none}
#wiz [data-step] h2:focus{outline-offset:4px}
#wiz .step-controls{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem}
form:not(.auth-form) label{margin-top:.7rem;gap:.25rem}
#wiz{margin-top:1rem}
#wiz [data-step]{border-top:1px solid var(--bk-line);padding-top:1rem}
#wiz h2{font-size:1.03rem;line-height:1.4;margin:.55rem 0}
#wiz progress{display:block;width:100%;height:8px;accent-color:var(--bk-action)}
#wiz label{display:grid;grid-template-columns:1.35rem minmax(0,1fr);align-items:center;padding:.8rem;gap:.2rem .75rem;border-radius:12px;border:1px solid var(--bk-control);cursor:pointer}
#wiz label:has(:checked){border-color:var(--bk-action);background:var(--bk-tint)}
#wiz label span{grid-column:2;color:var(--bk-muted);font-weight:400}
#wiz input[type=radio]{width:1.25rem;height:1.25rem;min-height:0;padding:0}
#wiz .step-back{margin-top:.6rem;padding:.55rem .25rem;min-height:44px;border:none;color:var(--bk-action);font-weight:650;background:none;cursor:pointer;text-decoration:underline}
@media(min-width:900px){
 .auth-split{width:min(100%,65rem);grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
 .brand-panel{padding:clamp(1.5rem,4vw,3rem);display:flex;flex-direction:column;justify-content:center;gap:clamp(1.2rem,4dvh,2.8rem);border-radius:22px 0 0 22px}
 .brand-name{font-size:1.75rem}
 .brand-top img{width:3.25rem;height:3.25rem}
 .brand-lead{display:block;font-weight:750;font-size:clamp(1.85rem,3.4vw,2.7rem);line-height:1.14;letter-spacing:-.05em;max-width:16ch;text-wrap:balance}
 .brand-points{display:grid;gap:.8rem;padding:0;list-style:none;color:#edf2fc}
 .brand-points li{display:flex;align-items:flex-start;gap:.65rem}
 .brand-points li:before{content:"✓";display:grid;place-items:center;width:1.45rem;height:1.45rem;border-radius:50%;background:#344970;color:#ffacce;flex:none;font-weight:700}
 .brand-platforms{display:flex;flex-wrap:wrap;gap:.5rem}
 .brand-platforms span{font-size:.8125rem;border:1px solid #90a3c4;border-radius:8px;padding:.3rem .55rem}
 .auth-split main.card{border-radius:0 22px 22px 0;display:flex;flex-direction:column;justify-content:center;padding:clamp(1.25rem,4dvh,3rem) clamp(1.75rem,3.5vw,3rem)}
}
@media(max-height:760px){
 body{padding:.5rem .75rem}
 .auth-split main.card{padding-block:1rem}
 .brand-panel{padding-block:.75rem;gap:1.1rem}
 .auth-form{gap:.55rem}
 .field{grid-template-columns:6rem minmax(0,1fr);align-items:center;gap:.5rem}
 .field label{line-height:1.25;gap:0}
 .brand-lead{font-size:1.8rem}
 .trial,.legal,.google,.google-btn{margin-top:.45rem}
 .divider{margin:.5rem 0}
}
@media(max-height:640px){
 .brand-panel{padding:.5rem 1rem}
 .brand-tag,.brand-platforms{display:none}
 .brand-top img{width:2rem;height:2rem}
 .auth-split main.card{padding:.8rem 1rem}
 .trial,.legal,.google,.google-btn,.banner{margin-top:.35rem}
 .auth-form{gap:.4rem}
 .sub{font-size:.875rem}
}
@media(max-width:365px){.field{grid-template-columns:5.25rem minmax(0,1fr)}.auth-split main.card{padding-inline:.8rem}}
@media(max-width:300px){.field{grid-template-columns:minmax(0,1fr)}}
`;

export const AUTH_BRAND_HTML = `
<aside class="brand-panel" aria-label="Tentang BeresKonten">
  <a href="/" class="brand-top" aria-label="BeresKonten, beranda">
    <img src="/bereskonten-app.png" alt="" width="52" height="52">
    <span><b class="brand-name">Beres<span>Konten</span></b><span class="brand-tag">Konten tayang, urusan beres.</span></span>
  </a>
  <p class="brand-lead">Satu kalender untuk semua akunmu.</p>
  <ul class="brand-points">
    <li>Siapkan caption dan pratinjau konten.</li>
    <li>Atur jadwal tayang dan pantau antrean.</li>
    <li>Hubungkan asisten AI lewat MCP.</li>
  </ul>
  <p class="brand-platforms"><span>Instagram</span><span>Facebook</span><span>Threads</span><span>TikTok</span><span>YouTube</span></p>
</aside>`;


export const GOOGLE_G = '<svg aria-hidden="true" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>';

export const passwordButton = `<button type="button" hidden aria-pressed="false" aria-controls="f-password" aria-label="Tampilkan kata sandi" id="visible-password">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
    <path d="M2 12Q12-4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3.25"/>
    <path class="hide-line" d="M4 4L20 20" stroke-linecap="round"/>
  </svg>
</button>`;

export const passwordHelp = `<p id="caps-lock" role="status" class="caps"></p>
<script>
(() => {
  const input = document.getElementById('f-password');
  const toggle = document.getElementById('visible-password');
  const hint = document.getElementById('caps-lock');
  toggle.hidden = false;
  function reveal(visible) {
    input.type = visible ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(visible));
    toggle.setAttribute('aria-label', visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    toggle.title = visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi';
  }
  toggle.onclick = () => reveal(input.type === 'password');
  function caps(e) { hint.textContent = e.getModifierState?.('CapsLock') ? 'Caps Lock aktif.' : ''; }
  input.addEventListener('keyup', caps);
  input.addEventListener('keydown', caps);
  input.addEventListener('blur', () => { hint.textContent = ''; });
  window.addEventListener('pagehide', () => reveal(false));
})();
</script>`;


const styles = `
*{box-sizing:border-box}
body,h1,p{margin:0}
body{font:400 1rem/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#14213D;background:#fff;overflow-wrap:anywhere}
a{color:#4A5568;text-underline-offset:3px}
a:hover{text-decoration:underline}
:focus-visible{outline:3px solid #235ac5;outline-offset:3px}
.brand :focus-visible{outline-color:white}
.layout{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);min-height:100vh;min-height:100dvh}
.brand{background:#14213D;color:white;display:flex;flex-direction:column;align-items:flex-start;gap:40px;padding:clamp(32px,4vw,72px)}
.logo{display:inline-flex;align-items:center;gap:12px;color:inherit;text-decoration:none;font-size:1.25rem;font-weight:650;letter-spacing:-.03em}
.logo img{border-radius:8px}
.pitch{margin-block:auto;max-width:27rem}
.pitch strong{display:block;font-size:2.5rem;font-weight:500;line-height:1.2;letter-spacing:-.035em;text-wrap:balance}
.pitch p{margin-top:20px;line-height:1.65;color:#dbe2ef}
.platforms{color:#cbd5e7;font-size:clamp(.75rem,1vw,.875rem);line-height:1.6}
main{display:grid;grid-template-rows:auto 1fr auto;padding:16px clamp(24px,4vw,64px);min-width:0}
main:after{content:"";height:44px}
.back{display:inline-flex;align-items:center;gap:8px;min-height:44px;justify-self:start;text-decoration:none;font-size:.875rem}
.back svg{width:18px;height:18px}
.entry{align-self:center;justify-self:center;width:min(380px,100%);min-width:0;padding-block:20px}
.entry .logo{display:none}
h1{font-size:1.75rem;line-height:1.25;letter-spacing:-.035em;font-weight:600}
.sub{margin:6px 0 24px;font-size:.9375rem;color:#4A5568}
input,button,.google{font:inherit;min-height:48px;border-radius:6px;background:white;color:inherit;border:1px solid #aeb8c8;width:100%}
button,.google{display:flex;align-items:center;justify-content:center;gap:10px;font-size:.875rem;font-weight:600;padding:8px 12px;cursor:pointer;text-decoration:none}
.google svg{width:20px;height:20px}
.google:hover,.password-control button:hover{background:#f6f7fa;text-decoration:none}
.divider{display:flex;align-items:center;gap:16px;margin:16px 0;font-size:.8125rem;color:#596678}
.divider:before,.divider:after{content:"";height:1px;background:#e2e6ed;flex:1}
form{display:grid;gap:16px}
label{display:block;font-size:.875rem;font-weight:500;margin-bottom:6px}
input{display:block;padding:8px 12px;min-width:0;font-size:1rem}
.password-label{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:0 8px;margin-bottom:6px}
.password-label label{margin:0}
.password-label a{font-size:.8125rem}
.password-control{position:relative}
.password-control input{padding-right:52px}
.password-control button{position:absolute;right:1px;top:1px;width:46px;min-height:46px;padding:0;border:none;background:transparent;color:#4a5568}
.password-control svg{width:20px;height:20px}
[hidden],.caps:empty,.issue:empty,[aria-pressed=false] .hide-line{display:none}
.hint,.caps,.issue,.alert{font-size:.8125rem;line-height:1.5;margin-top:6px;color:#4a5568}
.issue,.alert,.caps{color:#873510}
.alert{padding:12px;background:#fff4e9;border-radius:6px;margin-top:16px}
input[aria-invalid=true]{border-color:#99470f}
.submit{background:#A3164F;border-color:#A3164F;color:white}
.submit:hover{filter:brightness(.92)}
[aria-busy=true]{cursor:progress}
.switch{text-align:center;font-size:.875rem;color:#4a5568;margin-top:16px}
.switch a{font-weight:600}
.signup{color:#A3164F}
.legal{font-size:.75rem;line-height:1.6;color:#596678;text-align:center;margin-top:20px}
@media(max-width:859.98px){
 .layout{grid-template-columns:minmax(0,1fr)}
 .brand{display:none}
 .entry .logo{display:inline-flex;margin-bottom:24px}
 main{padding:8px 20px 24px}
 main:after{height:0}
}
@media(max-height:780px){
 main{padding-block:8px 16px}
 main:after{height:0}
 .entry{padding-block:8px}
 .entry .logo,.sub,.legal{margin-block:0 12px}
 .legal{margin:12px 0 0}
 form{gap:12px}
 .divider,.switch{margin-block:10px}
}
`;

const wordmark = '<a class="logo" href="/" aria-label="BeresKonten, beranda"><img src="/bereskonten-app.png" alt="" width="36" height="36">BeresKonten</a>';

export function authEntry({ signup = false, name = '', email = '', message = '', errors = {} }) {
  const title = signup ? 'Buat akun BeresKonten' : 'Masuk ke BeresKonten';
  const description = signup ? 'Daftar gratis untuk mulai menjadwalkan konten.' : 'Selamat datang kembali.';
  const attrs = key => `aria-describedby="${key === 'password' && signup ? 'password-hint ' : ''}${key}-error"${errors[key] ? ' aria-invalid="true"' : ''}`;
  const error = key => `<p class="issue" id="${key}-error" role="alert">${errors[key] || ''}</p>`;
  return `<!doctype html><html lang="id"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${signup ? title : 'Masuk | BeresKonten'}</title><link rel="icon" href="/favicon.ico">
<meta name="description" content="${description}"><style>${styles}</style></head>
<body><div class="layout">
<aside class="brand" aria-label="Tentang BeresKonten">
  ${wordmark}
  <div class="pitch"><strong>Satu kalender untuk semua akunmu.</strong>
    <p>Siapkan konten, jadwalkan tayang, dan hubungkan asisten AI lewat MCP.</p>
  </div>
  <p class="platforms">Instagram · Facebook · Threads · TikTok · YouTube</p>
</aside>
<main>
  <a href="/" class="back"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12H3m8-8-8 8 8 8"/></svg>Kembali ke beranda</a>
  <div class="entry">
    ${wordmark}
    <h1>${title}</h1><p class="sub">${description}</p>
    <a class="google" href="/auth/google/start">${GOOGLE_G}<span>${signup ? 'Daftar' : 'Masuk'} dengan Google</span></a>
    <p class="divider">atau</p>
    <form method="post" action="${signup ? '/register' : '/login'}">
      ${signup ? `<div><label for="f-name">Nama</label><input id="f-name" name="name" required maxlength="80" autocomplete="name" value="${name}" ${attrs('name')}>${error('name')}</div>` : ''}
      <div><label for="f-email">Email</label><input id="f-email" name="email" type="email" required autocomplete="email" value="${email}" ${attrs('email')}>${error('email')}</div>
      <div><div class="password-label"><label for="f-password">Kata sandi</label>${signup ? '' : '<a href="/forgot-password">Lupa kata sandi?</a>'}</div>
        <div class="password-control"><input id="f-password" name="password" type="password" required ${signup ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"'} ${attrs('password')}>${passwordButton}</div>
        ${signup ? '<p class="hint" id="password-hint">Minimal 8 karakter.</p>' : ''}
        ${error('password')}${passwordHelp}
      </div>
      <button type="submit" class="submit">${signup ? 'Daftar gratis' : 'Masuk'}</button>
    </form>
    ${message ? `<p class="alert" role="alert">${message}</p>` : ''}
    <p class="switch">${signup ? 'Sudah punya akun? <a href="/login">Masuk</a>' : 'Belum punya akun? <a class="signup" href="/register">Daftar gratis</a>'}</p>
    <p class="legal">Dengan ${signup ? 'mendaftar' : 'masuk'}, kamu menyetujui <a href="/terms">Syarat Layanan</a> dan <a href="/privacy">Kebijakan Privasi</a>.</p>
  </div>
</main></div>
<script>
(() => {
  const form = document.querySelector('form');
  const submit = form.querySelector('.submit');
  const google = document.querySelector('.google');
  const label = google.querySelector('span');
  const original = [submit.textContent, label.textContent];
  const busy = (target, text, value) => {
    target.setAttribute('aria-busy','true');
    text.textContent = value;
  };
  form.addEventListener('submit', () => busy(submit, submit, '${signup ? 'Mendaftarkan akun…' : 'Sedang masuk…'}'));
  google.addEventListener('click', e => {
    if (!e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) busy(google, label, 'Membuka Google…');
  });
  window.addEventListener('pageshow', () => {
    submit.removeAttribute('aria-busy');
    google.removeAttribute('aria-busy');
    submit.textContent = original[0];
    label.textContent = original[1];
  });
  for (const input of form.querySelectorAll('input')) {
    const issue = document.getElementById(input.name + '-error');
    input.addEventListener('invalid', () => {
      issue.textContent = input.validationMessage;
      input.setAttribute('aria-invalid','true');
    });
    input.addEventListener('input', () => {
      issue.textContent = '';
      input.removeAttribute('aria-invalid');
    });
  }
})();
</script></body></html>`;
}
