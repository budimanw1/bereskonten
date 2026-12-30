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
